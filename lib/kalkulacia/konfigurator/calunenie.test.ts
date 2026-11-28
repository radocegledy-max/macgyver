/**
 * Generátor nad definíciou 15 Čalúnenie (docs/KONFIGURATOR-VYROBKY.md §6): zlatá sada na cent nad `MIESTNOSTI_VZORU_01`
 * (kontrolné sumy `K17/n5/sumy.mjs`) – rýchle štarty (posteľ s dopravou, panely za posteľ s dopravou), typické
 * zostavenie s lavicou, kontrola Excelu (posteľ + 200 km = 500,00 €), doprava s vlastnou prirážkou 0 a 0 km, látka do
 * „Materiál / popis“, odporúčanie dopravy, miesto prvého kusu (posteľ → Spálňa, nie Obývačka).
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaVyrobkov, konfigVyrobkov, miestnostiVyrobkov, prazdnyKonfigVyrobkov, PRIRAZKY_VYROBKOV, vecV, vstupVyrobkov, vyskytV } from '@/lib/testy/vyrobky'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu } from './typy'
import { pridajZoStartu, startZOdporucania } from './volby'

const KOD = 'calunenie'
const def = definiciaVyrobkov(KOD)
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVyrobkov()) => odhadVolieb({ ...vstupVyrobkov(KOD, k, m, def), prirazka: PRIRAZKY_VYROBKOV[KOD], sadzbaDph: '0.23' })
const start = (id: string, m: Miestnost[] = miestnostiVyrobkov()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfigVyrobkov(KOD), m, V, idVyskytov('s'))
const riadky = (k: KonfigModulu) => odhad(k).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim])
const DOPRAVA = ['Doprava BB-BS-BB (2x100km)', '200', 'km', 'own']

describe('zlatá sada 15 (§6.c)', () => {
  it('A „Čalúnená posteľ do spálne s dopravou“: 420 + 200 km × 0,40 = 500,00 € / 2', () => {
    const p = start('postel')
    expect(p.preskocene).toEqual([])
    expect(riadky(p.konfig)).toEqual([['ČALÚNENÉ PANELY - POSTEĽ – Spálňa', '1', 'ks', 'inherit'], DOPRAVA])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([2, '500.00', '430.00'])
  })

  it('B „Čalúnené panely za posteľ s dopravou“: 2 m² × 144 + 80 = 368,00 € / 2', () => {
    const p = start('panely')
    expect(riadky(p.konfig)).toEqual([['Čalúnený nástenný panel na mieru – Spálňa', '2', 'm²', 'inherit'], DOPRAVA])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([2, '368.00', '320.00'])
  })

  it('T1 posteľ + lavica 1,6 m do kuchyne + doprava = 922,40 € / 3', () => {
    const k = konfigVyrobkov(KOD, { postel: [vecV('p', { m3: 1 })], lavica: [vecV('l', { m2: 1 }, { dlzka: '1.6' })], doprava: [vyskytV('d')] })
    expect(riadky(k)).toEqual([['ČALÚNENÉ PANELY - POSTEĽ – Spálňa', '1', 'ks', 'inherit'], ['Čalúnená lavica na mieru – Kuchyňa', '1.6', 'bm', 'inherit'], DOPRAVA])
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([3, '922.40', '782.00'])
  })

  it('E kontrola Excelu: posteľ 1 ks + doprava 200 km = 500,00 € / 2 (náklad 430,00 = Excel)', () => {
    const o = odhad(konfigVyrobkov(KOD, { postel: [vecV('p', { m3: 1 })], doprava: [vyskytV('d')] }))
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([2, 0, '500.00', '430.00'])
  })

  it('odhady na tlačidlách: štarty 500 · 368 €, odporúčanie dopravy „Pridať · 80 €“ iba pri výrobku bez dopravy', () => {
    expect(def.rychleStarty.map((s) => odhad(start(s.id).konfig).predaj.zaokruhlene)).toEqual(['500.00', '368.00'])
    const o = def.kroky[1]!.odporucania[0]!
    const postel = konfigVyrobkov(KOD, { postel: [vecV('p', { m3: 1 })] })
    expect(platiStav(def, postel, o.podmienka)).toBe(true)
    expect(platiStav(def, prazdnyKonfigVyrobkov(KOD), o.podmienka)).toBe(false)
    const s = pridajZoStartu(def, startZOdporucania(o), postel, miestnostiVyrobkov(), V, idVyskytov('o'))
    expect(odhad(s.konfig).dlazdice.doprava?.zaokruhlene).toBe('80.00')
  })
})

describe('15 – doprava, látka, miesto (§6.b)', () => {
  it('doprava 0 km → riadok nevznikne (dlaždica ostáva); 150 km = 60,00 €', () => {
    const nula = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { doprava: [vyskytV('d', { vlastne: '0' })] })))
    expect(nula.riadky).toEqual([])
    expect(odhad(konfigVyrobkov(KOD, { doprava: [vyskytV('d', { vlastne: '150' })] })).predaj.zaokruhlene).toBe('60.00')
  })

  it('látka ide do „Materiál / popis“ (prázdna = popis firmy „látka III. cenová kategória“)', () => {
    const g = (popis?: string) => generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { postel: [vecV('p', { m3: 1 }, popis === undefined ? {} : { popis })] }))).riadky[0]?.udaje
    expect(g()).toEqual({ popis: 'látka III. cenová kategória', rozmer: 'podľa výkresu' })
    expect(g('Aquaclean Mona 12')).toEqual({ popis: 'Aquaclean Mona 12', rozmer: 'podľa výkresu' })
  })

  it('posteľ a panely: prvý kus do Spálne (izba, ktorá nie je obývačka ani kuchyňa); lavica do Kuchyne', () => {
    const p = start('postel')
    expect(p.konfig.dlazdice.postel?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m3: '1' }, inde: '0' })
    expect(start('panely').konfig.dlazdice.panel?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m3: '1' }, inde: '0' })
    // zákazka bez izby na spanie: posteľ „Inde“
    const bezSpalne = miestnostiVyrobkov().filter((m) => !['Spálňa', 'Detská izba'].includes(m.nazov))
    expect(start('postel', bezSpalne).konfig.dlazdice.postel?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: {}, inde: '1' })
  })
})
