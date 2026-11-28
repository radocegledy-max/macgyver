/**
 * Generátor nad definíciou 07 Okná (docs/KONFIGURATOR-OKNA-DVERE.md §2.3, §2.4): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` (okná: Obývačka, Kuchyňa, Spálňa, Detská izba po 1) – rýchle štarty, parapety a balkónové dvere,
 * montáž jednou sumou, kontrola Excelu (hárok Okná K9 = 2 078,69 €), odhady štartov a odporúčaní; hraničné prípady
 * (bez miestností, zaniknutá miestnosť, vypnutý riadok, vlastný typ okna, položka bez ceny, montáž bez okien).
 * Čísla = `…/podklady/k17/n3/sumy.mjs` (nezávislý výpočet).
 */
import { describe, expect, it } from 'vitest'
import { d } from '@/lib/kalkulacia/desatinne'
import { idVyskytov } from '@/lib/testy/konfigurator'
import {
  definicia07,
  ine01Kusy,
  konfig07,
  miestnosti07,
  miestnostiSablony,
  miestnostiStarsie,
  odkazy07,
  prazdnyKonfig07,
  PRIRAZKA_07,
  supravaVyskyt,
  vec07,
  vstup07,
} from '@/lib/testy/okna'
import { definiciaOkna, POLOZKY_07 } from '@/lib/data/jadro/definicie/okna'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, KonfigModulu } from './typy'
import { novyVyskyt, pridajZoStartu, startZOdporucania } from './volby'

const def = definicia07()
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnosti07(), x: DefiniciaKonfiguratora = def) => odhadVolieb({ ...vstup07(k, m, x), prirazka: PRIRAZKA_07, sadzbaDph: '0.23' })
const start = (id: string, k: KonfigModulu = prazdnyKonfig07(), m: Miestnost[] = miestnosti07()) =>
  pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, m, V, idVyskytov('v'))
/** Riadky odhadu: kľúč, predmet, MJ, množstvo, režim a predaj / MJ na 10 miest. */
const riadky = (k: KonfigModulu, m: Miestnost[] = miestnosti07()) => {
  const o = odhad(k, m)
  return o.generovanie.riadky.map((r) => [r.konfigKluc, r.predmet, r.mj, r.mnozstvo, r.rezim, d(o.modul.polozky[r.konfigKluc]!.predajMj!).toFixed(10)])
}
const okno = (kusy: Record<string, number>, typ: string, x: Parameters<typeof vec07>[3] = {}) => ({ ...vec07('', kusy), ...x, parametre: { typ, ...(x.parametre ?? {}) } })

