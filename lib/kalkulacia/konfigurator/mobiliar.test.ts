/**
 * Generátor nad definíciou 16 Mobiliár (docs/KONFIGURATOR-VYROBKY.md §7.c, §7.d): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` (kontrolné sumy `K17/n5/sumy.mjs`) – rýchle štarty bez cien („ceny doplníte“ – výrobok nie je
 * predvolený), obývačka a jedáleň z cenníka firmy s koľajnicou a tapetami, tapety do spálne, kontrola Excelu (10 položiek
 * vzoru = 5 226,24 €), sedačka s cenníkovou cenou (`list`, rabat ostáva), stoličky a tapety s vlastnou prirážkou (`own`),
 * tapety (jedna stena, všetky steny, rezerva, rolka, bez miestností), doprava koberca ako „Ešte sa hodí“.
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaVyrobkov, konfigVyrobkov, miestnostiVyrobkov, prazdnyKonfigVyrobkov, PRIRAZKY_VYROBKOV, vecV, vstupVyrobkov, vyskytV } from '@/lib/testy/vyrobky'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, Vyskyt } from './typy'
import { pridajZoStartu } from './volby'

const KOD = 'mobiliar'
const def = definiciaVyrobkov(KOD)
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVyrobkov()) => odhadVolieb({ ...vstupVyrobkov(KOD, k, m, def), prirazka: PRIRAZKY_VYROBKOV[KOD], sadzbaDph: '0.23' })
const start = (id: string, m: Miestnost[] = miestnostiVyrobkov()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfigVyrobkov(KOD), m, V, idVyskytov('s'))
const riadky = (k: KonfigModulu) => odhad(k).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim])
/** Tapeta Marbug na jednu stenu `stena` m v miestnostiach `kody`. */
const tapeta = (id: string, kody: string[], stena: string, x: Partial<Vyskyt> = {}) => vyskytV(id, { parametre: { rozsah: 'jedna', stena, tapeta: 'marburg' }, miestnosti: kody, ...x })

/** Obývačka a jedáleň z cenníka firmy (T1 / E): koľajnica `kolajnice`, tapety Obývačka + Kuchyňa 3,4 m. */
function obyvackaAJedalen(kolajnice: Vyskyt): KonfigModulu {
  return konfigVyrobkov(KOD, {
    sedacka: [vecV('se', { m1: 1 }, { vyrobok: 'sira' })],
    stolik: [vecV('st', { m1: 1 }, { vyrobok: 'claris' })],
    koberec: [vecV('ko', { m1: 1 }, { vyrobok: 'focus' }, 0, { sucasti: { doprava: { zapnuta: true } } })],
    tv: [vecV('tv', { m1: 1 }, { vyrobok: 'alza' })],
    stol: [vecV('so', { m2: 1 }, { vyrobok: 'schickeria' })],
    stolicky: [vecV('sc', { m2: 4 }, { vyrobok: 'melody' })],
    kolajnice: [kolajnice],
    tapety: [tapeta('ta', ['m1', 'm2'], '3.4')],
    montaz: [vyskytV('mo')],
  })
}

describe('zlatá sada 16 – rýchle štarty bez cien (§7.d)', () => {
  it('A „Obývačka: sedačka, stolík, koberec a držiak na TV“: 4 × 1 ks bez ceny = 0,00 € / 4', () => {
    const p = start('obyvacka')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([4, 4, '0.00'])
    expect(o.generovanie.riadky.map((r) => r.predmet)).toEqual(['Sedačka – Obývačka', 'Konferenčný stolík – Obývačka', 'Koberec – Obývačka', 'Držiak na TV – Obývačka'])
  })

  it('B „Jedáleň: stôl a 4 stoličky“: 1 + 4 ks bez ceny / 2; C koľajnice do miestností s oknom: 4 × 3 m = 12 bm bez ceny / 1', () => {
    const b = odhad(start('jedalen').konfig)
    expect([b.pocetRiadkov, b.bezCeny, b.predaj.zaokruhlene, b.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo])]).toEqual([
      2,
      2,
      '0.00',
      [
        ['Jedálenský stôl – Kuchyňa', '1'],
        ['Jedálenské stoličky – Kuchyňa 4×', '4'],
      ],
    ])
    const c = odhad(start('zaclony').konfig)
    expect([c.pocetRiadkov, c.bezCeny, c.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj])]).toEqual([1, 1, [['Koľajnica – Obývačka, Kuchyňa a 2 ďalšie', '12', 'bm']]])
  })
})

