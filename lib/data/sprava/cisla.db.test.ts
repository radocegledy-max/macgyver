/**
 * Číslo zákazky (RRRR-NNN, trigger pri založení – všetky cesty, aj súbežne), číslo ponuky (odvodené
 * `<číslo zákazky>/<verzia>`, pri odoslaní uložené a už sa nemení) a texty ponuky z Nastavení v podkladoch ponuky
 * (aktívna aj vydaná verzia) nad testovacou databázou.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import { nacitajPodkladyPonuky, nacitajPonukuPreKlienta } from '@/lib/klient/server'
import { dnesVBratislave, pridajDni } from '@/lib/klient/zostav'
import { citajSubor } from '@/lib/testy/data'
import { nacitajPodkladyVerzie } from '@/lib/pohlady/ponuka-verzie'
import { ulozTextyPonukyFirmy, zoznamFiriem } from '../firmy'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '../jadro/aktivna'
import { importujExcel } from '@/lib/import'
import { novaVerziaDb, odosliVerziuDb, VZOR_ZAKAZKA_ID, zalozPrazdnuZakazkuDb, zalozZakazkuZImportuDb, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { detailZakazky } from '../evidencia'
import { cookiesAplikacie } from '../testy/poziadavka'
import { zoznamVerzii } from '../verzie'
import { zoznamZakaziek } from '../zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const ROK = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava', year: 'numeric' }).format(new Date())

const cislo = async (id: string) => (await db().select({ c: zakazka.cislo }).from(zakazka).where(eq(zakazka.id, id)))[0]!.c
const aktivuj = (zakazkaId: string) => cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId, verziaId: null }))

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('rozpoctar'))

afterAll(async () => {
  await zatvorDb()
})

describe('číslo zákazky', () => {
  it('vzor má číslo; každá cesta založenia (prázdna, zo vzoru, import) dostane ďalšie číslo v roku', async () => {
    expect(await cislo(VZOR_ZAKAZKA_ID)).toBe(`${ROK}-001`)
    const prazdna = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'Prázdna' }, pouzivatelia.rozpoctar.id))
    const zoVzoru = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Zo vzoru' }, pouzivatelia.rozpoctar.id))
    const vysledok = await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    const importovana = await db().transaction((tx) => zalozZakazkuZImportuDb(tx, vysledok, { nazov: 'Import' }, pouzivatelia.rozpoctar.id))
    expect([await cislo(prazdna.zakazkaId), await cislo(zoVzoru.zakazkaId), await cislo(importovana.zakazkaId)]).toEqual([`${ROK}-002`, `${ROK}-003`, `${ROK}-004`])
  })

  it('súbežné založenie nedá dve rovnaké čísla; vrátená transakcia vráti aj počítadlo; iný rok má vlastné poradie', async () => {
    const zalozene = await Promise.all(
      Array.from({ length: 6 }, (_, i) => db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: `Súbežná ${i}` }, null, null))),
    )
    const cisla = await Promise.all(zalozene.map((z) => cislo(z.zakazkaId)))
    expect(new Set(cisla).size).toBe(6)
    expect(cisla.every((c) => new RegExp(`^${ROK}-\\d{3}$`).test(c))).toBe(true)
    await db()
      .transaction(async (tx) => {
        await zalozPrazdnuZakazkuDb(tx, { nazov: 'Vrátená' }, null, null)
        throw new Error('späť')
      })
      .catch(() => {})
    const [{ c: dalsie } = { c: '' }] = await db().execute<{ c: string }>(sql`insert into zakazka (nazov) values ('Po vrátení') returning cislo as c`).then((r) => r.rows)
    expect(dalsie).toBe(`${ROK}-${String(4 + 6 + 1).padStart(3, '0')}`)
    const [{ c: stara } = { c: '' }] = await db()
      .execute<{ c: string }>(sql`insert into zakazka (nazov, vytvorene) values ('Iný rok', '2020-12-31T22:59:00Z') returning cislo as c`)
      .then((r) => r.rows)
    expect(stara).toBe('2020-001')
    // 23:30 UTC 31. 12. je v Bratislave už nový rok
    const [{ c: novy } = { c: '' }] = await db()
      .execute<{ c: string }>(sql`insert into zakazka (nazov, vytvorene) values ('Silvester', '2030-12-31T23:30:00Z') returning cislo as c`)
      .then((r) => r.rows)
    expect(novy).toBe('2031-001')
  })

  it('prehľad, detail aj verzie majú číslo zákazky a čísla ponúk', async () => {
    ako('citatel')
    const zoznam = await zoznamZakaziek()
    expect(zoznam.find((z) => z.id === VZOR_ZAKAZKA_ID)?.cislo).toBe(`${ROK}-001`)
    const detail = (await detailZakazky(VZOR_ZAKAZKA_ID))!
    expect(detail.zakazka.cislo).toBe(`${ROK}-001`)
    expect(detail.verzie.map((v) => v.cisloPonuky)).toEqual([`${ROK}-001/1`])
    expect((await zoznamVerzii(VZOR_ZAKAZKA_ID))[0]?.cisloPonuky).toBe(`${ROK}-001/1`)
  })
})

describe('číslo ponuky a texty ponuky', () => {
  it('rozpracovaná verzia: odvodené číslo; odoslanie ho uloží (audit) a nová verzia má „/2“; vydaná verzia ostáva', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Ponuka s číslom' }, pouzivatelia.rozpoctar.id))
    const c = await cislo(z.zakazkaId)
    aktivuj(z.zakazkaId)
    expect((await nacitajPodkladyPonuky())?.hlavicka.cisloPonuky).toBe(`${c}/1`)
    expect((await nacitajPodkladyPonuky())?.subor.cisloPonuky).toBeNull()

    await db().transaction((tx) => odosliVerziuDb(tx, z.verziaId, pouzivatelia.rozpoctar.id))
    const [v1] = await db().select({ c: verziaRozpoctu.cisloPonuky }).from(verziaRozpoctu).where(eq(verziaRozpoctu.id, z.verziaId))
    expect(v1?.c).toBe(`${c}/1`)
    const [a] = await db().select().from(auditLog).where(sql`${auditLog.entitaId} = ${z.verziaId} and ${auditLog.pole} = 'cisloPonuky'`)
    expect(a).toMatchObject({ operacia: 'verzia.odosli', staraHodnota: null, novaHodnota: `${c}/1` })
    expect((await nacitajPodkladyPonuky())?.subor.cisloPonuky).toBe(`${c}/1`)

    const v2 = await db().transaction((tx) => novaVerziaDb(tx, z.zakazkaId, pouzivatelia.rozpoctar.id))
    expect(v2.cisloPonuky).toBeNull()
    aktivuj(z.zakazkaId)
    expect((await nacitajPodkladyPonuky())?.hlavicka.cisloPonuky).toBe(`${c}/2`)
    expect((await nacitajPodkladyVerzie(z.verziaId))?.hlavicka.cisloPonuky).toBe(`${c}/1`)
  })

  it('verzia odoslaná pred zavedením čísel (bez uloženého) má odvodené číslo', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Stará ponuka' }, pouzivatelia.rozpoctar.id))
    await db().transaction((tx) => odosliVerziuDb(tx, z.verziaId, null))
    // simulácia staršieho stavu: uložené číslo chýba (trigger uzamknutia sa obíde iba v teste)
    await db().execute(sql`alter table verzia_rozpoctu disable trigger strazit_uzamknutie`)
    await db().update(verziaRozpoctu).set({ cisloPonuky: null }).where(eq(verziaRozpoctu.id, z.verziaId))
    await db().execute(sql`alter table verzia_rozpoctu enable trigger strazit_uzamknutie`)
    expect((await nacitajPodkladyVerzie(z.verziaId))?.hlavicka.cisloPonuky).toBe(`${await cislo(z.zakazkaId)}/1`)
  })

  it('texty ponuky a platnosť v dňoch firmy zákazky idú do hlavičky a objektu ponuky (aktívna aj vydaná verzia)', async () => {
    ako('admin')
    const f = ok(await zoznamFiriem()).firmy.find((x) => x.predvolena)!
    ok(await ulozTextyPonukyFirmy(f.id, { uvod: 'Dobrý deň,\nposielame ponuku.', zaver: 'S pozdravom', platnostDni: 14 }, f.verziaRiadku))
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Texty' }, pouzivatelia.admin.id))
    aktivuj(z.zakazkaId)
    const p = await nacitajPonukuPreKlienta()
    expect(p?.ponuka.texty).toEqual({ uvod: 'Dobrý deň,\nposielame ponuku.', zaver: 'S pozdravom' })
    const dnes = dnesVBratislave()
    expect(p?.ponuka.hlavicka).toMatchObject({ datum: dnes, platnostDni: 14, platnostDo: pridajDni(dnes, 14) })
    const vydana = await nacitajPodkladyVerzie(z.verziaId)
    expect(vydana?.texty).toEqual({ uvod: 'Dobrý deň,\nposielame ponuku.', zaver: 'S pozdravom' })
    expect(vydana?.hlavicka.platnostDni).toBe(14)
  })
})
