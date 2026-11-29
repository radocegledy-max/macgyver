/**
 * Dotiahnutie Konceptu 2 (kontrola celku) nad testovacou databázou: stránkovanie a filtre cenníka v SQL a počty pri
 * filtroch jedným ľahkým dotazom (zhodné s počtami z celého cenníka), pole a druh konfliktu v chybách, „systém“ ako
 * autor pri konflikte, verzia pri deaktivácii dodávateľa, zmazanie nepoužitých záznamov (položka cenníka, MJ, krok,
 * miestnosť – použité sa iba deaktivujú) a História zmien s názvom entity, číslom zákazky a filtrami „celý rozpočet“
 * a „mimo zákaziek“.
 */
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { poctyFiltrov, type FilterPoctov } from '@/lib/cennik'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka, mernaJednotka, polozka, sablonaMiestnosti, zakazka } from '@/lib/db/schema'
import {
  detailDodavatela,
  filtreHistorie,
  historiaZmien,
  nastavAktivnehoDodavatela,
  poctyCennika,
  upravMernuJednotku,
  zalozDodavatela,
  zalozMernuJednotku,
  zalozPolozkuCennika,
  zalozSablonuMiestnosti,
  zalozSablonuSekcie,
  zmazMernuJednotku,
  zmazPolozkuCennika,
  zmazSablonuMiestnosti,
  zmazSablonuSekcie,
  zoznamCennika,
  zoznamMernychJednotiek,
  zoznamSablonSekcii,
  upravDodavatela,
  upravPolozkuCennika,
} from '@/lib/sprava/akcie'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import { novaPolozka, pridajPolozku, type Davka } from '@/lib/operacie'
import { textZmenyZakazky } from '@/lib/pohlady/evidencia'
import { detailZakazky } from '../evidencia'
import { nacitajVerziu } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { KTO_SYSTEM, zalozPrazdnuZakazkuDb, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
let pouzivatelia: PouzivateliaTestu

beforeAll(async () => {
  ;({ ako, pouzivatelia } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

/** Celý cenník (aj archivovaný) po stranách – na porovnanie s počtami a poradím. */
async function celyCennik(): Promise<PolozkaCennika[]> {
  const out: PolozkaCennika[] = []
  for (let strana = 1; ; strana++) {
    const s = ok(await zoznamCennika({ archivovane: 'vsetky', naStranu: 500, strana }))
    out.push(...s.polozky)
    if (strana >= s.pocetStran) return out
  }
}

describe('cenník: stránkovanie v databáze a počty pri filtroch', () => {
  it('strany na seba nadväzujú v poradí konfigurátor → krok šablóny → poradie; filtre a hľadanie ako predtým', async () => {
    const vsetky = ok(await zoznamCennika({ naStranu: 500 }))
    const stran = Math.ceil(vsetky.spolu / 50)
    const po50 = Array.from({ length: stran }, async (_, i) => ok(await zoznamCennika({ naStranu: 50, strana: i + 1 })).polozky)
    const spojene = (await Promise.all(po50)).flat()
    expect(spojene.map((p) => p.id)).toEqual(vsetky.polozky.map((p) => p.id))
    expect(vsetky.spolu).toBe(vsetky.polozky.length)
    // strana za koncom = posledná strana
    const posledna = ok(await zoznamCennika({ naStranu: 50, strana: 999 }))
    expect(posledna.strana).toBe(posledna.pocetStran)
    // konfigurátor → kroky v poradí šablóny, nezaradené na konci
    const sablona = ok(await zoznamSablonSekcii('stavba-praca')).sablony.filter((s) => s.aktivna).map((s) => s.nazov)
    const stavba = ok(await zoznamCennika({ modul: 'stavba-praca', naStranu: 500 })).polozky
    const kroky = [...new Set(stavba.map((p) => p.sekcia))]
    expect(kroky).toEqual(sablona.filter((n) => kroky.includes(n)))
    // sekcia, dodávateľ, bez ceny a hľadanie (bez diakritiky, viac slov) – počty sedia so stranou
    const sekcia = ok(await zoznamCennika({ modul: 'stavba-praca', sekcia: 'práce búracie', naStranu: 500 }))
    expect(sekcia.spolu).toBeGreaterThan(0)
    expect(sekcia.polozky.every((p) => p.sekcia.toLowerCase() === 'práce búracie')).toBe(true)
    const bezCeny = ok(await zoznamCennika({ bezCeny: true, naStranu: 500 }))
    expect(bezCeny.polozky.every((p) => p.rezim === 'bezCeny')).toBe(true)
    expect(bezCeny.spolu).toBe(vsetky.polozky.filter((p) => p.rezim === 'bezCeny').length)
    const hladanie = ok(await zoznamCennika({ hladat: 'demontaz dveri', naStranu: 2 }))
    expect(hladanie.polozky.length).toBeLessThanOrEqual(2)
    expect(hladanie.spolu).toBe(vsetky.polozky.filter((p) => /demont/i.test(p.nazov) && /dver/i.test(p.nazov)).length)
    // použitie v zákazkách sa počíta pre stranu
    expect(vsetky.polozky.some((p) => p.pouzitaVZakazkach > 0)).toBe(true)
  })

  it('počty pri filtroch zo servera = počty z celého cenníka (aj s hľadaním, dodávateľom a archívom)', async () => {
    const cely = await celyCennik()
    const dodavatel = cely.find((p) => p.dodavatel)?.dodavatel?.id ?? null
    const filtre: FilterPoctov[] = [
      { modul: null, sekcia: null, dodavatel: null, zobrazenie: 'aktivne', hladat: '' },
      { modul: 'stavba-praca', sekcia: 'Práce búracie', dodavatel: null, zobrazenie: 'aktivne', hladat: '' },
      { modul: null, sekcia: null, dodavatel, zobrazenie: 'bezCeny', hladat: '' },
      { modul: 'baterie-sanita-obklad-dlazba-radiatory', sekcia: null, dodavatel: 'bez', zobrazenie: 'archivovane', hladat: 'bateria' },
    ]
    for (const f of filtre) {
      const { suhrn, vazby, ...pocty } = ok(await poctyCennika(f)).pocty
      expect(pocty).toEqual(poctyFiltrov(cely, f))
      expect(suhrn).toEqual({ aktivne: cely.filter((p) => p.aktivna).length, bezCeny: cely.filter((p) => p.aktivna && p.rezim === 'bezCeny').length })
      expect(vazby).toEqual([...new Set(cely.flatMap((p) => (p.predvolenaVazba ? [p.predvolenaVazba] : [])))].sort())
    }
    // iba cenník jedného konfigurátora (nastavenia konfigurátora)
    const podlaha = ok(await poctyCennika({}, { modul: 'podlaha' })).pocty
    expect(podlaha.spoluModuly).toBe(cely.filter((p) => p.aktivna && p.modulKod === 'podlaha').length)
    expect(await poctyCennika({}, { modul: 'neexistuje' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await poctyCennika({ zobrazenie: 'zle' as 'aktivne' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'zobrazenie' })
    ako('citatel')
    expect(await poctyCennika()).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})

describe('chyby s poľom a druhom konfliktu', () => {
  it('neplatný vstup nesie pole (aj vnorené), duplicitný kód je „duplicita“, súbežná úprava „subezna“', async () => {
    expect(await zalozPolozkuCennika({ nazov: 'Test pole', modulKod: 'podlaha', cena: { nakupMj: 'veľa' } })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      pole: 'cena.nakupMj',
    })
    expect(await zalozPolozkuCennika({ nazov: '', modulKod: 'podlaha' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'nazov' })
    const a = ok(await zalozPolozkuCennika({ nazov: 'Kód A', modulKod: 'podlaha', kod: 'KONTROLA-1' })).polozka
    expect(await zalozPolozkuCennika({ nazov: 'Kód B', modulKod: 'podlaha', kod: 'KONTROLA-1' })).toMatchObject({
      ok: false,
      dovod: 'konflikt',
      konflikt: 'duplicita',
      pole: 'kod',
    })
    ok(await upravPolozkuCennika(a.id, { nazov: 'Kód A2' }, a.verziaRiadku))
    expect(await upravPolozkuCennika(a.id, { nazov: 'Kód A3' }, a.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    expect(await zalozMernuJednotku({ znacka: 'KS' })).toMatchObject({ ok: false, konflikt: 'duplicita', pole: 'znacka' })
    expect(await zalozDodavatela({ nazov: 'ibv' })).toMatchObject({ ok: false, konflikt: 'duplicita', pole: 'nazov' })
  })

  it('záznam naposledy zmenený naplnením (bez autora) hlási pri konflikte systém, nie „niekto iný“', async () => {
    const m2 = ok(await zoznamMernychJednotiek()).jednotky.find((j) => j.znacka === 'm²')!
    expect(m2.zmenene.kto).toBeNull()
    const v = await upravMernuJednotku('m²', { nazov: 'štvorcový meter' }, m2.verziaRiadku + 5)
    expect(v).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    expect(v.ok ? '' : v.sprava).toContain(KTO_SYSTEM)
    expect(v.ok ? '' : v.sprava).not.toContain('niekto iný')
  })

  it('deaktivácia dodávateľa kontroluje verziu riadku', async () => {
    const d = ok(await zalozDodavatela({ nazov: 'Kontrola verzie s. r. o.' })).dodavatel
    ok(await upravDodavatela(d.id, { telefon: '0900 000 000' }, d.verziaRiadku))
    expect(await nastavAktivnehoDodavatela(d.id, false, d.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    const cerstvy = ok(await detailDodavatela(d.id)).dodavatel
    expect(ok(await nastavAktivnehoDodavatela(d.id, false, cerstvy.verziaRiadku)).dodavatel.aktivny).toBe(false)
    // bez verzie ako doteraz (bez kontroly)
    expect(ok(await nastavAktivnehoDodavatela(d.id, true)).dodavatel.aktivny).toBe(true)
  })
})

describe('zmazanie nepoužitého záznamu (použitý sa iba deaktivuje)', () => {
  it('položka cenníka: nepoužitá sa zmaže aj s cenami a auditom; použitá v zákazke nie', async () => {
    const nova = ok(await zalozPolozkuCennika({ nazov: 'Na zmazanie', modulKod: 'okna', cena: { nakupMj: '10' } })).polozka
    expect(await zmazPolozkuCennika(nova.id, nova.verziaRiadku + 1)).toMatchObject({ ok: false, konflikt: 'subezna' })
    expect(await zmazPolozkuCennika(nova.id, nova.verziaRiadku)).toEqual({ ok: true })
    expect(await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, nova.id))).toEqual([])
    const [a] = await db()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entitaId, nova.id), eq(auditLog.operacia, 'cennik.zmaz')))
    expect(a).toMatchObject({ entita: 'katalog_polozka', pole: null, novaHodnota: null, staraHodnota: expect.objectContaining({ nazov: 'Na zmazanie' }) })
    // použitá vo vzorovej zákazke
    const [pouzita] = await db().select({ id: polozka.katalogPolozkaId }).from(polozka).where(sql`${polozka.katalogPolozkaId} is not null`).limit(1)
    const v = await zmazPolozkuCennika(pouzita!.id as string)
    expect(v).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('môžete ju archivovať') })
    ako('rozpoctar')
    expect(await zmazPolozkuCennika(pouzita!.id as string)).toMatchObject({ ok: false, dovod: 'pristup' })
  })

  it('merná jednotka, krok šablóny a miestnosť: nepoužité zmazať, použité nie (s vysvetlením)', async () => {
    ok(await zalozMernuJednotku({ znacka: 'pár', nazov: 'pár' }))
    const par = ok(await zoznamMernychJednotiek()).jednotky.find((j) => j.znacka === 'pár')!
    expect(ok(await zmazMernuJednotku('pár', par.verziaRiadku)).jednotky.some((j) => j.znacka === 'pár')).toBe(false)
    expect(await db().select().from(mernaJednotka).where(eq(mernaJednotka.znacka, 'pár'))).toEqual([])
    expect(await zmazMernuJednotku('m²')).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('môžete ju deaktivovať') })

    const sablony = ok(await zalozSablonuSekcie({ modulKod: 'okna', nazov: 'Krok na zmazanie' })).sablony
    const krok = sablony.find((s) => s.nazov === 'Krok na zmazanie')!
    expect(ok(await zmazSablonuSekcie(krok.id, krok.verziaRiadku)).sablony.some((s) => s.id === krok.id)).toBe(false)
    const plny = ok(await zoznamSablonSekcii('stavba-praca')).sablony.find((s) => s.pocetPoloziek > 0)!
    expect(await zmazSablonuSekcie(plny.id)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('Presuňte ich') })

    const miestnosti = ok(await zalozSablonuMiestnosti({ kod: '9.99', nazov: 'Sklad' })).miestnosti
    const m = miestnosti.find((x) => x.kod === '9.99')!
    expect(ok(await zmazSablonuMiestnosti(m.id, m.verziaRiadku)).miestnosti.some((x) => x.id === m.id)).toBe(false)
    // miestnosť, ktorú má položka zákazky („1.01 Chodba“ aj samotný kód)
    const [s] = await db().select({ kod: sablonaMiestnosti.kod, id: sablonaMiestnosti.id }).from(sablonaMiestnosti).limit(1)
    await db()
      .update(polozka)
      .set({ udaje: sql`jsonb_set(${polozka.udaje}, '{miestnost}', to_jsonb(${`${s!.kod} Chodba`}::text))` })
      .where(sql`${polozka.id} = (select id from polozka limit 1)`)
    expect(await zmazSablonuMiestnosti(s!.id)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('môžete ju deaktivovať') })
  })
})

describe('História zmien: názov entity, číslo zákazky, celý rozpočet a mimo zákaziek', () => {
  it('záznamy majú názov položky cenníka a sekcie konfigurátora; zákazka má číslo; filtre', async () => {
    const p = ok(await zalozPolozkuCennika({ nazov: 'Položka do histórie', modulKod: 'podlaha' })).polozka
    ok(await upravPolozkuCennika(p.id, { mj: 'ks' }, p.verziaRiadku))
    const strana = ok(await historiaZmien({ entita: 'katalog_polozka', naStranu: 5 }))
    expect(strana.polozky.find((z) => z.entitaId === p.id && z.pole === 'mj')?.nazovEntity).toBe('Položka do histórie')
    ok(await zalozSablonuSekcie({ modulKod: 'podlaha', nazov: 'Krok do histórie' }))
    const sekcia = ok(await historiaZmien({ entita: 'sablona_sekcie', naStranu: 1 })).polozky[0]
    expect(sekcia?.nazovEntity).toBe('Krok do histórie · Podlaha')

    // mimo zákaziek = žiadny záznam so zákazkou; celý rozpočet = položky, sekcie, výmery, moduly a DPH zákaziek
    const mimo = ok(await historiaZmien({ mimoZakaziek: true, naStranu: 200 }))
    expect(mimo.spolu).toBeGreaterThan(0)
    expect(mimo.polozky.every((z) => z.zakazka === null)).toBe(true)
    // zmazaná zákazka: jej záznamy nie sú medzi zmenami Správy, ale pod „Zmazané zákazky“ (fáza C k21)
    const zmazana = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'Zákazka na zmazanie' }, pouzivatelia.admin.id))
    const jejZaznamy = (await db().select({ id: auditLog.id }).from(auditLog).where(eq(auditLog.zakazkaId, zmazana.zakazkaId))).map((r) => r.id)
    expect(jejZaznamy.length).toBeGreaterThan(0)
    await db().delete(zakazka).where(eq(zakazka.id, zmazana.zakazkaId))
    const idMimo = new Set(ok(await historiaZmien({ mimoZakaziek: true, naStranu: 500 })).polozky.map((z) => z.id))
    expect(jejZaznamy.some((id) => idMimo.has(id))).toBe(false)
    const zmazane = ok(await historiaZmien({ zmazaneZakazky: true, naStranu: 500 }))
    expect(zmazane.polozky.every((z) => z.zakazka === null)).toBe(true)
    const idZmazane = new Set(zmazane.polozky.map((z) => z.id))
    expect(jejZaznamy.every((id) => idZmazane.has(id))).toBe(true)
    // filter „Zmazané zákazky“ sa ponúkne, keď také záznamy sú
    expect(ok(await filtreHistorie()).zmazaneZakazky).toBe(true)
    const rozpocet = ok(await historiaZmien({ operacie: ['polozka.', 'sekcia.', 'vymera.', 'modul.', 'rozpocet.'], naStranu: 200 }))
    expect(rozpocet.polozky.every((z) => /^(polozka|sekcia|vymera|modul|rozpocet)\./.test(z.operacia ?? ''))).toBe(true)
    const zakazky = ok(await historiaZmien({ operacia: 'zakazka.', naStranu: 5 }))
    for (const z of zakazky.polozky) if (z.zakazka) expect(z.zakazka.cislo).toMatch(/^\d{4}-\d{3,}$/)
    expect(await historiaZmien({ operacie: [] })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'operacie' })
  })
})

