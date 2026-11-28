/**
 * Naplnenie konfigurátora 18 Režijné náklady nad testovacou databázou (vzorová zákazka, 01 – 05 naplnené;
 * docs/KONFIGURATOR-REZIA.md §4, §6.1 bod 7): 0 nových položiek, 0 cien „príklad“, 0 vlastných prirážok, 21 odkazov na
 * cenník, revízia 1 a ukazovateľ, existujúce položky a ceny bez zmeny; **kontrola Excelu nad skutočnou databázou** –
 * väzby „Podľa zákazky“ nad vzorovou zákazkou (Pôvodné položky 17 modulov) platia všetky: 21 · 52 hod · 1 820,00 € =
 * jej pôvodné položky; štart „Celá rekonštrukcia ako vo vzore“ to isté; profesia v riadkoch; druhé naplnenie bez zmeny.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { modulyVazieb, obsahZakazky, platiVazba } from '@/lib/kalkulacia/konfigurator/zakazka'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { CINNOSTI_18, KOD_MODULU_18 } from '@/lib/data/jadro/definicie/rezia'
import { vyskytTestu } from '@/lib/testy/cennik-modulu'
import { cenyDb, odhadDb, polozkyModulu, prazdnyKonfigDb, pripravVzorDb, prirazkaV, snimkaTabuliek, vzorovaZakazka } from '@/lib/testy/naplnenie-db'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { NAPLNENIE_REZIA } from '../jadro/naplnenie/rezia'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'

const KOD = KOD_MODULU_18

beforeAll(async () => {
  await pripravVzorDb()
})
afterAll(zatvorDb)

describe('naplnenie 18', () => {
  it('prvé naplnenie: iba definícia (0 / 0 / 0), 21 položiek cenníka bez zmeny, revízia 1', async () => {
    const pred = await polozkyModulu(KOD)
    const cenyPred = await Promise.all(pred.map((p) => cenyDb(p.id)))
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_REZIA] })
    expect(v.moduly).toEqual({ [KOD]: { novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] } })
    expect(popisModulov(v.moduly)).toEqual(['definícia konfigurátora 18 Režijné náklady: revízia 1 (nové položky cenníka: 0, ceny „príklad“: 0, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0)'])
    expect(await polozkyModulu(KOD)).toEqual(pred)
    expect(await Promise.all(pred.map((p) => cenyDb(p.id)))).toEqual(cenyPred)
    expect(pred).toHaveLength(21)
  })

  it('aktívna definícia: 21 činností s položkami firmy, väzby na známe konfigurátory, prejde overením', async () => {
    const { def } = await prazdnyKonfigDb(KOD)
    const ids = (await polozkyModulu(KOD)).map((p) => p.id).sort()
    expect(katalogyDefinicie(def)).toEqual(ids)
    expect(def.kroky.flatMap((k) => k.dlazdice).map((x) => x.id)).toEqual(CINNOSTI_18.flatMap((k) => k.cinnosti.map((c) => c.id)))
    expect(overDefiniciu(def).ok).toBe(true)
  })

  it('kontrola Excelu nad databázou: „Podľa zákazky“ nad vzorovou zákazkou = všetkých 21 · 52 hod · 1 820,00 € = jej pôvodné položky; štart „Celá rekonštrukcia“ to isté', async () => {
    const r = await vzorovaZakazka()
    const prirazka = prirazkaV(r, KOD)
    expect(d(prirazka).eq(1)).toBe(true)
    const { def, konfig } = await prazdnyKonfigDb(KOD)
    const obsah = obsahZakazky(r, modulyVazieb(def))
    const dlazdice = def.kroky.flatMap((k) => k.dlazdice)
    const neplatia = dlazdice.filter((x) => !platiVazba(x.kZakazke!, obsah).plati).map((x) => x.id)
    expect(neplatia).toEqual([])
    const k = { ...konfig, dlazdice: Object.fromEntries(dlazdice.map((x) => [x.id, { zapnuta: true, vyskyty: [vyskytTestu(`v-${x.id}`)] }])) }
    const o = odhadDb(def, k, r.miestnosti, prirazka)
    const hodiny = o.generovanie.riadky.reduce((s, x) => s.plus(d(x.mnozstvo)), d('0')).toString()
    expect([o.generovanie.chyby, o.pocetRiadkov, hodiny, o.predaj.zaokruhlene]).toEqual([[], 21, '52', '1820.00'])
    // profesia z cenníka v riadkoch (udajeDoRiadku) – ako pôvodné položky vzoru
    expect(o.generovanie.riadky.filter((x) => x.udaje?.profesia).length).toBe(18)
    const m = r.moduly.find((x) => x.kod === KOD)!
    expect([m.polozky.length, m.konfig, vypocitajZakazku(r).moduly[KOD]!.predaj.zaokruhlene]).toEqual([21, null, '1820.00'])
    // tie isté hodiny po položkách ako pôvodné položky (Excel D7 – D27)
    expect(o.generovanie.riadky.map((x) => [x.predmet, x.mnozstvo]).sort()).toEqual(m.polozky.map((p) => [p.predmet.trim(), String(Number(p.mnozstvo))]).sort())
    // štart „Podľa zákazky“ (jadro) nad obsahom vzoru pridá tých istých 21 činností
    const pz = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'zakazka')!, konfig, r.miestnosti, V, () => crypto.randomUUID(), undefined, undefined, obsah)
    expect([Object.keys(pz.konfig.dlazdice).length, odhadDb(def, pz.konfig, r.miestnosti, prirazka).predaj.zaokruhlene]).toEqual([21, '1820.00'])
    const vzor = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'vzor')!, konfig, r.miestnosti, V, () => crypto.randomUUID())
    expect(odhadDb(def, vzor.konfig, r.miestnosti, prirazka).predaj.zaokruhlene).toBe('1820.00')
  })

  it('druhé naplnenie nič nezmení', async () => {
    const pred = await snimkaTabuliek()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_REZIA] })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimkaTabuliek()).toEqual(pred)
  })
})