describe('zlatá sada 07 – rýchle štarty nad miestnosťami vzoru (§2.4)', () => {
  it('A Všetky okná bytu: 3-dielne Obývačka · 2-krídlové 3 ks · montáž za okno 4 = 3 233,28 € / 3 (presne 3 233,2799999607)', () => {
    const p = start('vsetky')
    expect(p.preskocene).toEqual([])
    expect(p.pridane).toEqual([
      { dlazdica: 'okno', vyskyty: 2 },
      { dlazdica: 'montazOkien', vyskyty: 1 },
    ])
    expect(riadky(p.konfig)).toEqual([
      ['v01:okno', 'Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm – Obývačka', 'ks', '1', 'own', '900.8399999607'],
      ['v02:okno', 'Plastové okno 2-krídlové – 6 komorové s trojsklom – Kuchyňa, Spálňa, Detská izba', 'ks', '3', 'own', '592.8000000000'],
      ['v03:zaOkno', 'Montáž a demontáž okna', 'ks', '4', 'inherit', '138.5100000000'],
    ])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([3, 0, '3233.28'])
    expect(o.predaj.presne).toMatch(/^3233\.2799999607/)
    expect(o.generovanie.riadky.every((r) => r.sekcia === 'Materiál a montáž')).toBe(true)
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ okna: '2679.24', montaz: '554.04' })
  })

  it('B Okná v izbách: 3-dielne Obývačka · 2-krídlové Spálňa a Detská izba · montáž 3 = 2 501,97 € / 3', () => {
    const p = start('izby')
    expect(p.preskocene).toEqual([])
    expect(riadky(p.konfig).map((r) => [r[0], r[1], r[3]])).toEqual([
      ['v01:okno', 'Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm – Obývačka', '1'],
      ['v02:okno', 'Plastové okno 2-krídlové – 6 komorové s trojsklom – Spálňa, Detská izba', '2'],
      ['v03:zaOkno', 'Montáž a demontáž okna', '3'],
    ])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([3, '2501.97'])
    expect(o.predaj.presne).toMatch(/^2501\.9699999607/)
  })

  it('rovnaké výsledky v zákazke zo šablóny (Chodba `chodba`) aj v staršej zákazke (WC bez `wc`) – 07 na tieto značky nereaguje', () => {
    for (const m of [miestnostiSablony(), miestnostiStarsie()]) {
      expect(odhad(start('vsetky', prazdnyKonfig07(), m).konfig, m).predaj.zaokruhlene).toBe('3233.28')
      expect(odhad(start('izby', prazdnyKonfig07(), m).konfig, m).predaj.zaokruhlene).toBe('2501.97')
    }
  })

  it('odhady na tlačidlách: štarty „3 položky · 3 233 €“ a „3 položky · 2 502 €“, odporúčanie z 01 2 925,24 €, montáž 554,04 €', () => {
    expect(['vsetky', 'izby'].map((s) => { const o = odhad(start(s).konfig); return [o.pocetRiadkov, Math.round(Number(o.predaj.zaokruhlene))] })).toEqual([
      [3, 3233],
      [3, 2502],
    ])
    const [o01] = def.kroky[0]!.odporucania
    const z01 = odhad(pridajZoStartu(def, startZOdporucania(o01!), prazdnyKonfig07(), miestnosti07(), V, idVyskytov('o')).konfig)
    expect([z01.pocetRiadkov, z01.predaj.zaokruhlene]).toEqual([2, '2925.24'])
    // montáž k oknám štartu A bez montáže (4 okná × 138,51)
    const bezMontaze = konfig07({ okno: start('vsetky').konfig.dlazdice.okno!.vyskyty })
    const [om] = def.kroky[1]!.odporucania
    const sMontazou = odhad(pridajZoStartu(def, startZOdporucania(om!), bezMontaze, miestnosti07(), V, idVyskytov('o')).konfig)
    expect(d(sMontazou.predaj.presne).minus(d(odhad(bezMontaze).predaj.presne)).toFixed(2)).toBe('554.04')
  })
})

describe('zlatá sada 07 – stavy (§2.4)', () => {
  it('C = A + vnútorné parapety v oboch výskytoch + balkónové dvere v Obývačke: 6 riadkov 4 137,87 €; parapet pri balkónových dverách nie je', () => {
    const a = start('vsetky').konfig
    const vyskyty = a.dlazdice.okno!.vyskyty.map((v) => ({ ...v, sucasti: { parapet: { zapnuta: true } } }))
    const k = { ...a, dlazdice: { ...a.dlazdice, okno: { zapnuta: true, vyskyty: [...vyskyty, okno({ m1: 1 }, 'balkon', { id: 'v09', sucasti: { parapet: { zapnuta: true } } })] } } }
    expect(riadky(k).map((r) => [r[0], r[1], r[3], r[5]])).toEqual([
      ['v01:okno', 'Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm – Obývačka', '1', '900.8399999607'],
      ['v01:parapet', 'Vnútorný parapet plastový – Obývačka', '1', '54.7200000000'],
      ['v02:okno', 'Plastové okno 2-krídlové – 6 komorové s trojsklom – Kuchyňa, Spálňa, Detská izba', '3', '592.8000000000'],
      ['v02:parapet', 'Vnútorný parapet plastový – Kuchyňa, Spálňa, Detská izba', '3', '54.7200000000'],
      ['v09:okno', 'Plastové balkónové dvere – 6 komorové s trojsklom – Obývačka', '1', '547.2000000000'],
      ['v03:zaOkno', 'Montáž a demontáž okna', '5', '138.5100000000'],
    ])
    expect(odhad(k).predaj.zaokruhlene).toBe('4137.87')
    const g = generujModul(vstup07(k))
    expect(g.vyskyty.v09?.sucasti.find((s) => s.id === 'parapet')?.uplatnena).toBe(false)
  })

  it('D 2-krídlové podľa návrhu všade (4 ks), montáž „Jednou sumou za zákazku“ = 1 set × 277,01: 2 648,21 € / 2', () => {
    const k = konfig07({ okno: [okno({ m1: 1, m2: 1, m3: 1, m4: 1 }, 'dvoj', { id: 'o1' })], montazOkien: [supravaVyskyt('m1', { parametre: { ako: 'spolu' } })] })
    expect(riadky(k)).toEqual([
      ['o1:okno', 'Plastové okno 2-krídlové – 6 komorové s trojsklom – Obývačka, Kuchyňa a 2 ďalšie', 'ks', '4', 'own', '592.8000000000'],
      ['m1:spolu', 'Montáž a demontáž', 'set', '1', 'inherit', '277.0100000000'],
    ])
    expect(odhad(k).predaj.zaokruhlene).toBe('2648.21')
  })

  it('E kontrola Excelu (hárok Okná K9 = 2 078,69 €): 3-dielne 2 ks (Obývačka, Spálňa) + Montáž a demontáž 1 set – na cent, 2 riadky', () => {
    const k = konfig07({ okno: [okno({ m1: 1, m3: 1 }, 'troj', { id: 'o1' })], montazOkien: [supravaVyskyt('m1', { parametre: { ako: 'spolu' } })] })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([2, 0, '2078.69'])
    expect(o.predaj.presne).toMatch(/^2078\.6899999214/)
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim])).toEqual([
      ['Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm – Obývačka, Spálňa', '2', 'own'],
      ['Montáž a demontáž', '1', 'inherit'],
    ])
  })

  it('údaje položky do riadku (`udajeDoRiadku`): popis a výrobca okna firmy, popis nových okien', () => {
    const g = generujModul(vstup07(start('vsetky').konfig))
    expect(g.riadky.map((r) => r.udaje)).toEqual([
      { popis: 'Okno INCON Design-rovné krídlo Farba: biela-biela', vyrobca: 'INCON' },
      { popis: '6-komorový profil, trojsklo, vrátane vonkajšieho parapetu, cca 1500 × 1500 mm' },
      { popis: 'montáž okna do otvoru a vonkajšieho parapetu, demontáž, odvoz a likvidácia starého okna' },
    ])
  })
})

