/**
 * Správa – konfigurátor 05 Podlaha nad testovacou DB (docs/KONFIGURATOR-PODLAHA.md §6, §10.1 body 3 a 11):
 * „+ Podlaha z cenníka“ (nová položka cenníka → karta bez podložky, nová revízia, nová zákazka ju ponúkne a podložka
 * ju neráta), „Uložiť do Správy“ zo zákazky – číslo pravidla (m² v balení s desatinným deliteľom, dĺžka a rezerva
 * líšt) s copy-on-write a zhodou, vlastná podlaha (voľba + položka cenníka s cenou a značkou podložky), prepísaná cena
 * položky s vlastnou prirážkou –, voľby „Ceny a riadky v zákazke“ (rozpočet po sekciách, údaje výrobku do ponuky) ako
 * časť auditu, odmietnutia servera vetou a odkaz „Ponúknuť v konfigurátore“ z cenníka.
 */
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka } from '@/lib/db/schema'
import type { Miestnost } from '@/lib/kalkulacia'
import { odhadVolieb, pridajZoStartu } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ParameterCeny, Sucast, VolbaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { pridajKartu, pridajMiestnosti } from '@/lib/konfigurator/dynamicky/akcie'
import { operacieKonfiguratora, snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { zalozPolozkuCennika } from '@/lib/sprava/akcie'
import { kartaPolozky, nacitajDefiniciuSpravy, ulozDefiniciu, ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'
import { miestoDlazdice, nahradDlazdicu, nastavKarty, ulozKartu } from '@/lib/sprava/definicia/upravy'
import { cenyKatalogovDb, nacitajDefinicie, aktivneDefinicieDb } from '../jadro/definicie'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'podlaha'
let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const nacitaj = async () => ok(await nacitajDefiniciuSpravy(KOD)).data
const dl = (def: DefiniciaKonfiguratora, id: string): Dlazdica => miestoDlazdice(def, id)!.dlazdica
const sucast = (d: Dlazdica, id: string): Sucast => d.sucasti.find((s) => s.id === id)!
const vyrobok = (def: DefiniciaKonfiguratora) => dl(def, 'podlaha').parametre.find((p) => p.id === 'vyrobok') as ParameterCeny
const idPolozky = async (nazov: string) => (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.nazov, nazov), eq(katalogPolozka.modulKod, KOD))))[0]!.id
const nb = (t: string) => t.replace(/[  ]/g, ' ')

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

/** Zákazka zo vzoru s modulom 05 na aktívnej revízii; `konfig` = voľby (predvolene prázdne – revízia sa pripne). */
async function zakazka05(nazov: string, uprav: (k: KonfigModulu, def: DefiniciaKonfiguratora, miestnosti: readonly Miestnost[]) => KonfigModulu = (k) => k) {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, kto))).zakazkaId
  const s = await stavZakazky(zakazkaId)
  const d = await nacitaj()
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(d.definicia!))
  const prazdne: KonfigModulu = { definiciaId: d.definiciaId!, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const konfig = uprav(prazdne, d.definicia!, s.rozpocet.miestnosti)
  const ops = operacieKonfiguratora(s.rozpocet, { [d.definiciaId!]: d.definicia! }, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny })
  const v = await ulozDavkuDb(
    db(),
    { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
    kto,
  )
  if (!v.ok) throw new Error(`Voľby 05 sa neuložili: ${v.dovod} ${'sprava' in v ? v.sprava : ''}`)
  return { zakazkaId, verziaId: s.verzia.id, definiciaId: d.definiciaId!, miestnosti: s.rozpocet.miestnosti, vypocet: s.rozpocet.vypocetMiestnosti }
}