describe('zlatá sada 16 – stavy (§7.d)', () => {
  it('T1 obývačka a jedáleň z cenníka firmy, koľajnica Obývačka 4,2 m, tapety Obývačka + Kuchyňa jedna stena 3,4 m (4 rol), doprava a montáž = 5 063,21 € / 10', () => {
    const k = obyvackaAJedalen(vecV('kj', { m1: 1 }, { vyrobok: 'giada', dlzka: '4.2' }))
    expect(riadky(k)).toEqual([
      ['Sedačka dvojboký modul + otoman – Sira – Obývačka', '1', 'ks', 'list'],
      ['Konferenčný stolík – Claris – Obývačka', '1', 'ks', 'inherit'],
      ['Koberec – FOCUS 3382 krémový – Obývačka', '1', 'ks', 'inherit'],
      ['Doprava koberec – Obývačka', '1', 'ks', 'inherit'],
      ['Držiak na TV nástenný sklopný – AlzaErgo – Obývačka', '1', 'ks', 'inherit'],
      ['Jedálenský stôl - podnož – Schickeria / Invitation Ø60cm – Kuchyňa', '1', 'ks', 'inherit'],
      ['Stolička jedálenská – Melody Chair 361-Dote – Kuchyňa 4×', '4', 'ks', 'own'],
      ['Tapety – Marbug EARTH 99112 – Obývačka, Kuchyňa', '4', 'rol', 'own'],
      ['Koľajnice – Kovová koľajnica Giada 2 exkluziv – Obývačka', '4.2', 'bm', 'own'],
      ['Doprava a montáž nábytok', '1', 'set', 'inherit'],
    ])
    const o = odhad(k)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([10, 0, '5063.21', '4207.87'])
    // tapety: 17,68 m² + 10 % = 19,45 → ⌈19,45 ÷ 5,3⌉ = 4 rol
    expect(o.generovanie.vyskyty.ta?.sucasti[0]?.zHlavneho).toEqual({
      zaklad: '17.68',
      sRezervou: '19.45',
      rezerva: { hodnota: '10', povodne: '10', upravene: false },
      delitel: { hodnota: '5.3', povodne: '5.3', upravene: false },
    })
  })

  it('T2 tapety do Spálne, jedna stena 4 m: 10,40 m² + 10 % = 11,44 → 3 rol = 276,00 € / 1', () => {
    const o = odhad(konfigVyrobkov(KOD, { tapety: [tapeta('ta', ['m3'], '4')] }))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.generovanie.riadky[0]?.mnozstvo]).toEqual([1, '276.00', '3'])
  })

  it('E kontrola Excelu: 10 položiek vzoru (stoličky 4, koľajnice 2 × 3,18 m, tapety 4 rol, doprava koberca) = 5 226,24 € / 10 (náklad 4 343,73 = Excel)', () => {
    const k = obyvackaAJedalen(vecV('kj', { m3: 1, m1: 1 }, { vyrobok: 'giada', dlzka: '3.18' }))
    const o = odhad(k)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([10, 0, '5226.24', '4343.73'])
    expect(o.predaj.presne).toMatch(/^5226\.2427999/)
    expect(o.generovanie.riadky.find((r) => r.dlazdica === 'kolajnice')?.mnozstvo).toBe('6.36')
    // sedačka: cenníková cena 2 142 s rabatom 15 % (náklad 1 820,70), predaj z cenníka
    expect(o.generovanie.riadky[0]).toMatchObject({ rezim: 'list', cennikovaCena: '2142', rabat: '0.15' })
  })
})