describe('hraničné prípady 07 (§2.3)', () => {
  it('zákazka bez miestností: štarty nepridajú okná (veta „Zákazka nemá miestnosť s oknom.“), montáž s `ak` tiež nie; ťuk na Okno = kus pod „Inde“', () => {
    const p = start('vsetky', prazdnyKonfig07(), [])
    expect(p.pridane).toEqual([])
    expect(p.preskocene.map((x) => [x.dlazdica.id, x.dovod, 'miesto' in x ? x.miesto : null])).toEqual([
      // dva výskyty tej istej veci = jedna veta
      ['okno', 'bezMiesta', 'sOknom'],
    ])
    expect(def.rychleStarty.map((s) => s.bezMiesta)).toEqual(['Zákazka nemá miestnosť s oknom.', 'Zákazka nemá izbu s oknom.'])
    const dl = def.kroky[0]!.dlazdice[0]!
    const v = novyVyskyt(def, dl, prazdnyKonfig07(), [], V, { id: 'n1', prvy: true })
    expect(v).toMatchObject({ parametre: { typ: 'dvoj' }, rozmiestnenie: { miestnosti: {}, inde: '1' } })
    const g = generujModul(vstup07(konfig07({ okno: [v] }), []))
    expect(g.riadky.map((r) => [r.predmet, r.mnozstvo])).toEqual([['Plastové okno 2-krídlové – 6 komorové s trojsklom – Inde', '1']])
  })

  it('ťuk na Okno v zákazke vzoru: prvý kus do prvej miestnosti s oknom (Obývačka), ďalší výskyt do miestnosti, kde okno ešte nie je', () => {
    const dl = def.kroky[0]!.dlazdice[0]!
    const prvy = novyVyskyt(def, dl, prazdnyKonfig07(), miestnosti07(), V, { id: 'a', prvy: true })
    expect(prvy.rozmiestnenie).toEqual({ miestnosti: { m1: '1' }, inde: '0' })
    const druhy = novyVyskyt(def, dl, konfig07({ okno: [prvy] }), miestnosti07(), V, { id: 'b', prvy: false })
    expect(druhy.rozmiestnenie).toEqual({ miestnosti: { m2: '1' }, inde: '0' })
  })

  it('zaniknutá miestnosť: kusy idú pod „Inde“ (riadok „… – Inde“), montáž ich ráta', () => {
    const k = konfig07({ okno: [okno({ m1: 1, m99: 2 }, 'dvoj', { id: 'o1' })], montazOkien: [supravaVyskyt('m1')] })
    expect(riadky(k).map((r) => [r[1], r[3]])).toEqual([
      ['Plastové okno 2-krídlové – 6 komorové s trojsklom – Obývačka, Inde 2×', '3'],
      ['Montáž a demontáž okna', '3'],
    ])
  })

  it('vypnutý riadok okna: riadok nevznikne, zapnutý parapet áno a montáž ráta kusy (nie riadky)', () => {
    const k = konfig07({ okno: [okno({ m1: 1, m2: 1 }, 'dvoj', { id: 'o1', sucasti: { okno: { zapnuta: false }, parapet: { zapnuta: true } } })], montazOkien: [supravaVyskyt('m1')] })
    expect(riadky(k).map((r) => [r[0], r[3]])).toEqual([
      ['o1:parapet', '2'],
      ['m1:zaOkno', '2'],
    ])
  })

  it('montáž bez okien: „Za každé okno“ = 0 kusov → žiadny riadok; „Jednou sumou“ 1 set; odporúčanie montáže iba pri okne bez montáže', () => {
    const g = generujModul(vstup07(konfig07({ montazOkien: [supravaVyskyt('m1')] })))
    expect(g.riadky).toEqual([])
    expect(g.vyskyty.m1?.sucasti.find((s) => s.id === 'zaOkno')).toMatchObject({ mnozstvo: '0', zDlazdic: { pocet: '0', tvary: ['okno', 'okná', 'okien'] } })
    const [om] = def.kroky[1]!.odporucania
    expect(platiStav(def, prazdnyKonfig07(), om!.podmienka)).toBe(false)
    expect(platiStav(def, konfig07({ okno: [okno({ m1: 1 }, 'dvoj')] }), om!.podmienka)).toBe(true)
    expect(platiStav(def, konfig07({ okno: [okno({ m1: 1 }, 'dvoj')], montazOkien: [supravaVyskyt('m1')] }), om!.podmienka)).toBe(false)
  })

  it('vlastný typ „iné okno“: názov voľby v riadku, cena z prepisu pod kľúčom voľby (`okno.typ.x-…`), parapet sa uplatní', () => {
    const drevo = { id: 'x-drevo', nazov: 'Drevené okno Euro 78', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const k = konfig07(
      { okno: [okno({ m3: 1 }, 'x-drevo', { id: 'o1', sucasti: { parapet: { zapnuta: true } } })] },
      { vlastneVolby: { 'okno.typ': [drevo] }, prepisyCien: { 'okno.typ.x-drevo': { predajMj: '1200', nakupMj: null } } },
    )
    const g = generujModul(vstup07(k))
    expect(g.riadky.map((r) => [r.predmet, r.rezim, r.pevnaCena, r.katalogPolozkaId])).toEqual([
      ['Drevené okno Euro 78 – Spálňa', 'fixed', '1200', null],
      ['Vnútorný parapet plastový – Spálňa', 'own', null, expect.any(String)],
    ])
  })

  it('položka bez ceny (seed ju nenašiel): voľba bez položky → riadok bez ceny s názvom voľby; chýbajúca položka 01 = bez zhody počtov', () => {
    const bez = definiciaOkna(odkazy07([POLOZKY_07.dvoj, 'Úprava okenných špaliet a parapetov']))
    expect(bez.zhodyPoctov).toBeUndefined()
    const o = odhad(konfig07({ okno: [okno({ m2: 1 }, 'dvoj', { id: 'o1' })] }), miestnosti07(), bez)
    expect([o.pocetRiadkov, o.bezCeny]).toEqual([1, 1])
    expect(o.generovanie.riadky[0]).toMatchObject({ predmet: '2-krídlové – Kuchyňa', katalogPolozkaId: null, nakupMj: null })
  })

  it('odporúčanie okien z 01 (demontáž parapetov alebo úprava špaliet) – iba keď okná ešte nie sú', () => {
    const [o01] = def.kroky[0]!.odporucania
    expect(o01!.zKonfiguratora).toEqual({ modul: 'stavba-praca', podmienka: { niektora: [{ dlazdica: 'parapety' }, { dlazdica: 'spalety' }] } })
    const ine = ine01Kusy({ spalety: '4' })
    const z = ine['stavba-praca']!
    expect(platiStav(z.definicia!, z.konfig!, o01!.zKonfiguratora!.podmienka)).toBe(true)
    expect(platiStav(def, prazdnyKonfig07(), o01!.podmienka)).toBe(true)
    expect(platiStav(def, konfig07({ okno: [okno({ m1: 1 }, 'dvoj')] }), o01!.podmienka)).toBe(false)
  })
})
