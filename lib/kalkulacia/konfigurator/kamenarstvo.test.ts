/**
 * Generátor nad definíciou 06 Kamenárstvo (docs/KONFIGURATOR-VYROBKY.md §4.c, §4.d): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` (kontrolné sumy `K17/n5/sumy.mjs`) – rýchle štarty (pracovná doska z dĺžky kuchyne, kuchyňa
 * a kúpeľňa, parapety ku všetkým oknám), klik na dosku, doska z cenníka firmy, kontrola Excelu (SIRIUS SOLID 242,00 €),
 * výrezy iba pri odhade, návrh „Ku každému oknu“, odporúčania z 13 a 03 (iba na čítanie), zákazka bez okien a kuchyne.
 */
import { describe, expect, it } from 'vitest'
import { definicia03, konfig03, vec as vec03 } from '@/lib/testy/zdravotechnika'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaVyrobkov, konfigVyrobkov, miestnostiVyrobkov, prazdnyKonfigVyrobkov, PRIRAZKY_VYROBKOV, vecV, vstupVyrobkov } from '@/lib/testy/vyrobky'
import { prepniDlazdicu } from '@/lib/konfigurator/dynamicky/akcie'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu } from './typy'
import { pridajZoStartu } from './volby'

const KOD = 'kamenarstvo'
const def = definiciaVyrobkov(KOD)
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVyrobkov()) => odhadVolieb({ ...vstupVyrobkov(KOD, k, m, def), prirazka: PRIRAZKY_VYROBKOV[KOD], sadzbaDph: '0.23' })
const start = (id: string, m: Miestnost[] = miestnostiVyrobkov()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfigVyrobkov(KOD), m, V, idVyskytov('s'))
const riadky = (k: KonfigModulu, m?: Miestnost[]) => odhad(k, m).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim])
const PRACOVNA = (dlzka: string) => [
  ['Pracovná doska z technického kameňa, hr. 20 mm – Kuchyňa', dlzka, 'bm', 'inherit'],
  ['Výrez pre drez alebo umývadlo – Kuchyňa', '1', 'ks', 'inherit'],
  ['Výrez pre varnú dosku – Kuchyňa', '1', 'ks', 'inherit'],
]

