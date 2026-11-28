/**
 * Naplnenie konfigurátora 10 Svietidlá nad testovacou databázou (vzorová zákazka, 01 – 05 naplnené;
 * docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7): 3 nové položky s cenou „príklad“ (LED pás IP20 / IP65 v m, zdroj), staré
 * „LED pás kúpeľňa / izba“ (ks, bez ceny) bez zmeny, 4 vlastné prirážky z pevných cien Excelu, revízia 1 s prepojením na
 * svetlá 04 a odporúčaním LED pásu zo 04, zlatá sada nad databázou (štart „Jedno svietidlo …“ nad miestnosťami vzoru aj
 * šablón, vzorová zákazka 983,61 € = jej pôvodné položky), druhé naplnenie bez zmeny.
 */
import { asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { sablonaMiestnosti } from '@/lib/db/schema'
import { vypocitajZakazku, type Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { konfigZRychlehoStartu, pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { KOD_MODULU_10, NOVE_POLOZKY_10, POLOZKY_10 } from '@/lib/data/jadro/definicie/svietidla'
import { vecTestu as vec } from '@/lib/testy/cennik-modulu'
import { aktivneDefinicie, cenyDb, odhadDb, polozkaDb, polozkyModulu, prazdnyKonfigDb, pripravVzorDb, prirazkaV, snimkaTabuliek, vzorovaZakazka } from '@/lib/testy/naplnenie-db'
import { POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { NAPLNENIE_SVIETIDLA } from '../jadro/naplnenie/svietidla'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'

const KOD = KOD_MODULU_10
const P = POLOZKY_10

beforeAll(async () => {
  await pripravVzorDb()
})
afterAll(zatvorDb)

describe('naplnenie 10', () => {
  it('prvé naplnenie: 3 nové položky s cenou „príklad“, 4 vlastné prirážky (pevné ceny Excelu), revízia 1; staré LED pásy bez zmeny', async () => {
    const pred = await polozkyModulu(KOD)
    const cenyPred = await Promise.all(pred.map((p) => cenyDb(p.id)))
    const staryPas = await polozkaDb(KOD, 'LED pás izba')
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_SVIETIDLA] })
    expect(v.moduly).toEqual({ [KOD]: { novePolozky: 3, cenyPrikladu: 3, cenyFirmy: 0, vlastnePrirazky: 4, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] } })
    expect(popisModulov(v.moduly)).toEqual(['definícia konfigurátora 10 Svietidlá: revízia 1 (nové položky cenníka: 3, ceny „príklad“: 3, vlastná prirážka položkám cenníka: 4, doplnené merné jednotky položkám cenníka: 0)'])
    expect(await Promise.all(pred.map((p) => cenyDb(p.id)))).toEqual(cenyPred)
    const prirazky = Object.fromEntries(await Promise.all(Object.values(P).map(async (n) => [n, (await polozkaDb(KOD, n)).vlastnaPrirazka] as const)))
    expect(prirazky).toEqual({
      [P.plafon]: null,
      [P.plafon30]: null,
      [P.bodove]: '0.2500000000',
      [P.zavesne]: '0.2497951752',
      [P.zavesneMale]: '0.4285714286',
      [P.kombix]: null,
      [P.tienidlo]: null,
      [P.difuzer]: null,
      [P.nastenne]: '0.2500000000',
      [P.pasIP20]: null,
      [P.pasIP65]: null,
      [P.zdroj]: null,
    })
    // staré LED pásy: MJ ks, bez ceny, bez zmeny (K4)
    expect(await polozkaDb(KOD, 'LED pás izba')).toEqual(staryPas)
    expect([staryPas.mj, await cenyDb(staryPas.id)]).toEqual(['ks', []])
    for (const n of NOVE_POLOZKY_10) {
      const p = await polozkaDb(KOD, n.nazov)
      expect(p).toMatchObject({ mj: n.mj, sekcia: 'Svietidlá', udaje: n.udaje, aktivna: true, vlastnaPrirazka: null })
      expect(await cenyDb(p.id)).toMatchObject([{ nakupMj: Number(n.cena.nakup).toFixed(4), predajMj: Number(n.cena.predaj).toFixed(4), zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY }])
    }
  })

  it('aktívna definícia: karty svietidiel s prepojením na svetlá 04, LED pásy s odporúčaním zo 04; prejde overením s ostatnými konfigurátormi', async () => {
    const { def } = await prazdnyKonfigDb(KOD)
    const sv = def.kroky[0]!.dlazdice[0]!
    expect([sv.id, sv.prepojenie?.modul, sv.kartyVolieb?.parameter]).toEqual(['svietidlo', 'elektroinstalacia', 'typ'])
    expect(def.kroky[1]!.odporucania.map((o) => o.zKonfiguratora?.modul)).toEqual(['elektroinstalacia'])
    expect(def.rychleStarty.map((s) => s.id)).toEqual(['elektro', 'jedno', 'jednoLed'])
    expect(katalogyDefinicie(def)).toHaveLength(12)
    expect(overDefiniciu(def, { zdroje: await aktivneDefinicie(['elektroinstalacia']) }).ok).toBe(true)
  })

  it('zlatá sada nad databázou: „Jedno svietidlo do každej miestnosti“ 242,61 € (vzor aj šablóny); vzorová zákazka v konfigurátore = 983,61 € (Excel)', async () => {
    const r = await vzorovaZakazka()
    const prirazka = prirazkaV(r, KOD)
    expect(prirazka).toBe('0.5')
    const { def, konfig } = await prazdnyKonfigDb(KOD)
    const jedno = def.rychleStarty.find((s) => s.id === 'jedno')!
    const b = odhadDb(def, pridajZoStartu(def, jedno, konfig, r.miestnosti, V, () => crypto.randomUUID()).konfig, r.miestnosti, prirazka)
    expect([b.generovanie.chyby, b.pocetRiadkov, b.predaj.zaokruhlene]).toEqual([[], 2, '242.61'])
    // nad šablónami firmy (nová zákazka zo šablón): tie isté miestnosti → ten istý štart
    const sablony: Miestnost[] = (await db().select().from(sablonaMiestnosti).where(eq(sablonaMiestnosti.aktivna, true)).orderBy(asc(sablonaMiestnosti.poradie)))
      .filter((s) => r.miestnosti.some((m) => m.nazov === s.nazov))
      .map((s, i) => ({ kod: `s${i + 1}`, nazov: s.nazov, poradie: i + 1, dlzka: s.dlzka, sirka: s.sirka, vyska: null, dvere: s.dvere, okna: s.okna, znacky: [...s.znacky] }))
    expect(sablony.map((s) => s.nazov)).toEqual(r.miestnosti.map((m) => m.nazov))
    const bs = odhadDb(def, pridajZoStartu(def, jedno, konfig, sablony, V, () => crypto.randomUUID()).konfig, sablony, prirazka)
    expect([bs.pocetRiadkov, bs.predaj.zaokruhlene]).toEqual([2, '242.61'])
    const kod = (nazov: string) => r.miestnosti.find((m) => m.nazov === nazov)!.kod
    const s = (id: string, typ: string, kusy: Record<string, number>) => vec(id, kusy, { typ })
    const vzor = {
      ...konfig,
      dlazdice: {
        svietidlo: {
          zapnuta: true,
          vyskyty: [
            s('zm', 'zavesneMale', { [kod('Kuchyňa')]: 2 }),
            s('na', 'nastenne', { [kod('Kúpeľňa')]: 1, [kod('WC')]: 1 }),
            s('za', 'zavesne', { [kod('Obývačka')]: 1 }),
            s('bo', 'bodove', { [kod('Chodba')]: 2 }),
            s('pl', 'plafon', { [kod('Obývačka')]: 2, [kod('Spálňa')]: 2, [kod('Detská izba')]: 2, [kod('Chodba')]: 3 }),
            s('ti', 'tienidla', { [kod('Spálňa')]: 1 }),
            s('p30', 'plafon30', { [kod('Detská izba')]: 1 }),
          ],
        },
      },
    }
    const o = odhadDb(def, vzor, r.miestnosti, prirazka)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.generovanie.riadky.filter((x) => x.rezim === 'own').length]).toEqual([9, '983.61', 4])
    const m = r.moduly.find((x) => x.kod === KOD)!
    expect([m.polozky.length, m.konfig, vypocitajZakazku(r).moduly[KOD]!.predaj.zaokruhlene]).toEqual([11, null, '983.61'])
  })

  it('štart „Podľa elektroinštalácie“ nad 04 z databázy (Kompletná nad miestnosťami vzoru – Chodba bez značky, WC bez `wc`) = 453,70 € (stav H)', async () => {
    const r = await vzorovaZakazka()
    const { def, konfig } = await prazdnyKonfigDb(KOD)
    const e = await prazdnyKonfigDb('elektroinstalacia')
    const k04 = konfigZRychlehoStartu(e.def, e.def.rychleStarty[0]!, e.konfig, r.miestnosti, V, () => crypto.randomUUID())
    const ine = { elektroinstalacia: { zapnuty: true, definicia: e.def, konfig: k04 } }
    const a = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'elektro')!, konfig, r.miestnosti, V, () => crypto.randomUUID(), undefined, ine)
    expect(a.preskocene).toEqual([])
    const o = odhadDb(def, a.konfig, r.miestnosti, prirazkaV(r, KOD))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.generovanie.riadky.map((x) => x.mnozstvo)]).toEqual([3, '453.70', ['7', '3', '4']])
  })

  it('druhé naplnenie nič nezmení', async () => {
    const pred = await snimkaTabuliek()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_SVIETIDLA] })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimkaTabuliek()).toEqual(pred)
  })
})
