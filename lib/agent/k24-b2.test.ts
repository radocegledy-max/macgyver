/**
 * Kolo k24 (balík B2, a-B7 – docs/KOLO-K24.md §4): „zmeň penetráciu na hĺbkovú“ v 02 povedalo „V konfigurátore nie je:
 * PUR pena.“ – voľná zhoda „penetráciu“ ~ „pena“. Voľná zhoda (iná koncovka) iba pri slovách podobnej dĺžky; vec, ktorá
 * sedí iba na súčasť dlaždice, povie, kde ju zmeniť („Penetrácia je v dlaždici Materiál na stierkovanie – zmeníte ju
 * tam.“ · Otvoriť). Presné vety z „Čo funguje dobre“ (miestnosti „izby“, „kúpeľne 2“, „celého bytu“) ostávajú.
 */
import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { praceZdrojov } from '@/lib/kalkulacia/konfigurator'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia02, konfig01, konfig02, prazdnyKonfig02, vyskyt, zdroj01 } from '@/lib/testy/material'
import { definicia03, konfig03, vec } from '@/lib/testy/zdravotechnika'
import type { KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, zhodaVolnejsia, type KontextPrikazu } from './prikaz'
import { sucastiDlazdic, vetaSucasti } from './sucasti'
import { zmenyPrikazu, zmenZPrikazu } from './upravy'

const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const D02 = definicia02()
/** 01 so stierkovaním a nivelizáciou – 02 ponúkne ich skupiny materiálu */
const K01 = konfig01({ stierkovanie: [vyskyt('s1', { miestnosti: ['m1'] })], nivelizacia: [vyskyt('n1', { miestnosti: ['m1'] })] })

/** Kontext panela v Skladaní 02 – ako `kontextPrikazu` v `AgentKontext` (dlaždice, zmeny, súčasti). */
function sk02(konfig: KonfigModulu, sucasti = true): KontextPrikazu {
  const prace = praceZdrojov(D02, zdroj01(K01), miestnostiVzoru(), V).prace
  const dlazdice = dlazdicePrikazu(D02, konfig, prace, miestnostiVzoru())
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: [{ kod: 'stavba-material', nazov: 'Stavba – materiál', zapnuty: true }],
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-material' }),
    dlazdice,
    miestnostiZakazky: miestnostiVzoru().map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: 'stavba-material',
    zmeny: zmenyPrikazu(D02, konfig),
    ...(sucasti ? { sucasti: sucastiDlazdic(D02, dlazdice) } : {}),
  }
}

describe('a-B7 – voľná zhoda iba pri slovách podobnej dĺžky', () => {
  it('„penetráciu“ nie je „pena“; iná koncovka pri podobnej dĺžke ostáva („izby“, „vaňu“, „celého“, „bytu“)', () => {
    expect(zhodaVolnejsia('penetraciu', 'pena')).toBe(false)
    expect(zhodaVolnejsia('pena', 'penetracia')).toBe(false)
    expect(zhodaVolnejsia('izby', 'izba')).toBe(true)
    expect(zhodaVolnejsia('vanu', 'vana')).toBe(true)
    expect(zhodaVolnejsia('celeho', 'cely')).toBe(true)
    expect(zhodaVolnejsia('bytu', 'byte')).toBe(true)
    expect(zhodaVolnejsia('penetraciu', 'penetracia')).toBe(true)
    // `zhodaSlova` (začiatok slova) ostáva: „pen“ je začiatok „pena“
    expect(zhodaVolnejsia('pen', 'pena')).toBe(true)
  })
})

