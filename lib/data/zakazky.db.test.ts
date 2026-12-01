import { and, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, firma, polozka, zakazka, zakazkaKlient } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { nacitajShell } from '@/lib/pohlady/shell'
import { citajSubor } from '@/lib/testy/data'
import { zvacsenyZosit } from '@/lib/testy/velky-excel'
import { historiaModulu, historiaPolozky } from './historia'
import { COOKIE_AKTIVNEJ } from './jadro/aktivna'
import { nacitajVerziu } from './jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { VZOR_ZAKAZKA_ID } from './jadro/zakazky'
import { nacitajAktivnyRozpocet, nacitajAktivnyRozpocetAkJe } from './rozpocet'
import { cookiesAplikacie, prihlasenyAko, presmerovanie } from './testy/poziadavka'
import { ulozDavku } from './ukladanie'
import { ARCHIVACIA_VZORU } from './vzor'
import { aktivujVerziu, odosliVerziu, porovnajVerzie, vytvorNovuVerziu, zoznamVerzii } from './verzie'
import {
  aktivujZakazku,
  archivujZakazku,
  klientiZakaziek,
  nahladImportu,
  obnovZakazku,
  upravZakazku,
  zalozZakazku,
  zalozZakazkuZExcelu,
  zoznamZakaziek,
} from './zakazky'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)

const excel = citajSubor(SUBOR_VZORU)
const pouzivatelia = {} as Record<'admin' | 'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>

async function ako(rola: keyof typeof pouzivatelia) {
  prihlasenyAko(pouzivatelia[rola].cookie)
}

function excelFormular(polia: Record<string, string> = {}): FormData {
  const f = new FormData()
  f.set('subor', new File([excel as BlobPart], 'ROZPOCET_VZOR_opraveny.xlsx'))
  for (const [k, v] of Object.entries(polia)) f.set(k, v)
  return f
}

beforeAll(async () => {
  await vycistiDatabazu()
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
})

afterAll(async () => {
  await zatvorDb()
})

beforeEach(async () => {
  cookiesAplikacie().clear()
  await ako('rozpoctar')
})

describe('bez zákaziek', () => {
  it('aktívny rozpočet presmeruje na /zakazky, shell je bez zákazky, prehľad je prázdny', async () => {
    expect(await presmerovanie(nacitajAktivnyRozpocet())).toBe('/zakazky')
    expect(await nacitajAktivnyRozpocetAkJe()).toBeNull()
    expect(await nacitajShell()).toEqual({ zakazka: null, sumy: null })
    expect(await zoznamZakaziek()).toEqual([])
  })

  it('neprihlásený → prihlásenie', async () => {
    prihlasenyAko(null)
    expect(await presmerovanie(nacitajAktivnyRozpocet())).toMatch(/^\/prihlasenie/)
    expect(await presmerovanie(zoznamZakaziek())).toMatch(/^\/prihlasenie/)
  })
})

