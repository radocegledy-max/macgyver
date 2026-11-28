/**
 * Generátor nad definíciou 08 Kovovýroba (docs/KONFIGURATOR-VYROBKY.md §5): zlatá sada na cent nad `MIESTNOSTI_VZORU_01`
 * + Chodba so značkou `chodba` (kontrolné sumy `K17/n5/sumy.mjs`) – rýchle štarty (háčiky po 3 do chodby a kúpeľne,
 * zrkadlo s rámom), typické zostavenie so zábradlím za bm, kontrola Excelu (háčiky 11, zrkadlo, rám = 574,65 €), háčiky
 * s vlastnou prirážkou 0,15 (riadok `own`), typ materiálu firmy a povrch zo zákazky v údajoch riadku, zákazka bez chodby.
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaVyrobkov, konfigVyrobkov, miestnostiVyrobkov, prazdnyKonfigVyrobkov, PRIRAZKY_VYROBKOV, vecV, vstupVyrobkov } from '@/lib/testy/vyrobky'
import type { Miestnost } from '../typy'
import { generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu } from './typy'
import { pridajZoStartu } from './volby'

const KOD = 'kovovyroba'
const def = definiciaVyrobkov(KOD)
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVyrobkov()) => odhadVolieb({ ...vstupVyrobkov(KOD, k, m, def), prirazka: PRIRAZKY_VYROBKOV[KOD], sadzbaDph: '0.23' })
const start = (id: string, m: Miestnost[] = miestnostiVyrobkov()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfigVyrobkov(KOD), m, V, idVyskytov('s'))
const riadky = (k: KonfigModulu, m?: Miestnost[]) => odhad(k, m).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim])

describe('zlatá sada 08 (§5.c)', () => {
  it('A „Háčiky do chodby a kúpeľne“: po 3 kusy = 6 ks × 7,59 (vlastná prirážka 0,15) = 45,54 € / 1', () => {
    const p = start('haciky')
    expect(p.preskocene).toEqual([])
    expect(riadky(p.konfig)).toEqual([['HÁČIKY – Kúpeľňa 3×, Chodba 3×', '6', 'ks', 'own']])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([1, '45.54', '39.60'])
    expect(o.generovanie.riadky[0]?.vlastnaPrirazka).toBe('0.15')
  })

  it('B „Zrkadlo s kovovým rámom do kúpeľne“: 102,52 + 388,641 = 491,16 € / 2 (presne 491,161)', () => {
    const p = start('zrkadlo')
    expect(riadky(p.konfig)).toEqual([
      ['Zrkadlo – Kúpeľňa', '1', 'ks', 'inherit'],
      ['RÁM PRE ZRKADLO – Kúpeľňa', '1', 'ks', 'inherit'],
    ])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([2, '491.16', '446.51'])
    expect(o.predaj.presne).toMatch(/^491\.161/)
  })

  it('T1 háčiky 4 do chodby, zrkadlo, zábradlie 2,5 m („Inde“) = 545,38 € / 3', () => {
    const k = konfigVyrobkov(KOD, { haciky: [vecV('h', { m7: 4 })], zrkadlo: [vecV('z', { m5: 1 })], zabradlie: [vecV('b', {}, { dlzka: '2.5' }, 1)] })
    expect(riadky(k)).toEqual([
      ['HÁČIKY – Chodba 4×', '4', 'ks', 'own'],
      ['Zrkadlo – Kúpeľňa', '1', 'ks', 'inherit'],
      ['Zábradlie oceľové na mieru, prášková farba – Inde', '2.5', 'bm', 'inherit'],
    ])
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([3, '545.38', '494.60'])
  })

  it('E kontrola Excelu: háčiky 11, zrkadlo, rám = 574,65 € / 3 (presne 574,651; náklad 519,11 = Excel)', () => {
    const k = konfigVyrobkov(KOD, { haciky: [vecV('h', { m7: 6, m5: 5 })], zrkadlo: [vecV('z', { m7: 1 })], ram: [vecV('r', { m5: 1 })] })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([3, 0, '574.65', '519.11'])
    expect(o.predaj.presne).toMatch(/^574\.651/)
    expect(o.generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['11', '1', '1'])
  })
})

describe('08 – údaje do ponuky, miesto, zákazka bez chodby (§5.b)', () => {
  it('typ materiálu firmy ide do ponuky z položky, povrch zo zákazky prepíše iba popis', () => {
    const z = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { haciky: [vecV('h', { m7: 2 })] })))
    expect(z.riadky[0]?.udaje).toEqual({ typ: 'PÁSOVINA HR. 2', popis: 'ČIERNA PRÁŠKOVÁ FARBA', rozmer: 'podľa výkresu' })
    const p = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { haciky: [vecV('h', { m7: 2 }, { popis: 'biela RAL 9010' })] })))
    expect(p.riadky[0]?.udaje).toEqual({ typ: 'PÁSOVINA HR. 2', popis: 'biela RAL 9010', rozmer: 'podľa výkresu' })
  })

  it('zákazka bez značky chodba (vzor, staršie zákazky): štart háčikov dá 3 kusy do kúpeľne; bez chodby aj kúpeľne nemá kam', () => {
    const p = start('haciky', miestnostiVyrobkov(true))
    expect(riadky(p.konfig, miestnostiVyrobkov(true))).toEqual([['HÁČIKY – Kúpeľňa 3×', '3', 'ks', 'own']])
    const nic = start('haciky', miestnostiVyrobkov(true).filter((m) => !m.znacky.includes('kupelna')))
    expect([nic.pridane, nic.preskocene.map((x) => x.dovod)]).toEqual([[], ['bezMiesta']])
    expect(start('zrkadlo', miestnostiVyrobkov().filter((m) => !m.znacky.includes('kupelna'))).pridane).toEqual([])
  })
})