describe('a-B7 – „zmeň penetráciu na hĺbkovú“ v 02', () => {
  it('nie „V konfigurátore nie je: PUR pena.“ – súčasť dlaždíc: veta, kde ju zmeniť, a Otvoriť (zapnuté dlaždice, inak všetky)', () => {
    const r = rozpoznajPrikaz('zmeň penetráciu na hĺbkovú', sk02(prazdnyKonfig02()))
    expect(r).toMatchObject({ druh: 'zmenit', mimo: null, dlazdice: [], ciel: null })
    expect(r.druh === 'zmenit' && r.sucast).toEqual({
      nazov: 'Penetrácia',
      dlazdice: [
        { id: 'matStierkovanie', nazov: 'Materiál na stierkovanie', krok: 'murovanie' },
        { id: 'matNivelizacia', nazov: 'Materiál na nivelizáciu', krok: 'murovanie' },
      ],
    })
    if (r.druh !== 'zmenit' || !r.sucast) throw new Error('súčasť')
    expect(vetaSucasti(r.sucast)).toBe('Penetrácia je v dlaždiciach Materiál na stierkovanie a Materiál na nivelizáciu – zmeníte ju tam.')
    // od štyroch dlaždíc ďalšie počtom
    const d = (n: string) => ({ id: n, nazov: n, krok: 'k' })
    expect(vetaSucasti({ nazov: 'Penetrácia', dlazdice: ['A', 'B', 'C', 'D'].map(d) })).toBe('Penetrácia je v dlaždiciach A, B, C a 1 ďalšej – zmeníte ju tam.')
    expect(vetaSucasti({ nazov: 'Penetrácia', dlazdice: ['A', 'B', 'C', 'D', 'E', 'F'].map(d) })).toBe('Penetrácia je v dlaždiciach A, B, C a 3 ďalších – zmeníte ju tam.')
    // zapnutá skupina so súčasťou – iba ona
    const zap = konfig02({ matStierkovanie: [vyskyt('m1')] })
    const r2 = rozpoznajPrikaz('zmeň penetráciu na hĺbkovú', sk02(zap))
    expect(r2.druh === 'zmenit' && r2.sucast?.dlazdice.map((d) => d.id)).toEqual(['matStierkovanie'])
    if (r2.druh !== 'zmenit' || !r2.sucast) throw new Error('súčasť')
    expect(vetaSucasti(r2.sucast)).toBe('Penetrácia je v dlaždici Materiál na stierkovanie – zmeníte ju tam.')
    // vykonanie nič nemení, iba veta
    const k: KontextAkcie = { definicia: D02, miestnosti: miestnostiVzoru(), vypocet: V, noveId: idVyskytov('a') }
    const v = zmenZPrikazu(k, zap, r2)
    expect(v.konfig).toBe(zap)
    expect(v.vety).toEqual(['Penetrácia je v dlaždici Materiál na stierkovanie – zmeníte ju tam.'])
  })

  it('bez súčastí v kontexte (iná obrazovka) – nič sa nehádá, ide ďalej (AI); vec, ktorá je dlaždica, ostáva dlaždicou', () => {
    expect(rozpoznajPrikaz('zmeň penetráciu na hĺbkovú', sk02(prazdnyKonfig02(), false)).druh).toBe('nic')
    // „PUR pena“ je dlaždica – „zmeň PUR penu …“ sa jej týka (mimo rozpočtu)
    const r = rozpoznajPrikaz('zmeň pur penu na nízkoexpanznú', sk02(prazdnyKonfig02()))
    expect(r).toMatchObject({ druh: 'zmenit', mimo: 'PUR pena' })
  })
})

describe('a-B7 – presné vety z „Čo funguje dobre“ sa nemenia (miestnosti v príkaze)', () => {
  const d03: DefiniciaKonfiguratora = definicia03()
  const dom: Miestnost[] = [...miestnostiVzoru(), { kod: 'm8', nazov: 'Kúpeľňa 2', poradie: 8, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] }]
  const kp = (konfig: KonfigModulu): KontextPrikazu => ({
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: [{ kod: 'zdravotechnika', nazov: 'Zdravotechnika', zapnuty: true }],
    miestnosti: [],
    ciele: [],
    dlazdice: dlazdicePrikazu(d03, konfig, null, dom),
    miestnostiZakazky: dom.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: 'zdravotechnika',
    zmeny: zmenyPrikazu(d03, konfig),
    sucasti: sucastiDlazdic(d03, dlazdicePrikazu(d03, konfig, null, dom)),
  })

  it('„pridaj umývadlo do kúpeľne 2“ a „v kúpeľni zmeň batériu na podomietkovú“', () => {
    const k = konfig03({ umyvadlo: [vec('u1', { m5: 1 })] })
    expect(rozpoznajPrikaz('pridaj umývadlo do kúpeľne 2', kp(k))).toMatchObject({ druh: 'dlazdice' })
    expect(rozpoznajPrikaz('v kúpeľni zmeň batériu na podomietkovú', kp(k))).toMatchObject({ druh: 'zmenit', ciel: { druh: 'volba', volba: 'podom' } })
  })
})