describe('Detail zákazky: posledné zmeny povedia, čoho sa týkajú', () => {
  it('pridaná a odstránená položka majú v zmene jej názov', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Zmeny s predmetom' }, pouzivatelia.admin.id))
    const stav = (await nacitajVerziu(db(), z.verziaId))!
    const m = stav.rozpocet.moduly.find((x) => x.kod === 'podlaha')!
    const nova = { ...novaPolozka(crypto.randomUUID()), predmet: 'Lišta prechodová zlatá', mj: 'ks', mnozstvo: '2' }
    const davka: Davka = {
      id: crypto.randomUUID(),
      verziaRozpoctuId: z.verziaId,
      operacie: pridajPolozku('podlaha', m.sekcie[0]!.id, nova),
      ocakavaneVerzie: { [`sekcia:${m.sekcie[0]!.id}`]: stav.verzieRiadkov[`sekcia:${m.sekcie[0]!.id}`] ?? null, [`polozka:${nova.id}`]: null },
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    }
    expect((await ulozDavkuDb(db(), davka, pouzivatelia.admin.id)).ok).toBe(true)
    ako('rozpoctar')
    const d = await detailZakazky(z.zakazkaId)
    expect(d?.zmeny[0]).toMatchObject({ operacia: 'polozka.pridaj', predmet: 'Lišta prechodová zlatá', entit: 1 })
    expect(textZmenyZakazky(d!.zmeny[0]!).text).toBe('Pridané položky · „Lišta prechodová zlatá“')
    // položku zmažeme z DB (ako odstránenie) – predmet ostane z hodnoty v AuditLogu
    await db().delete(polozka).where(eq(polozka.id, nova.id))
    expect((await detailZakazky(z.zakazkaId))?.zmeny[0]?.predmet).toBe('Lišta prechodová zlatá')
  })
})