describe('16 – tapety, koľajnice, doprava koberca (§7.c)', () => {
  it('tapety: všetky steny, rezerva 0 a 15 %, rolka 5,0 m² (upravené), bez miestností nič, miestnosť bez rozmeru 0 m²', () => {
    const vsetky = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { tapety: [vyskytV('t', { parametre: { rozsah: 'vsetky', tapeta: 'marburg' }, miestnosti: ['m3'] })] })))
    // Spálňa: obvod 14,8 × 2,6 − dvere 1,6 − okno 1,8 = 35,08 m² + 10 % = 38,59 → 8 rol
    expect(vsetky.vyskyty.t?.sucasti[0]).toMatchObject({ mnozstvo: '8', zHlavneho: { zaklad: '35.08', sRezervou: '38.59' } })
    const s = (sucasti: Vyskyt['sucasti']) => generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { tapety: [tapeta('t', ['m1', 'm2'], '3.4', { sucasti })] }))).vyskyty.t?.sucasti[0]?.mnozstvo
    expect([s({ rolky: { rezerva: '0' } }), s({ rolky: { rezerva: '15' } }), s({ rolky: { delitel: '5' } })]).toEqual(['4', '4', '4'])
    expect(s({ rolky: { rezerva: '0', delitel: '5' } })).toBe('4')
    expect(s({ rolky: { rezerva: '20', delitel: '5' } })).toBe('5')
    expect(generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { tapety: [tapeta('t', [], '4')] }))).riadky).toEqual([])
    const bezRozmeru = miestnostiVyrobkov().map((m) => (m.kod === 'm3' ? { ...m, dlzka: null } : m))
    expect(generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { tapety: [tapeta('t', ['m3'], '4')] }), bezRozmeru)).riadky).toEqual([])
  })

  it('tapeta bez voľby je bez ceny; vlastná tapeta „iná tapeta“ s cenou za rol', () => {
    const bez = odhad(konfigVyrobkov(KOD, { tapety: [vyskytV('t', { parametre: { rozsah: 'jedna', stena: '4' }, miestnosti: ['m3'] })] }))
    expect([bez.pocetRiadkov, bez.bezCeny, bez.generovanie.riadky[0]?.predmet]).toEqual([1, 1, 'Tapeta – Spálňa'])
    const x = { id: 'x-t', nazov: 'Tapeta vliesová – Rasch', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const k = konfigVyrobkov(KOD, { tapety: [vyskytV('t', { parametre: { rozsah: 'jedna', stena: '4', tapeta: 'x-t' }, miestnosti: ['m3'] })] }, { vlastneVolby: { 'tapety.tapeta': [x] }, prepisyCien: { 'tapety.tapeta.x-t': { predajMj: '45', nakupMj: '45' } } })
    expect(riadky(k)).toEqual([['Tapeta vliesová – Rasch – Spálňa', '3', 'rol', 'fixed']])
  })

  it('koľajnice: návrh do každej miestnosti s oknom (4), dĺžka na okno; doprava koberca iba po zapnutí („Ešte sa hodí“)', () => {
    expect(start('zaclony').konfig.dlazdice.kolajnice?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' })
    const bezOkien = miestnostiVyrobkov().map((m) => ({ ...m, okna: 0 }))
    expect(start('zaclony', bezOkien).pridane).toEqual([])
    const koberec = konfigVyrobkov(KOD, { koberec: [vecV('ko', { m1: 1 }, { vyrobok: 'focus' })] })
    expect(riadky(koberec)).toEqual([['Koberec – FOCUS 3382 krémový – Obývačka', '1', 'ks', 'inherit']])
    expect(generujModul(vstupVyrobkov(KOD, koberec)).vyskyty.ko?.sucasti.map((s) => [s.id, s.zapnuta])).toEqual([
      ['kus', true],
      ['doprava', false],
    ])
  })

  it('odporúčanie dopravy a montáže iba pri nábytku bez montáže; štart obývačky bez obývačky nemá kam', () => {
    const o = def.kroky[2]!.odporucania[0]!
    expect(platiStav(def, konfigVyrobkov(KOD, { sedacka: [vecV('s', { m1: 1 })] }), o.podmienka)).toBe(true)
    expect(platiStav(def, konfigVyrobkov(KOD, { sedacka: [vecV('s', { m1: 1 })], montaz: [vyskytV('m')] }), o.podmienka)).toBe(false)
    expect(platiStav(def, konfigVyrobkov(KOD, { tapety: [tapeta('t', ['m1'], '4')] }), o.podmienka)).toBe(false)
    const p = start('obyvacka', miestnostiVyrobkov().filter((m) => !m.znacky.includes('obyvacka')))
    expect([p.pridane, p.preskocene.map((x) => x.dovod)]).toEqual([[], ['bezMiesta', 'bezMiesta', 'bezMiesta', 'bezMiesta']])
  })
})
