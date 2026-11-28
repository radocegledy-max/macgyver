/**
 * Naplnenie konfigurátora 14 Elektrospotrebiče nad testovacou databázou (vzorová zákazka, 01 – 05 naplnené;
 * docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7): 3 nové položky s cenou „príklad“, 4 vlastné prirážky = Excel (umývačka 45
 * 0,24, odsávač 0,18, indukčný panel 0,2, vynáška 0,1), revízia 1 s odporúčaniami zo 03 a 04, existujúce ceny bez zmeny,
 * zlatá sada nad databázou (štart A 2 176,92 €, vzorová zákazka 2 798,58 € = jej pôvodné položky), druhé naplnenie bez
 * zmeny.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { KOD_MODULU_14, NOVE_POLOZKY_14, POLOZKY_14 } from '@/lib/data/jadro/definicie/elektrospotrebice'
import { vecTestu as vec, vyskytTestu } from '@/lib/testy/cennik-modulu'
import { aktivneDefinicie, cenyDb, odhadDb, polozkaDb, polozkyModulu, prazdnyKonfigDb, pripravVzorDb, prirazkaV, snimkaTabuliek, vzorovaZakazka } from '@/lib/testy/naplnenie-db'
import { POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { NAPLNENIE_ELEKTROSPOTREBICE } from '../jadro/naplnenie/elektrospotrebice'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'

const KOD = KOD_MODULU_14
const P = POLOZKY_14

beforeAll(async () => {
  await pripravVzorDb()
})
afterAll(zatvorDb)

describe('naplnenie 14', () => {
  it('prvé naplnenie: 3 nové položky s cenou „príklad“, 4 vlastné prirážky (Excel), revízia 1; existujúce ceny bez zmeny', async () => {
    const pred = await polozkyModulu(KOD)
    const cenyPred = await Promise.all(pred.map((p) => cenyDb(p.id)))
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_ELEKTROSPOTREBICE] })
    expect(v.moduly).toEqual({ [KOD]: { novePolozky: 3, cenyPrikladu: 3, cenyFirmy: 0, vlastnePrirazky: 4, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] } })
    expect(popisModulov(v.moduly)).toEqual([
      'definícia konfigurátora 14 Elektrospotrebiče: revízia 1 (nové položky cenníka: 3, ceny „príklad“: 3, vlastná prirážka položkám cenníka: 4, doplnené merné jednotky položkám cenníka: 0)',
    ])
    expect(await Promise.all(pred.map((p) => cenyDb(p.id)))).toEqual(cenyPred)
    const prirazky = Object.fromEntries(await Promise.all(Object.values(P).map(async (n) => [n, (await polozkaDb(KOD, n)).vlastnaPrirazka] as const)))
    expect(prirazky).toEqual({
      [P.umyvacka45]: '0.2400000000',
      [P.pracka]: null,
      [P.odsavac]: '0.1800000000',
      [P.rura]: null,
      [P.doska]: '0.2000000000',
      [P.chladnicka]: null,
      [P.vynaska]: '0.1000000000',
      [P.umyvacka60]: null,
      [P.mikrovlnka]: null,
      [P.susicka]: null,
    })
    // existujúce položky sa okrem vlastnej prirážky nezmenili (názov, MJ, sekcia, údaje)
    const po = await polozkyModulu(KOD)
    const bezPrirazky = (p: (typeof pred)[number]) => ({ id: p.id, nazov: p.nazov, mj: p.mj, sekcia: p.sekcia, udaje: p.udaje, poradie: p.poradie, aktivna: p.aktivna })
    expect(po.filter((p) => pred.some((x) => x.id === p.id)).map(bezPrirazky)).toEqual(pred.map(bezPrirazky))
    for (const n of NOVE_POLOZKY_14) {
      const p = await polozkaDb(KOD, n.nazov)
      expect(p).toMatchObject({ mj: 'ks', sekcia: 'Elektrospotrebiče', udaje: {}, aktivna: true })
      expect(await cenyDb(p.id)).toMatchObject([{ nakupMj: Number(n.cena.nakup).toFixed(4), predajMj: Number(n.cena.predaj).toFixed(4), zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY }])
    }
  })

  it('aktívna definícia: 9 dlaždíc v troch krokoch, odporúčania zo 03 a 04, prejde overením s ostatnými konfigurátormi', async () => {
    const { def } = await prazdnyKonfigDb(KOD)
    expect(def.kroky.map((k) => k.dlazdice.length)).toEqual([6, 2, 1])
    expect(def.kroky.flatMap((k) => k.odporucania).map((o) => o.zKonfiguratora?.modul ?? null)).toEqual(['zdravotechnika', 'elektroinstalacia', 'zdravotechnika', null])
    expect(katalogyDefinicie(def)).toHaveLength(10)
    expect(overDefiniciu(def, { zdroje: await aktivneDefinicie(['zdravotechnika', 'elektroinstalacia']) }).ok).toBe(true)
  })

  it('zlatá sada nad databázou: štart A 2 176,92 €; vzorová zákazka zadaná v konfigurátore = jej pôvodné položky 2 798,58 € (Excel)', async () => {
    const r = await vzorovaZakazka()
    const prirazka = prirazkaV(r, KOD)
    expect(prirazka).toBe('0.25')
    const { def, konfig } = await prazdnyKonfigDb(KOD)
    const a = pridajZoStartu(def, def.rychleStarty[0]!, konfig, r.miestnosti, V, () => crypto.randomUUID())
    const oa = odhadDb(def, a.konfig, r.miestnosti, prirazka)
    expect([oa.generovanie.chyby, oa.pocetRiadkov, oa.predaj.zaokruhlene]).toEqual([[], 6, '2176.92'])
    const kod = (nazov: string) => r.miestnosti.find((m) => m.nazov === nazov)!.kod
    const k = { [kod('Kuchyňa')]: 1 }
    const vzor = {
      ...konfig,
      dlazdice: Object.fromEntries(
        Object.entries({
          umyvacka: [vec('u', k, { model: 'v45' })],
          rura: [vec('r', k)],
          doska: [vec('d', k)],
          odsavac: [vec('o', k)],
          chladnicka: [vec('c', k)],
          pracka: [vec('p', { [kod('Kúpeľňa')]: 1 })],
          vynaska: [vyskytTestu('v')],
        }).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }]),
      ),
    }
    const o = odhadDb(def, vzor, r.miestnosti, prirazka)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.predaj.presne, o.generovanie.riadky.filter((x) => x.rezim === 'own').length]).toEqual([7, '2798.58', '2798.5762', 4])
    const m = r.moduly.find((x) => x.kod === KOD)!
    expect([m.polozky.length, m.konfig, vypocitajZakazku(r).moduly[KOD]!.predaj.zaokruhlene]).toEqual([7, null, '2798.58'])
  })

  it('druhé naplnenie nič nezmení', async () => {
    const pred = await snimkaTabuliek()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_ELEKTROSPOTREBICE] })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimkaTabuliek()).toEqual(pred)
  })
})