describe('zlatá sada 06 – rýchle štarty (§4.d)', () => {
  it('A „Pracovná doska do kuchyne“: 3,4 bm × 363 + výrezy 110 a 60,50 = 1 404,70 € / 3', () => {
    const p = start('pracovna')
    expect(p.preskocene).toEqual([])
    expect(riadky(p.konfig)).toEqual(PRACOVNA('3.4'))
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([3, '1404.70', '1277.00'])
  })

  it('B „Kuchyňa a kúpeľňa“: A + Kúpeľňa 1,2 bm × 286 + výrez 110 = 1 857,90 € / 5', () => {
    const p = start('kuchynaKupelna')
    expect(riadky(p.konfig).slice(3)).toEqual([
      ['Umývadlová doska z technického kameňa, hr. 20 mm – Kúpeľňa', '1.2', 'bm', 'inherit'],
      ['Výrez pre drez alebo umývadlo – Kúpeľňa', '1', 'ks', 'inherit'],
    ])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([5, '1857.90', '1689.00'])
  })

  it('C „Kamenné parapety ku všetkým oknám“: 4 okná × 1,5 m = 6 bm × 154 = 924,00 € / 1', () => {
    const p = start('parapety')
    expect(p.konfig.dlazdice.parapet?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' })
    expect(riadky(p.konfig)).toEqual([['Kamenný parapet z technického kameňa, hĺbka do 300 mm – Obývačka, Kuchyňa a 2 ďalšie', '6', 'bm', 'inherit']])
    expect(odhad(p.konfig).predaj.zaokruhlene).toBe('924.00')
  })

  it('odhady na tlačidlách: 1 404,70 · 1 857,90 · 924,00 €', () => {
    expect(def.rychleStarty.map((s) => odhad(start(s.id).konfig).predaj.zaokruhlene)).toEqual(['1404.70', '1857.90', '924.00'])
  })
})

describe('zlatá sada 06 – stavy (§4.d)', () => {
  it('A0 klik na Pracovnú dosku: Kuchyňa, 3 m = 1 259,50 € / 3', () => {
    const k = prepniDlazdicu({ definicia: def, miestnosti: miestnostiVyrobkov(), vypocet: V, noveId: idVyskytov('a') }, prazdnyKonfigVyrobkov(KOD), 'pracovna').konfig
    expect(riadky(k)).toEqual(PRACOVNA('3'))
    expect(odhad(k).predaj.zaokruhlene).toBe('1259.50')
  })

  it('T1 pracovná doska 3,6 m + doska pod umývadlo z cenníka firmy = 1 719,30 € / 4', () => {
    const k = konfigVyrobkov(KOD, { pracovna: [vecV('p', { m2: 1 }, { dlzka: '3.6' })], umyvadlova: [vecV('u', { m5: 1 }, { ako: 'sirius' })] })
    expect(riadky(k).slice(3)).toEqual([['TECHNICKÝ KAMEŇ Cosentino – SIRIUS SOLID – Kúpeľňa', '1', 'ks', 'inherit']])
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([4, '1719.30', '1563.00'])
  })

  it('E kontrola Excelu: Doska pod umývadlo voľbou SIRIUS SOLID, 1 ks = 242,00 € / 1 (náklad 220,00 = Excel); údaje firmy do ponuky', () => {
    const k = konfigVyrobkov(KOD, { umyvadlova: [vecV('u', { m5: 1 }, { ako: 'sirius' })] })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([1, '242.00', '220.00'])
    expect(o.generovanie.riadky[0]?.udaje).toEqual({ popis: 'podľa výkresu 10_13, 08_SKRINKA POD UMÝVADLOM', rozmer: '4mm, podľa výkresu 10_13' })
  })
})

describe('06 – hraničné prípady (§4.c)', () => {
  it('výrezy iba pri odhade: suma podľa výkresu = jeden riadok; vypnutý výrez − 60,50 €', () => {
    const x = { id: 'x-d', nazov: 'Doska podľa výkresu kamenára', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['kus'], katalog: null, rozmer: null }
    const k = konfigVyrobkov(KOD, { pracovna: [vecV('p', { m2: 1 }, { ako: 'x-d' })] }, { vlastneVolby: { 'pracovna.ako': [x] }, prepisyCien: { 'pracovna.ako.x-d': { predajMj: '1800', nakupMj: '1636.3636' } } })
    expect(riadky(k)).toEqual([['Doska podľa výkresu kamenára – Kuchyňa', '1', 'ks', 'fixed']])
    expect(odhad(k).predaj.zaokruhlene).toBe('1800.00')
    const bezVarnej = konfigVyrobkov(KOD, { pracovna: [vecV('p', { m2: 1 }, {}, 0, { sucasti: { vyrezVarna: { zapnuta: false } } })] })
    expect(odhad(bezVarnej).predaj.zaokruhlene).toBe('1199.00')
  })

  it('návrh „Ku každému oknu“: bez okien štart nemá kam (veta „Zákazka nemá okná.“), parapet klikom ide „Inde“', () => {
    const bezOkien = miestnostiVyrobkov().map((m) => ({ ...m, okna: 0 }))
    const p = start('parapety', bezOkien)
    expect([p.pridane, p.preskocene.map((x) => x.dovod)]).toEqual([[], ['bezMiesta']])
    expect(def.rychleStarty[2]?.bezMiesta).toBe('Zákazka nemá okná.')
    const k = prepniDlazdicu({ definicia: def, miestnosti: bezOkien, vypocet: V, noveId: idVyskytov('a') }, prazdnyKonfigVyrobkov(KOD), 'parapet').konfig
    expect(riadky(k, bezOkien)).toEqual([['Kamenný parapet z technického kameňa, hĺbka do 300 mm – Inde', '1.5', 'bm', 'inherit']])
    expect(start('pracovna', miestnostiVyrobkov().filter((m) => !m.znacky.includes('kuchyna'))).pridane).toEqual([])
  })

  it('odporúčania z 13 a 03 sú iba na čítanie: podmienka nad týmto modulom (dlaždica ešte nie je) a nad iným konfigurátorom', () => {
    const [z13, z03] = def.kroky[0]!.odporucania
    expect([z13?.zKonfiguratora?.modul, z03?.zKonfiguratora?.modul]).toEqual(['vstavany-nabytok', 'zdravotechnika'])
    expect(platiStav(def, prazdnyKonfigVyrobkov(KOD), z13!.podmienka)).toBe(true)
    expect(platiStav(def, konfigVyrobkov(KOD, { pracovna: [vecV('p', { m2: 1 })] }), z13!.podmienka)).toBe(false)
    const d03 = definicia03()
    expect(platiStav(d03, konfig03({ umyvadlo: [vec03('u', { m5: 1 })] }), z03!.zKonfiguratora!.podmienka)).toBe(true)
    expect(platiStav(d03, konfig03({}), z03!.zKonfiguratora!.podmienka)).toBe(false)
    const d13 = definiciaVyrobkov('vstavany-nabytok')
    expect(platiStav(d13, konfigVyrobkov('vstavany-nabytok', { linka: [vecV('l', { m2: 1 })] }), z13!.zKonfiguratora!.podmienka)).toBe(true)
    // generátor od odporúčaní nezávisí
    expect(generujModul(vstupVyrobkov(KOD, prazdnyKonfigVyrobkov(KOD))).riadky).toEqual([])
  })
})