/** Nová zákazka nad aktívnou definíciou 05: voľby `uprav` (jadro) a riadky / suma podľa generátora. */
async function novaZakazka(miestnosti: readonly Miestnost[], vypocet: NacitanaVerzia['rozpocet']['vypocetMiestnosti'], uprav: (k: KonfigModulu, def: DefiniciaKonfiguratora) => KonfigModulu) {
  const id05 = (await aktivneDefinicieDb(db(), [KOD]))[KOD] as string
  const def05 = (await nacitajDefinicie(db(), [id05]))[id05]!
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def05))
  const prazdne: KonfigModulu = { definiciaId: id05, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
  const k = uprav(prazdne, def05)
  const o = odhadVolieb({ definicia: def05, konfig: { ...k, ceny: snimkaVolieb(def05, k, ceny) }, miestnosti, vypocet, zdroje: {}, prirazka: '0.2' })
  expect(o.generovanie.chyby).toEqual([])
  return { def: def05, riadky: o.generovanie.riadky, mnozstvo: (predmet: RegExp) => o.generovanie.riadky.find((r) => predmet.test(r.predmet))?.mnozstvo, vysledok: o.generovanie }
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('Dlaždice a voľby 05', () => {
  it('načítanie: karty s údajmi položky (výrobca, dekor, rozmer), predaj z cenníka, voľby cien a riadkov', async () => {
    const d = await nacitaj()
    expect(d.definicia).toMatchObject({ predajZCennika: true, prepisPodlaPolozky: true, rozpocetPoSekciach: true, udajeDoRiadku: true })
    const lam = await idPolozky('Podlaha laminátová HOME Classic, klik sys.')
    expect(d.polozky[lam]).toMatchObject({ predajMj: '21.708', udaje: { vyrobca: 'EGGER', popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10' } })
    expect(d.polozky[await idPolozky('Podlaha vinylová SPC, klik sys.')]).toMatchObject({ priklad: true, udaje: { popis: 'Dub prírodný', rozmer: '1220x180x5' } })
    // ostatné konfigurátory (01 – prepojenie) sú v `ine`
    expect(d.ine.map((x) => x.kod)).toContain('stavba-praca')
  })

  it('„+ Podlaha z cenníka“: nová položka „Vinyl LVT“ (cena) → karta bez podložky, nová revízia; nová zákazka ju ponúkne a podložka ju neráta', async () => {
    const stara = await zakazka05('K16 B2 karta')
    const polozka = ok(await zalozPolozkuCennika({ nazov: 'Vinyl LVT', mj: 'm2', modulKod: KOD, sekcia: 'Materiál', cena: { nakupMj: '20' } })).polozka
    const d = await nacitaj()
    const v = ulozKartu(d.definicia!, 'podlaha', { katalog: polozka.id, nazov: 'Vinyl LVT', kratko: null, znacky: [] })
    if ('chyba' in v) throw new Error(v.chyba)
    const u = ok(await ulozDefiniciu(KOD, v.definicia, d.verziaRiadku!))
    expect(u).toMatchObject({ revizia: d.revizia! + 1, novaRevizia: true, zmeny: 1 })
    const po = await nacitaj()
    expect(vyrobok(po.definicia!).volby.map((x) => x.nazov)).toEqual(['Laminát HOME Classic', 'Vinyl SPC, klik', 'Drevená trojvrstvová', 'Vinyl LVT'])
    expect(po.polozky[polozka.id]).toMatchObject({ nazov: 'Vinyl LVT', predajMj: '24' })
    // stará zákazka ostáva na svojej revízii
    expect((await stavZakazky(stara.zakazkaId)).rozpocet.moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(stara.definiciaId)
    // nová zákazka: laminát do izieb + Vinyl LVT v Kuchyni a Chodbe + podložka → podložka ráta iba laminát (48,55 m² → 4 bal;
    // s LVT by to bolo 65,90 m² → 5 bal)
    const n = await novaZakazka(stara.miestnosti, stara.vypocet, (k, def) => {
      let x = pridajZoStartu(def, def.rychleStarty[0]!, k, stara.miestnosti, stara.vypocet, () => crypto.randomUUID()).konfig
      const karta = pridajKartu({ definicia: def, miestnosti: stara.miestnosti, vypocet: stara.vypocet, noveId: () => crypto.randomUUID() }, x, 'podlaha', v.volba)
      x = pridajMiestnosti(def, karta.konfig, 'podlaha', karta.vyskyt as string, stara.miestnosti.filter((m) => m.nazov === 'Kuchyňa' || m.nazov === 'Chodba').map((m) => m.kod)).konfig
      return x
    })
    expect(n.mnozstvo(/^Vinyl LVT – /)).toBe('17.35')
    expect(n.mnozstvo(/^Podložka/)).toBe('4')
    const podlozka = Object.values(n.vysledok.vyskyty).find((x) => x.dlazdica === 'podlozka')!
    expect(podlozka.sucasti[0]?.zDlazdic?.vyskyty?.map((x) => [x.pocet, x.rata])).toEqual([
      ['48.55', true],
      ['17.35', false],
    ])
    // Cenník → „Ponúknuť v konfigurátore“: položka už je karta; laminát tiež; položka 04 kariet nemá
    expect(ok(await kartaPolozky(polozka.id)).karta).toEqual({ kod: KOD, parameter: 'Podlaha', karta: 'Vinyl LVT' })
    const nova = ok(await zalozPolozkuCennika({ nazov: 'Korok natur', mj: 'm2', modulKod: KOD, sekcia: 'Materiál' })).polozka
    expect(ok(await kartaPolozky(nova.id)).karta).toEqual({ kod: KOD, parameter: 'Podlaha', karta: null })
    const iny = (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.modulKod, 'elektroinstalacia')).limit(1))[0]!.id
    expect(ok(await kartaPolozky(iny)).karta).toBeNull()
    ako('rozpoctar')
    expect(await kartaPolozky(nova.id)).toMatchObject({ ok: false, dovod: 'pristup' })
  })

  it('voľby „Ceny a riadky v zákazke“ (údaje výrobku do ponuky, rozpočet po sekciách) sa uložia aj samy osebe – časť auditu', async () => {
    const d = await nacitaj()
    const bez = { ...d.definicia! }
    delete bez.udajeDoRiadku
    expect(ok(await ulozDefiniciu(KOD, bez, d.verziaRiadku!))).toMatchObject({ zmeny: 1 })
    const po = await nacitaj()
    expect(po.definicia!.udajeDoRiadku).toBeUndefined()
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'konfigurator_definicia'), eq(auditLog.pole, 'volby')))
    const posledny = audit.sort((a, b) => b.kedy.getTime() - a.kedy.getTime())[0]!
    expect([posledny.staraHodnota, posledny.novaHodnota]).toEqual([
      { prepisPodlaPolozky: true, zlucitRiadky: false, predajZCennika: true, rozpocetPoSekciach: true, udajeDoRiadku: true },
      { prepisPodlaPolozky: true, zlucitRiadky: false, predajZCennika: true, rozpocetPoSekciach: true },
    ])
    expect(ok(await ulozDefiniciu(KOD, { ...po.definicia!, udajeDoRiadku: true }, po.verziaRiadku!))).toMatchObject({ zmeny: 1 })
    expect((await nacitaj()).definicia!.udajeDoRiadku).toBe(true)
  })

  it('neplatná definícia = veta: karty bez „viac výskytov“, podložka bez m² v balení', async () => {
    const d = await nacitaj()
    const podlaha = dl(d.definicia!, 'podlaha')
    expect(await ulozDefiniciu(KOD, nahradDlazdicu(d.definicia!, { ...podlaha, opakovanie: null }), d.verziaRiadku!)).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Podlaha › Podlaha › ako sa ukážu výskyty: Karty výrobkov potrebujú „Dá sa pridať viackrát“ (Základ › Viac výskytov) – každá karta je ďalšia podlaha.',
    })
    const p = dl(d.definicia!, 'podlozka')
    const bezDelitela: Dlazdica = { ...p, sucasti: p.sucasti.map((s) => (s.mnozstvo.druh === 'kusyDlazdic' ? { ...s, mnozstvo: { druh: 'kusyDlazdic', znacka: s.mnozstvo.znacka, tvary: s.mnozstvo.tvary } } : s)) }
    expect(await ulozDefiniciu(KOD, nahradDlazdicu(d.definicia!, bezDelitela), d.verziaRiadku!)).toMatchObject({
      ok: false,
      sprava: 'Podložka a lišty › Podložka pod podlahu › súčasť Podložka: Dlaždica „Podlaha“ sa ráta z plochy miestností – doplňte „Jedno vystačí na“ (napríklad 15 m² v balení), inak z nej počet nevznikne.',
    })
    // karty z iného než cenového parametra
    expect(await ulozDefiniciu(KOD, nahradDlazdicu(d.definicia!, nastavKarty(podlaha, { parameter: 'rezerva', nadpis: 'Pridané podlahy' })), d.verziaRiadku!)).toMatchObject({ ok: false })
  })
})

