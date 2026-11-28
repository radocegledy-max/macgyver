/**
 * Naplnenie konfigurátora 12 Drez, batéria a vybavenie kuchyne nad testovacou databázou (vzorová zákazka, 01 – 05
 * naplnené; docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7): 3 nové položky s cenou „príklad“, žiadna vlastná prirážka,
 * revízia 1 a ukazovateľ, odporúčanie zo 13 vynechané (13 linku nemá), existujúce položky a ceny bez zmeny, zlatá sada
 * nad definíciou a cenami z databázy (štart A 553,55 €, vzorová zákazka 653,35 € = jej pôvodné položky), druhé
 * naplnenie bez zmeny.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { KOD_MODULU_12, NOVE_POLOZKY_12, POLOZKY_12 } from '@/lib/data/jadro/definicie/drez'
import { vecTestu as vec } from '@/lib/testy/cennik-modulu'
import { aktivneDefinicie, cenyDb, odhadDb, polozkaDb, polozkyModulu, prazdnyKonfigDb, pripravVzorDb, prirazkaV, snimkaTabuliek, vzorovaZakazka } from '@/lib/testy/naplnenie-db'
import { POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { NAPLNENIE_DREZ } from '../jadro/naplnenie/drez'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'

const KOD = KOD_MODULU_12
const Z13 = 'odporúčanie „Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa rátajú tu.“'

beforeAll(async () => {
  await pripravVzorDb()
})
afterAll(zatvorDb)

describe('naplnenie 12', () => {
  it('prvé naplnenie: 3 nové položky s cenou „príklad“, 0 vlastných prirážok, revízia 1; existujúce položky a ceny bez zmeny', async () => {
    const pred = await polozkyModulu(KOD)
    const cenyPred = await Promise.all(pred.map((p) => cenyDb(p.id)))
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_DREZ] })
    expect(v.moduly).toEqual({ [KOD]: { novePolozky: 3, cenyPrikladu: 3, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [Z13] } })
    expect(popisModulov(v.moduly)).toEqual([
      'definícia konfigurátora 12 Drez, batéria a vybavenie kuchyne: revízia 1 (nové položky cenníka: 3, ceny „príklad“: 3, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0)',
      `POZOR: konfigurátor 12 Drez, batéria a vybavenie kuchyne: vynechané (v konfigurátore, na ktorý odkazuje, nesedí) – ${Z13}`,
    ])
    // existujúce: nič sa nezmenilo (názov, MJ, údaje, prirážka, ceny)
    const po = await polozkyModulu(KOD)
    expect(po.filter((p) => pred.some((x) => x.id === p.id))).toEqual(pred)
    expect(await Promise.all(pred.map((p) => cenyDb(p.id)))).toEqual(cenyPred)
    expect(pred.map((p) => p.vlastnaPrirazka)).toEqual([null, null, null])
    // nové: sekcia, MJ, údaje, cena „príklad“ (nákup aj predaj, zdroj ručne)
    for (const n of NOVE_POLOZKY_12) {
      const p = await polozkaDb(KOD, n.nazov)
      expect(p).toMatchObject({ mj: 'ks', sekcia: 'Drez, batéria a vybavenie kuchyne', udaje: n.udaje, aktivna: true, vlastnaPrirazka: null })
      expect(await cenyDb(p.id)).toMatchObject([{ nakupMj: `${n.cena.nakup}.0000`, predajMj: `${Number(n.cena.predaj).toFixed(4)}`, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY }])
    }
  })

  it('aktívna definícia: 3 veci, odporúčania zo 03 a vnútorné (zo 13 vynechané), prejde overením s ostatnými konfigurátormi', async () => {
    const { def } = await prazdnyKonfigDb(KOD)
    expect(def.kroky[0]!.dlazdice.map((x) => x.id)).toEqual(['drez', 'bateria', 'kos'])
    expect(def.kroky[0]!.odporucania.map((o) => o.zKonfiguratora?.modul ?? null)).toEqual(['zdravotechnika', null])
    const ids = (await polozkyModulu(KOD)).map((p) => p.id)
    expect(katalogyDefinicie(def).every((id) => ids.includes(id))).toBe(true)
    expect(katalogyDefinicie(def)).toHaveLength(6)
    const ine = await aktivneDefinicie(['zdravotechnika', 'elektroinstalacia'])
    expect(overDefiniciu(def, { zdroje: ine }).ok).toBe(true)
  })

  it('zlatá sada nad databázou: štart A 553,55 €; vzorová zákazka zadaná v konfigurátore = jej pôvodné položky 653,35 € (Excel)', async () => {
    const r = await vzorovaZakazka()
    const prirazka = prirazkaV(r, KOD)
    expect(prirazka).toBe('0.2')
    const { def, konfig } = await prazdnyKonfigDb(KOD)
    const a = pridajZoStartu(def, def.rychleStarty[0]!, konfig, r.miestnosti, V, () => crypto.randomUUID())
    const oa = odhadDb(def, a.konfig, r.miestnosti, prirazka)
    expect([oa.generovanie.chyby, oa.pocetRiadkov, oa.predaj.zaokruhlene]).toEqual([[], 3, '553.55'])
    const kuchyna = r.miestnosti.find((m) => m.nazov === 'Kuchyňa')!.kod
    const c = { ...konfig, dlazdice: { drez: { zapnuta: true, vyskyty: [vec('d', { [kuchyna]: 1 }, { typ: 'granit' })] }, bateria: { zapnuta: true, vyskyty: [vec('b', { [kuchyna]: 1 }, { typ: 'okno' })] }, kos: { zapnuta: true, vyskyty: [vec('k', { [kuchyna]: 1 })] } } }
    const oc = odhadDb(def, c, r.miestnosti, prirazka)
    expect([oc.pocetRiadkov, oc.predaj.zaokruhlene, oc.predaj.presne]).toEqual([3, '653.35', '653.3472'])
    // vzorová zákazka po naplnení: 3 pôvodné položky, 653,35 € bez zmeny
    const m = r.moduly.find((x) => x.kod === KOD)!
    expect([m.polozky.length, m.konfig, vypocitajZakazku(r).moduly[KOD]!.predaj.zaokruhlene]).toEqual([3, null, '653.35'])
    expect(oc.generovanie.riadky.map((x) => x.katalogPolozkaId)).toEqual([(await polozkaDb(KOD, POLOZKY_12.granit)).id, (await polozkaDb(KOD, POLOZKY_12.okno)).id, (await polozkaDb(KOD, POLOZKY_12.kos)).id])
  })

  it('druhé naplnenie nič nezmení', async () => {
    const pred = await snimkaTabuliek()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_DREZ] })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimkaTabuliek()).toEqual(pred)
  })
})