describe('zákazky, aktívna zákazka v cookie a verzie', () => {
  beforeAll(async () => {
    await seedVzorovejZakazky(db(), excel)
  })

  it('bez cookie je aktívna naposledy zmenená zákazka (vzor) so zlatými súčtami a verziami riadkov', async () => {
    const a = await nacitajAktivnyRozpocet()
    expect(a.zakazka).toMatchObject({ id: VZOR_ZAKAZKA_ID, nazov: 'VZOR – s klimatizáciami', klient: null, adresa: null, stav: 'rozpracovane' })
    expect(a.verzia).toMatchObject({ cislo: 1, uzamknuta: false, stav: 'rozpracovana', posledna: true })
    expect(a.smieUpravovat).toBe(true)
    const v = vypocitajZakazku(a.rozpocet)
    expect([v.dph.zaklad, v.dph.sDph, v.zisk.zaokruhlene]).toEqual(['66131.21', '81341.39', '10659.20'])
    expect(a.verzieRiadkov.rozpocet).toBe(1)
    expect(a.verzieRiadkov['modul:stavba-praca']).toBe(1)
    expect(a.verzieRiadkov['vymera:steny']).toBe(1)
    const p = a.rozpocet.moduly[0]?.polozky[0]
    expect(a.verzieRiadkov[`polozka:${p?.id}`]).toBe(1)
    expect(a.verzieRiadkov[`sekcia:${p?.sekciaId}`]).toBe(1)
    expect(await nacitajShell()).toEqual({
      zakazka: { nazov: 'VZOR – s klimatizáciami', verzia: 1 },
      sumy: { bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20', platitelDph: true },
    })
    expect(a.platitelDph).toBe(true)
    // každé volanie vráti vlastnú kópiu
    const b = await nacitajAktivnyRozpocet()
    expect(b.rozpocet).not.toBe(a.rozpocet)
  })

  it('Len na čítanie: vidí rozpočet, nesmie upravovať ani zakladať', async () => {
    await ako('citatel')
    expect((await nacitajAktivnyRozpocet()).smieUpravovat).toBe(false)
    expect(await zalozZakazku({ nazov: 'Nová' })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await upravZakazku(VZOR_ZAKAZKA_ID, { nazov: 'X' })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await archivujZakazku(VZOR_ZAKAZKA_ID)).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await vytvorNovuVerziu(VZOR_ZAKAZKA_ID)).toMatchObject({ ok: false, dovod: 'pristup' })
    expect((await zoznamZakaziek()).length).toBe(1)
  })

  it('prázdna zákazka: 18 modulov podľa katalógu bez predvýberu (bez nastavení Správy nič zapnuté), prirážka z Nastavení, aktivuje sa, v prehľade je prvá', async () => {
    expect(await zalozZakazku({ nazov: '  ' })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Zadajte názov zákazky.' })
    const z = await zalozZakazku({ nazov: 'Byt Ružinov', klient: { meno: 'Ján Novák', adresa: 'Hlavná 1, Bratislava' } })
    expect(z.ok).toBe(true)
    if (!z.ok) return
    expect(cookiesAplikacie().get(COOKIE_AKTIVNEJ)).toBe(z.zakazkaId)
    const a = await nacitajAktivnyRozpocet()
    expect(a.zakazka).toMatchObject({ id: z.zakazkaId, nazov: 'Byt Ružinov', klient: 'Ján Novák', adresa: 'Hlavná 1, Bratislava' })
    expect(a.rozpocet.moduly.map((m) => m.kod)).toHaveLength(18)
    expect(a.rozpocet.moduly.every((m) => m.prirazka === '0.2' && m.polozky.length === 0 && !m.zapnuty)).toBe(true)
    expect(a.rozpocet.sadzbaDph).toBe('0.23')
    const zoznam = await zoznamZakaziek()
    expect(zoznam.map((x) => x.nazov)).toEqual(['Byt Ružinov', 'VZOR – s klimatizáciami'])
    expect(zoznam[0]).toMatchObject({
      klient: { meno: 'Ján Novák' },
      verzia: { cislo: 1, uzamknuta: false },
      pocetVerzii: 1,
      sumy: { bezDph: '0.00' },
      zmenene: { kto: 'Test rozpoctar' },
    })
    expect(zoznam[1]?.sumy).toMatchObject({ bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20' })
    // osobné údaje klienta nie sú v AuditLogu
    const audit = await db().select().from(auditLog).where(eq(auditLog.zakazkaId, z.zakazkaId))
    expect(JSON.stringify(audit)).not.toContain('Ján Novák')
  })

  it('zákazka zo vzoru = hlboká kópia: zlaté súčty, nové id, rovnaké kľúče a odkazy na katalóg', async () => {
    const z = await zalozZakazku({ nazov: 'Zo vzoru' }, 'vzor')
    if (!z.ok) throw new Error(z.sprava)
    const a = await nacitajAktivnyRozpocet()
    expect(a.zakazka.id).toBe(z.zakazkaId)
    expect(vypocitajZakazku(a.rozpocet).dph.zaklad).toBe('66131.21')
    const vzor = await db()
      .select({ kluc: polozka.kluc, id: polozka.id, katalog: polozka.katalogPolozkaId })
      .from(polozka)
      .where(sql`${polozka.modulId} in (select m.id from modul m join verzia_rozpoctu v on v.id = m.verzia_id where v.zakazka_id = ${VZOR_ZAKAZKA_ID})`)
    const kopia = await db()
      .select({ kluc: polozka.kluc, id: polozka.id, katalog: polozka.katalogPolozkaId })
      .from(polozka)
      .where(sql`${polozka.modulId} in (select id from modul where verzia_id = ${z.verziaId})`)
    expect(kopia).toHaveLength(365)
    const podlaKluca = new Map(vzor.map((p) => [p.kluc, p]))
    expect(kopia.every((p) => podlaKluca.get(p.kluc) && podlaKluca.get(p.kluc)?.id !== p.id && podlaKluca.get(p.kluc)?.katalog === p.katalog)).toBe(true)
  })

  it('aktivovanie: platná zákazka a verzia, cudzia verzia = posledná, archivovaná ani nezmysel nie', async () => {
    const zoznam = await zoznamZakaziek()
    const vzor = zoznam.find((x) => x.id === VZOR_ZAKAZKA_ID)
    const ina = zoznam.find((x) => x.id !== VZOR_ZAKAZKA_ID)
    expect(await aktivujZakazku(VZOR_ZAKAZKA_ID)).toEqual({ ok: true, zakazkaId: VZOR_ZAKAZKA_ID, verziaId: null })
    expect((await nacitajAktivnyRozpocet()).zakazka.id).toBe(VZOR_ZAKAZKA_ID)
    expect(await aktivujZakazku(VZOR_ZAKAZKA_ID, ina?.verzia?.id as string)).toEqual({ ok: true, zakazkaId: VZOR_ZAKAZKA_ID, verziaId: null })
    expect(await aktivujZakazku(VZOR_ZAKAZKA_ID, vzor?.verzia?.id as string)).toEqual({
      ok: true,
      zakazkaId: VZOR_ZAKAZKA_ID,
      verziaId: vzor?.verzia?.id,
    })
    expect(cookiesAplikacie().get(COOKIE_AKTIVNEJ)).toBe(`${VZOR_ZAKAZKA_ID}.${vzor?.verzia?.id}`)
    expect(await aktivujZakazku('nezmysel')).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await aktivujZakazku(crypto.randomUUID())).toMatchObject({ ok: false, dovod: 'neexistuje' })
    // Len na čítanie smie aktivovať
    await ako('citatel')
    expect((await aktivujZakazku(ina?.id as string)).ok).toBe(true)
    // neplatná cookie → naposledy zmenená zákazka
    cookiesAplikacie().set(COOKIE_AKTIVNEJ, 'nieco-zle')
    expect((await nacitajAktivnyRozpocet()).zakazka.id).toBe(zoznam[0]?.id)
  })

  it('úprava zákazky a klienta so súbežnou úpravou; audit bez osobných údajov', async () => {
    const z = (await zoznamZakaziek()).find((x) => x.nazov === 'Byt Ružinov')
    if (!z) throw new Error('zákazka')
    const u = await upravZakazku(z.id, { nazov: 'Byt Ružinov – 3 izby', klient: { telefon: '+421 900 000 000', meno: 'Ján Novák' } }, z.verziaRiadku)
    expect(u).toMatchObject({ ok: true, verziaRiadku: z.verziaRiadku + 1 })
    expect(await upravZakazku(z.id, { nazov: 'Iný' }, z.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(await upravZakazku(z.id, { stav: 'neznamy' as never })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await upravZakazku(crypto.randomUUID(), { nazov: 'X' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    const audit = await db()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.zakazkaId, z.id), eq(auditLog.operacia, 'zakazka.uprav')))
    expect(audit.map((a) => [a.entita, a.pole, a.staraHodnota, a.novaHodnota])).toEqual([
      ['zakazka', 'nazov', 'Byt Ružinov', 'Byt Ružinov – 3 izby'],
      ['zakazka_klient', 'telefon', null, null],
    ])
    // kontakty klienta sú iba v Prehľade zákaziek
    expect((await zoznamZakaziek()).find((x) => x.id === z.id)?.klient).toEqual({
      meno: 'Ján Novák',
      adresa: 'Hlavná 1, Bratislava',
      email: null,
      telefon: '+421 900 000 000',
      ico: null,
      dic: null,
      icDph: null,
      vies: null,
    })
  })

  it('firemný odberateľ: IČO, DIČ, IČ DPH a výsledok VIES; zmena IČ DPH výsledok zruší; audit bez hodnôt', async () => {
    const z = (await zoznamZakaziek()).find((x) => x.nazov.startsWith('Byt Ružinov'))
    if (!z) throw new Error('zákazka')
    const vies = { stav: 'platne' as const, icDph: 'SK2020000006', kedy: '2026-11-24T10:00:00.000Z', nazov: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5\n040 01 Košice' }
    expect(await upravZakazku(z.id, { klient: { ico: '12 345 678', dic: '2020000006', icDph: 'sk 2020000006', vies } })).toMatchObject({ ok: true })
    let k = (await zoznamZakaziek()).find((x) => x.id === z.id)?.klient
    expect(k).toMatchObject({ ico: '12345678', dic: '2020000006', icDph: 'SK2020000006', vies })
    // výsledok pre iné číslo sa neuloží; zmena čísla bez nového výsledku ten starý zruší
    expect(await upravZakazku(z.id, { klient: { vies: { ...vies, icDph: 'SK2020000001' } } })).toMatchObject({ ok: true })
    expect((await zoznamZakaziek()).find((x) => x.id === z.id)?.klient.vies).toBeNull()
    expect(await upravZakazku(z.id, { klient: { vies } })).toMatchObject({ ok: true })
    expect(await upravZakazku(z.id, { klient: { icDph: 'SK2020000002' } })).toMatchObject({ ok: true })
    k = (await zoznamZakaziek()).find((x) => x.id === z.id)?.klient
    expect(k).toMatchObject({ icDph: 'SK2020000002', vies: null })
    expect(await upravZakazku(z.id, { klient: { ico: '12' } })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('IČO') })
    expect(await upravZakazku(z.id, { klient: { icDph: 'abc' } })).toMatchObject({ ok: false, dovod: 'neplatne' })
    const audit = await db()
      .select({ pole: auditLog.pole, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
      .from(auditLog)
      .where(and(eq(auditLog.zakazkaId, z.id), eq(auditLog.entita, 'zakazka_klient')))
    expect(audit.some((a) => a.pole === 'icDph')).toBe(true)
    expect(audit.every((a) => a.stara === null && a.nova === null)).toBe(true)
    expect(JSON.stringify(audit)).not.toMatch(/2020000006|ODBERATEĽ/)
  })

  it('firma, ktorá ponuku vystavuje: predvolená pri založení, výber v dialógu, zmena v zákazke; neaktívnu nová zákazka nedostane', async () => {
    const [predvolena] = await db().select().from(firma).where(eq(firma.predvolena, true))
    const [druha] = await db().insert(firma).values({ nazov: 'Druhá firma s. r. o.', poradie: 1, predponaCisla: 'DF' }).returning()
    const [stara] = await db().insert(firma).values({ nazov: 'Stará firma', aktivna: false, poradie: 2, predponaCisla: 'SF' }).returning()
    const bez = await zalozZakazku({ nazov: 'Firma – bez výberu' })
    const s = await zalozZakazku({ nazov: 'Firma – druhá', firmaId: druha!.id })
    if (!bez.ok || !s.ok) throw new Error('založenie')
    const zoznam = await zoznamZakaziek()
    expect(zoznam.find((x) => x.id === bez.zakazkaId)?.firma).toEqual({ id: predvolena!.id, nazov: 'Firma bez názvu' })
    expect(zoznam.find((x) => x.id === s.zakazkaId)?.firma).toEqual({ id: druha!.id, nazov: 'Druhá firma s. r. o.' })
    expect(await zalozZakazku({ nazov: 'Firma – neaktívna', firmaId: stara!.id })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('neaktívna') })
    expect(await zalozZakazku({ nazov: 'Firma – neexistuje', firmaId: crypto.randomUUID() })).toMatchObject({ ok: false, dovod: 'neexistuje' })

    const z = zoznam.find((x) => x.id === s.zakazkaId)!
    const u = await upravZakazku(z.id, { firmaId: predvolena!.id }, z.verziaRiadku)
    expect(u).toMatchObject({ ok: true, firmaId: predvolena!.id, verziaRiadku: z.verziaRiadku + 1 })
    expect(await upravZakazku(z.id, { firmaId: stara!.id })).toMatchObject({ ok: false, dovod: 'neplatne' })
    // zákazka s neaktívnou firmou si ju nechá (zmena iných údajov ju nepýta)
    await db().update(zakazka).set({ firmaId: stara!.id }).where(eq(zakazka.id, z.id))
    expect(await upravZakazku(z.id, { firmaId: stara!.id, nazov: 'Firma – druhá (stará)' })).toMatchObject({ ok: true })
    const audit = await db()
      .select({ stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
      .from(auditLog)
      .where(and(eq(auditLog.zakazkaId, z.id), eq(auditLog.pole, 'firmaId')))
    expect(audit).toEqual([{ stara: { id: druha!.id, nazov: 'Druhá firma s. r. o.' }, nova: { id: predvolena!.id, nazov: '' } }])
    await db().delete(zakazka).where(inArray(zakazka.id, [bez.zakazkaId, s.zakazkaId]))
    await db().delete(firma).where(inArray(firma.id, [druha!.id, stara!.id]))
  })

  it('archivácia: zákazka zmizne z prehľadu, aktívnou sa stane iná; obnovenie ju vráti', async () => {
    const z = (await zoznamZakaziek()).find((x) => x.nazov.startsWith('Byt Ružinov'))
    if (!z) throw new Error('zákazka')
    await aktivujZakazku(z.id)
    expect(await archivujZakazku(z.id)).toEqual({ ok: true })
    expect((await zoznamZakaziek()).some((x) => x.id === z.id)).toBe(false)
    const archivovane = await zoznamZakaziek({ archivovane: true })
    expect(archivovane.map((x) => x.id)).toEqual([z.id])
    expect(archivovane[0]?.archivovana).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect((await nacitajAktivnyRozpocet()).zakazka.id).not.toBe(z.id)
    expect(await aktivujZakazku(z.id)).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await obnovZakazku(z.id)).toEqual({ ok: true })
    expect((await zoznamZakaziek()).some((x) => x.id === z.id)).toBe(true)
    expect(await zoznamZakaziek({ archivovane: true })).toEqual([])
    expect((await zoznamZakaziek()).find((x) => x.id === z.id)?.archivovana).toBeNull()
  })

  it('odoslanie uzamkne verziu; nová verzia je hlboká kópia; zmena v novej nezmení starú; porovnanie podľa kľúča', async () => {
    const z = await zalozZakazku({ nazov: 'Verzie' }, 'vzor')
    if (!z.ok) throw new Error(z.sprava)
    const odoslana = await odosliVerziu(z.verziaId)
    expect(odoslana.ok).toBe(true)
    expect(await odosliVerziu(z.verziaId)).toMatchObject({ ok: false, dovod: 'zamknute' })
    const a1 = await nacitajAktivnyRozpocet()
    expect(a1.verzia).toMatchObject({ uzamknuta: true, stav: 'odoslana' })
    expect(a1.smieUpravovat).toBe(false)
    expect(a1.zakazka.stav).toBe('odoslane')
    // uzamknutú verziu nedovolí zmeniť ani databáza (RZ001)
    const p1 = a1.rozpocet.moduly[0]?.polozky[0]
    await expect(db().update(polozka).set({ predmet: 'X' }).where(eq(polozka.id, p1?.id as string))).rejects.toMatchObject({
      cause: { code: 'RZ001' },
    })

    const nova = await vytvorNovuVerziu(z.zakazkaId)
    expect(nova).toMatchObject({ ok: true, cislo: 2 })
    if (!nova.ok) return
    const a2 = await nacitajAktivnyRozpocet()
    expect(a2.verzia).toMatchObject({ id: nova.verziaId, cislo: 2, uzamknuta: false, posledna: true, najnovsia: null })
    expect(a2.smieUpravovat).toBe(true)
    expect(a2.rozpocet.moduly[0]?.polozky[0]?.id).not.toBe(p1?.id)
    expect(vypocitajZakazku(a2.rozpocet).dph.zaklad).toBe('66131.21')
    // zmena v novej verzii
    const p2 = a2.rozpocet.moduly[0]?.polozky[0]
    await db().update(polozka).set({ nakupMj: '999' }).where(eq(polozka.id, p2?.id as string))
    const v1 = await nacitajVerziu(db(), z.verziaId)
    expect(v1?.rozpocet.moduly[0]?.polozky[0]?.nakupMj).toBe(p1?.nakupMj)
    expect(vypocitajZakazku(v1?.rozpocet as NonNullable<typeof v1>['rozpocet']).dph.zaklad).toBe('66131.21')

    const porovnanie = await porovnajVerzie(z.verziaId, nova.verziaId)
    if (!porovnanie.ok) throw new Error(porovnanie.sprava)
    expect(porovnanie.porovnanie.polozky.pridane).toEqual([])
    expect(porovnanie.porovnanie.polozky.odobrate).toEqual([])
    expect(porovnanie.porovnanie.polozky.zmenene.map((x) => x.zmeny)).toEqual([[{ pole: 'nakupMj', stara: p1?.nakupMj, nova: '999' }]])
    expect(porovnanie.porovnanie.moduly[0]?.predaj.rozdiel).not.toBe('0.00')

    // zoznam verzií: najnovšia prvá, odoslaná s autorom
    const verzie = await zoznamVerzii(z.zakazkaId)
    expect(verzie.map((v) => v.cislo)).toEqual([2, 1])
    expect(verzie[1]?.uzamknuta?.kto).toBe('Test rozpoctar')
    expect(verzie[0]).toMatchObject({ zdrojovaVerziaId: z.verziaId, uzamknuta: null })
    // staršia verzia sa dá aktivovať na prezretie (iba na čítanie)
    expect(await aktivujVerziu(z.verziaId)).toEqual({ ok: true, zakazkaId: z.zakazkaId, verziaId: z.verziaId })
    // kolo k22 A2: staršia verzia pozná najnovšiu (pás „Otvoriť verziu 2 (rozpracovaná)“), najnovšia nie
    expect((await nacitajAktivnyRozpocet()).verzia).toMatchObject({ cislo: 1, posledna: false, uzamknuta: true, najnovsia: { cislo: 2, stav: 'rozpracovana' } })
    expect(await aktivujVerziu(crypto.randomUUID())).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await porovnajVerzie(crypto.randomUUID(), z.verziaId)).toMatchObject({ ok: false, dovod: 'neexistuje' })

    // neodoslaná staršia verzia (po vytvorení novšej) je tiež iba na prezretie – ukladanie ju odmietne
    const v3 = await vytvorNovuVerziu(z.zakazkaId)
    if (!v3.ok) throw new Error(v3.sprava)
    expect(await aktivujVerziu(nova.verziaId)).toMatchObject({ ok: true })
    const a3 = await nacitajAktivnyRozpocet()
    expect(a3.verzia).toMatchObject({ cislo: 2, uzamknuta: false, posledna: false, najnovsia: { cislo: 3, stav: 'rozpracovana' } })
    expect(a3.smieUpravovat).toBe(false)
    const zmena = [{ typ: 'vymera.uprav' as const, kod: 'steny', zmeny: { hodnota: '80' } }]
    expect(
      await ulozDavku({
        id: crypto.randomUUID(),
        verziaRozpoctuId: nova.verziaId,
        operacie: zmena,
        ocakavaneVerzie: { 'vymera:steny': a3.verzieRiadkov['vymera:steny'] ?? null },
        zdroj: 'rucne',
        spatZnova: null,
        navrhId: null,
      }),
    ).toMatchObject({ ok: false, dovod: 'zamknute', sprava: expect.stringContaining('staršia verzia') })
  })

  it('import Excelu: náhľad s problémami a súčtami, potom založenie s pôvodom položiek v AuditLogu', async () => {
    const nahlad = await nahladImportu(excelFormular())
    if (!nahlad.ok) throw new Error(nahlad.sprava)
    expect(nahlad.pocetPoloziek).toBe(365)
    expect(nahlad.prehlad).toHaveLength(18)
    expect(nahlad.problemy.length).toBeGreaterThan(0)
    expect(nahlad.sumy).toMatchObject({ bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20' })
    expect(await nahladImportu(new FormData())).toMatchObject({ ok: false, dovod: 'neplatne' })
    const zly = new FormData()
    zly.set('subor', new File([new Uint8Array([1, 2, 3])], 'zly.xlsx'))
    expect(await nahladImportu(zly)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Súbor sa nepodarilo prečítať ako zošit Excelu.' })
    // súbor nad 1 MB (predvolený limit server actions) prejde, nad 10 MB vlastná slovenská hláška
    const velky = await zvacsenyZosit(excel)
    expect(velky.length).toBeGreaterThan(1024 * 1024)
    const sVelkym = new FormData()
    sVelkym.set('subor', new File([velky as BlobPart], 'velky.xlsx'))
    expect(await nahladImportu(sVelkym)).toMatchObject({ ok: true, nazovSuboru: 'velky.xlsx', pocetPoloziek: 365, sumy: { bezDph: '66131.21' } })
    const prilis = new FormData()
    prilis.set('subor', new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'prilis.xlsx'))
    expect(await nahladImportu(prilis)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Súbor je väčší ako 10 MB.' })

    const z = await zalozZakazkuZExcelu(excelFormular({ nazov: 'Import', klientMeno: 'Eva' }))
    if (!z.ok) throw new Error(z.sprava)
    expect(z.problemy).toEqual(nahlad.problemy)
    const a = await nacitajAktivnyRozpocet()
    expect(a.zakazka).toMatchObject({ id: z.zakazkaId, nazov: 'Import', klient: 'Eva' })
    expect(vypocitajZakazku(a.rozpocet).dph.zaklad).toBe('66131.21')
    const [audit] = await db()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.zakazkaId, z.zakazkaId), eq(auditLog.entita, 'zakazka')))
    expect(audit).toMatchObject({ zdroj: 'import', operacia: 'zakazka.import', ktoId: pouzivatelia.rozpoctar.id })
    expect(audit?.novaHodnota).toMatchObject({ subor: 'ROZPOCET_VZOR_opraveny.xlsx' })
  })

  it('história položky a modulu', async () => {
    const a = await nacitajAktivnyRozpocet()
    const p = a.rozpocet.moduly[0]?.polozky[0]
    const h = await historiaPolozky(p?.id as string)
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ zdroj: 'import', pole: null, entita: 'polozka', cisloVerzie: 1, kto: { id: pouzivatelia.rozpoctar.id } })
    const hm = await historiaModulu(a.verzia.id, 'stavba-praca')
    expect(hm.map((x) => [x.entita, x.pole])).toEqual([['modul', null]])
    const sPolozkami = await historiaModulu(a.verzia.id, 'stavba-praca', { ajPolozky: true })
    expect(sPolozkami.length).toBeGreaterThan(51)
    expect(await historiaPolozky('nezmysel')).toEqual([])
    expect(await historiaModulu(a.verzia.id, 'neexistuje')).toEqual([])
  })

  it('zoznam zákaziek: posledná zmena podľa AuditLogu', async () => {
    const zoznam = await zoznamZakaziek()
    const casy = zoznam.map((x) => x.zmenene.kedy)
    expect([...casy].sort().reverse()).toEqual(casy)
    expect(zoznam.find((x) => x.id === VZOR_ZAKAZKA_ID)?.zmenene.kto).toBeNull()
    const [z] = await db().select().from(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    expect(z?.archivovanaKedy).toBeNull()
  })

  it('k24 a-B6: klienti z predošlých zákaziek – meno, adresa a kontakty, rovnaký klient raz, bez vzoru; výber prejde do novej zákazky aj z Excelu', async () => {
    const a = await zalozZakazku({ nazov: 'Garáž Hrubý', klient: { meno: 'Ján Hrubý', adresa: 'Hlavná 1, Senec', telefon: '0905 111 222' } })
    const b = await zalozZakazku({ nazov: 'Chata Hrubý', klient: { meno: 'Ján Hrubý', adresa: 'Hlavná 1, Senec', email: 'jan@hruby.sk' } })
    expect([a.ok, b.ok]).toEqual([true, true])
    const klienti = await klientiZakaziek()
    const jan = klienti.filter((k) => k.meno === 'Ján Hrubý')
    expect(jan).toEqual([{ meno: 'Ján Hrubý', adresa: 'Hlavná 1, Senec', email: 'jan@hruby.sk', telefon: '0905 111 222', ico: '', dic: '', icDph: '', vies: null }])
    expect(klienti.some((k) => k.meno === 'Ján Novák')).toBe(true)
    expect(klienti.every((k) => k.meno.trim() !== '')).toBe(true)

    const c = await zalozZakazku({ nazov: 'Dom Hrubý', klient: jan[0] })
    if (!c.ok) throw new Error(c.sprava)
    const [kc] = await db().select().from(zakazkaKlient).where(eq(zakazkaKlient.zakazkaId, c.zakazkaId))
    expect(kc).toMatchObject({ meno: 'Ján Hrubý', adresa: 'Hlavná 1, Senec', email: 'jan@hruby.sk', telefon: '0905 111 222' })

    const e = await zalozZakazkuZExcelu(excelFormular({ nazov: 'Import Hrubý', klientMeno: 'Ján Hrubý', klientAdresa: 'Hlavná 1, Senec', klientKontakty: JSON.stringify({ telefon: '0905 111 222', email: 'jan@hruby.sk' }) }))
    if (!e.ok) throw new Error(e.sprava)
    const [ke] = await db().select().from(zakazkaKlient).where(eq(zakazkaKlient.zakazkaId, e.zakazkaId))
    expect(ke).toMatchObject({ meno: 'Ján Hrubý', email: 'jan@hruby.sk', telefon: '0905 111 222' })
    expect(await zalozZakazkuZExcelu(excelFormular({ nazov: 'Zlé', klientKontakty: '{zle' }))).toEqual({ ok: false, dovod: 'neplatne', sprava: 'Kontakty klienta nie sú platné.' })

    prihlasenyAko(null)
    expect(await presmerovanie(klientiZakaziek())).toMatch(/^\/prihlasenie/)
  })

  it('k24 a-A2: vzor firmy archivuje a obnovuje iba správca – rozpočtár dostane „pristup“ s vetou', async () => {
    expect(await archivujZakazku(VZOR_ZAKAZKA_ID)).toEqual({ ok: false, dovod: 'pristup', sprava: ARCHIVACIA_VZORU })
    expect((await zoznamZakaziek()).some((x) => x.id === VZOR_ZAKAZKA_ID)).toBe(true)
    await ako('admin')
    expect(await archivujZakazku(VZOR_ZAKAZKA_ID)).toEqual({ ok: true })
    await ako('rozpoctar')
    expect(await obnovZakazku(VZOR_ZAKAZKA_ID)).toEqual({ ok: false, dovod: 'pristup', sprava: ARCHIVACIA_VZORU })
    expect((await zoznamZakaziek({ archivovane: true })).map((x) => x.id)).toContain(VZOR_ZAKAZKA_ID)
    await ako('admin')
    expect(await obnovZakazku(VZOR_ZAKAZKA_ID)).toEqual({ ok: true })
    // obyčajnú zákazku archivuje aj rozpočtár ďalej (test „archivácia“ vyššie)
  })
})