describe('Uložiť do Správy zo zákazky (05)', () => {
  it('m² v balení 15 → 12 → nová revízia; zhoda aj pri „12.0“; nová zákazka ráta 5 balení na 48,55 m²', async () => {
    const z = await zakazka05('K16 B2 balenie')
    const pred = await nacitaj()
    const spolocne = { modul: KOD, verziaId: z.verziaId } as const
    const v = ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: '12' }))
    expect(v).toMatchObject({ revizia: pred.revizia! + 1, sprava: 'Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.' })
    const def = (await nacitaj()).definicia!
    expect(sucast(dl(def, 'podlozka'), 'podlozka').mnozstvo).toEqual({ ...sucast(dl(pred.definicia!, 'podlozka'), 'podlozka').mnozstvo, delitel: '12' })
    expect((await stavZakazky(z.zakazkaId)).rozpocet.moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(z.definiciaId)
    expect(ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: '12.0' })).sprava).toBe('Správa už má tieto hodnoty – nič sa nezmenilo.')
    const n = await novaZakazka(z.miestnosti, z.vypocet, (k, d) => pridajZoStartu(d, d.rychleStarty[0]!, k, z.miestnosti, z.vypocet, () => crypto.randomUUID()).konfig)
    expect(n.mnozstvo(/^Podlaha laminátová/)).toBe('48.55')
    expect(n.mnozstvo(/^Podložka/)).toBe('5')
    // desatinný deliteľ smie (12,5 m² v balení) – nepoužitá revízia sa zmení na mieste
    expect(ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: '12.5' })).revizia).toBe(v.revizia)
    expect(sucast(dl((await nacitaj()).definicia!, 'podlozka'), 'podlozka').mnozstvo).toMatchObject({ delitel: '12.5' })
  })

  it('lišta 2,4 → 2,5 m a rezerva 5 → 8 %; zhoda; rezerva k pravidlu bez rezervy a Rozpočtár = odmietnutie', async () => {
    const z = await zakazka05('K16 B2 lišty')
    const spolocne = { modul: KOD, verziaId: z.verziaId } as const
    ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: '2.5' }))
    ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: null, rezerva: '8' }))
    expect(sucast(dl((await nacitaj()).definicia!, 'sokel'), 'lista').mnozstvo).toEqual({ druh: 'hlavne', rezerva: '8', delitel: '2.5', textDelitela: 'lišta má' })
    expect(ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: '2.50', rezerva: '8.0' })).sprava).toBe('Správa už má tieto hodnoty – nič sa nezmenilo.')
    expect(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: null, rezerva: '5' })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Riadok „Podložka“ sa v Správe ráta inak – číslo upravte v Správe › Konfigurátory.',
    })
    ako('rozpoctar')
    expect(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: '3', rezerva: null })).toMatchObject({ ok: false, dovod: 'pristup' })
    ako('admin')
    // nová zákazka: izby 43,60 m + 8 % = 47,09 m → ⌈47,09 / 2,5⌉ = 19 ks
    const n = await novaZakazka(z.miestnosti, z.vypocet, (k, d) => pridajZoStartu(d, d.rychleStarty[0]!, k, z.miestnosti, z.vypocet, () => crypto.randomUUID()).konfig)
    expect(n.mnozstvo(/^Soklová lišta/)).toBe('19')
  })

  it('vlastná podlaha „Korok“ 35 € → nová karta + položka cenníka s cenou, ráta sa do podložky; druhýkrát = konflikt', async () => {
    const X = 'x-0b7a1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d'
    const korok: VolbaCeny = { id: X, nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['podlozka'], katalog: null, rozmer: null }
    const z = await zakazka05('K16 B2 korok', (k, _d, miestnosti) => ({
      ...k,
      vlastneVolby: { 'podlaha.vyrobok': [korok] },
      prepisyCien: { [`podlaha.vyrobok.${X}`]: { predajMj: '35', nakupMj: null } },
      dlazdice: { podlaha: { zapnuta: true, vyskyty: [{ id: crypto.randomUUID(), parametre: { vyrobok: X }, miestnosti: [miestnosti.find((m) => m.nazov === 'Detská izba')!.kod], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } },
    }))
    const pred = await nacitaj()
    const vstup = { modul: KOD, verziaId: z.verziaId, druh: 'volba', dlazdica: 'podlaha', parameter: 'vyrobok', volba: X, nazov: 'Korok', rozmer: null, percento: null, vyska: null, predajMj: '35', nakupMj: null } as const
    const v = ok(await ulozVolbuDoSpravy(vstup))
    expect(v).toMatchObject({ revizia: pred.revizia! + 1, novaPolozka: true, sprava: 'Uložené do Správy – ponúkne sa v ďalších zákazkách.' })
    const po = await nacitaj()
    const karta = vyrobok(po.definicia!).volby.find((x) => x.nazov === 'Korok')!
    expect(karta).toMatchObject({ znacky: ['podlozka'], katalog: v.katalogPolozkaId })
    expect(po.polozky[v.katalogPolozkaId!]).toMatchObject({ nazov: 'Korok', mj: 'm²', sekcia: 'Materiál', predajMj: '35.00004' })
    expect(await ulozVolbuDoSpravy(vstup)).toMatchObject({ ok: false, dovod: 'konflikt', sprava: 'Voľba „Korok“ už v Správe je – ponúkne sa v ďalších zákazkách.' })
  })

  it('prepísaná cena laminátu (položka s vlastnou prirážkou): nákup ostane, zmení sa prirážka položky', async () => {
    const z = await zakazka05('K16 B2 cena')
    const lam = await idPolozky('Podlaha laminátová HOME Classic, klik sys.')
    const v = ok(await ulozVolbuDoSpravy({ modul: KOD, verziaId: z.verziaId, druh: 'cena', kluc: `k-${lam}`, predajMj: '22.5', nakupMj: null }))
    expect(nb(v.sprava)).toMatch(/^Uložené do Správy – nákup ostáva 16,715 €, vlastná prirážka položky je teraz 34,61 %; ďalšie zákazky dostanú predaj 22,50 €\.$/)
    expect((await db().select({ v: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(eq(katalogPolozka.id, lam)))[0]!.v).toMatch(/^0\.346096/)
  })
})
