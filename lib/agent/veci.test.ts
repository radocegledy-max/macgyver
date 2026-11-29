/**
 * Skripty a veci konfigurátora 03 (kolo k14 B3, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8): „Uložiť zákazku ako skript“
 * prevedie kusy po miestnostiach na výskyty štartu podľa značiek a okien (nie podľa kódov miestností) – predvolené
 * miesto, návrh, výber miestností so značkou, inak predvolené miesto s celkovým počtom a „ručná úprava“; skript
 * pustený v zákazke s inými miestnosťami umiestni kusy podľa jej značiek a okien. „Uložiť ako skript – nabudúce bez
 * AI“ s vecami iba bez straty. Každá dávka prejde strážcom generovaných riadkov.
 */
import { describe, expect, it } from 'vitest'

import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { chybaStrazcu } from '@/lib/konfigurator/dynamicky/overenie'
import { pridajPrace } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { DEFINICIA_03_ID, definicia03, konfig03, prazdnyKonfig03, rozpocet03, snimka03, vec } from '@/lib/testy/zdravotechnika'

import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import { dlazdiceVPalete } from '@/lib/paleta'

import type { KrokSkriptu } from './kroky'
import { spustiSkript, type KontextSpustenia } from './spustenie'
import { rozborZvyklosti, type PonukaNaRozbor } from './zvyklosti'
import { krokyZOperacii, skriptZoZakazky } from './zo-zakazky'

const DEF = definicia03()
const DEFINICIE = { [DEFINICIA_03_ID]: DEF }
const AKTIVNE = { zdravotechnika: DEFINICIA_03_ID }

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

/** Zákazka 03 so zosúladenými riadkami volieb `konfig`. */
function zakazka(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiVzoru()): Rozpocet {
  const r = rozpocet03(null, miestnosti)
  return aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'zdravotechnika', konfig }, idVyskytov('z'), { ceny: snimka03() }))
}

function kontext(): KontextSpustenia {
  return { cenniky: {}, zostavy: {}, archivovane: new Set(), definicie: DEFINICIE, aktivneDefinicie: AKTIVNE, cenyDefinicii: { zdravotechnika: snimka03() }, bezneVymery: [], noveId: idVyskytov('s') }
}

const ZO_ZAKAZKY = { cenniky: {}, predvolene: {}, definicie: DEFINICIE }

/** Iný byt: bez WC, kuchyňa s oknom, dve izby s oknom a jedna bez, kúpeľňa (značky ako šablóny, iné kódy). */
const INY_BYT: Miestnost[] = [
  { kod: 'b1', nazov: 'Kuchyňa', poradie: 1, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { kod: 'b2', nazov: 'Izba', poradie: 2, dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { kod: 'b3', nazov: 'Šatník', poradie: 3, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['izba'] },
  { kod: 'b4', nazov: 'Kúpeľňa', poradie: 4, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { kod: 'b5', nazov: 'Spálňa', poradie: 5, dlzka: '4', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

const vyskytyKroku = (kroky: KrokSkriptu[]) => (kroky.find((x) => x.druh === 'rychlyStart') as Extract<KrokSkriptu, { druh: 'rychlyStart' }>).start
const rozm = (r: Rozpocet, id: string) => r.moduly[0]!.konfig!.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)

describe('Uložiť zákazku ako skript – veci podľa značiek a okien', () => {
  it('Kompletná zdravotechnika: predvolené miesta a návrh radiátorov – bez kódov miestností, nič nezahrnuté', () => {
    const ka: KontextAkcie = { definicia: DEF, miestnosti: miestnostiVzoru(), vypocet: V, noveId: idVyskytov('k') }
    const r = zakazka(rychlyStart(ka, prazdnyKonfig03(), 'kompletna'))
    const s = skriptZoZakazky(r, ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    const start = vyskytyKroku(s.kroky)
    expect(start).toEqual({
      druh: 'vyskyty',
      vyskyty: expect.arrayContaining([
        { dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: null },
        { dlazdica: 'umyvadlo', miestnosti: null, parametre: { bat: 'stoj' }, mnozstvo: null },
        { dlazdica: 'radiator', miestnosti: null, parametre: { co: 'vymena', typ: 'd21' }, mnozstvo: { druh: 'navrh' } },
        { dlazdica: 'drez', miestnosti: null, parametre: {}, mnozstvo: null },
      ]),
    })
    expect(JSON.stringify(start)).not.toMatch(/"m\d"/)
    // skript v inom byte: kusy podľa značiek a okien tej zákazky; jedna dávka prejde strážcom
    const ciel = rozpocet03(null, INY_BYT)
    const v = spustiSkript(ciel, s.kroky, kontext())
    const po = aplikuj(ciel, v.operacie)
    expect(chybaStrazcu(ciel, po, DEFINICIE, AKTIVNE)).toBeNull()
    expect(rozm(po, 'wc')).toEqual([{ miestnosti: { b4: '1' }, inde: '0' }]) // bez WC → kúpeľňa (záloha značiek)
    expect(rozm(po, 'radiator')).toEqual([{ miestnosti: { b1: '1', b2: '1', b5: '1' }, inde: '0' }]) // 3 miestnosti s oknom
    expect(rozm(po, 'drez')).toEqual([{ miestnosti: { b1: '1' }, inde: '0' }])
    expect(rozm(po, 'umyvadlo')).toEqual([{ miestnosti: { b4: '1' }, inde: '0' }])
    // 880 + 141,57 + 103,84 + 154 + 55 + 69,74 + 55 + 3 × 352,88 + 55 + 82,50 = 2 655,29
    expect(vypocitajZakazku(po).moduly.zdravotechnika?.predaj.zaokruhlene).toBe('2655.29')
  })

  it('počet na predvolenom mieste, rovnaký počet v miestnostiach so značkou; ďalší výskyt do ďalšieho miesta', () => {
    const r = zakazka(
      konfig03({
        wc: [vec('w1', { m6: 2 })],
        // umývadlo stojankové v kúpeľni, podomietkové vo WC (druhý výskyt ide tam, kde umývadlo ešte nie je)
        umyvadlo: [vec('u1', { m5: 1 }), vec('u2', { m6: 1 }, 0, { parametre: { bat: 'podom' } })],
        // rebríkový radiátor v kúpeľni aj WC (mokré miestnosti)
        rebrik: [vec('e1', { m5: 1, m6: 1 })],
        // radiátor po dvoch vo všetkých izbách (Obývačka – Detská izba, Kúpeľňa a WC tiež majú značku izba)
        radiator: [vec('r1', { m1: 2, m2: 2, m3: 2, m4: 2, m5: 2, m6: 2 })],
      }),
    )
    const s = skriptZoZakazky(r, ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    expect(vyskytyKroku(s.kroky)).toEqual({
      druh: 'vyskyty',
      // poradie dlaždíc ako vo voľbách (kanonický tvar), výskyty jednej veci v ich poradí
      vyskyty: [
        { dlazdica: 'radiator', miestnosti: { druh: 'soZnackou', znacky: ['izba'] }, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '2' } },
        { dlazdica: 'rebrik', miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, parametre: {}, mnozstvo: null },
        { dlazdica: 'umyvadlo', miestnosti: null, parametre: {}, mnozstvo: null },
        { dlazdica: 'umyvadlo', miestnosti: null, parametre: { bat: 'podom' }, mnozstvo: null },
        { dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '2' } },
      ],
      // kolo k22 (A1): skript nesie pole miest (WC 2 ks na predvolenom mieste je presne) – v inej zákazke ostane predvolené miesto
      miesta: [null, null, null, null, null],
    })
    // v inom byte: WC 2 v kúpeľni, umývadlá v kúpeľni (druhé „Inde“ – byt nemá ďalšiu mokrú miestnosť), radiátory v izbách
    const ciel = rozpocet03(null, INY_BYT)
    const po = aplikuj(ciel, spustiSkript(ciel, s.kroky, kontext()).operacie)
    expect(rozm(po, 'wc')).toEqual([{ miestnosti: { b4: '2' }, inde: '0' }])
    expect(rozm(po, 'umyvadlo')).toEqual([
      { miestnosti: { b4: '1' }, inde: '0' },
      { miestnosti: {}, inde: '1' },
    ])
    expect(rozm(po, 'rebrik')).toEqual([{ miestnosti: { b4: '1' }, inde: '0' }])
    expect(rozm(po, 'radiator')).toEqual([{ miestnosti: { b1: '2', b2: '2', b3: '2', b4: '2', b5: '2' }, inde: '0' }])
  })

  it('kus „Inde“ pri zákazke s miestnosťami a rôzne počty: predvolené miesto s celkovým počtom, ručná úprava', () => {
    const r = zakazka(konfig03({ wc: [vec('w1', { m6: 1 }, 1)], radiator: [vec('r1', { m1: 2, m3: 1 })] }))
    const s = skriptZoZakazky(r, ZO_ZAKAZKY)
    expect(vyskytyKroku(s.kroky)).toEqual({
      druh: 'vyskyty',
      vyskyty: [
        { dlazdica: 'radiator', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '3' } },
        { dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '2' } },
      ],
      // kolo k22 (A1): rôzne počty a kus „Inde“ skript nesie po miestnostiach (názov a druh miestnosti)
      miesta: [
        { miestnosti: [{ nazov: 'Obývačka', znacky: ['izba', 'obyvacka'], kusy: '2' }, { nazov: 'Spálňa', znacky: ['izba'], kusy: '1' }], inde: '0' },
        { miestnosti: [{ nazov: 'WC', znacky: ['mokra', 'izba', 'wc'], kusy: '1' }], inde: '1' },
      ],
    })
    // v tej istej zákazke ich skript zopakuje presne – nie sú ručnou úpravou, veta povie, že kusy nesie po miestnostiach
    expect(s.nezahrnute).toEqual([{ modul: 'zdravotechnika', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, miestaVeci: 2 }])
    // zákazka bez miestností: kusy „Inde“ = predvolené miesto (presne)
    const bez = skriptZoZakazky(zakazka(konfig03({ wc: [vec('w1', {}, 3)] }), []), ZO_ZAKAZKY)
    expect(vyskytyKroku(bez.kroky)).toEqual({ druh: 'vyskyty', vyskyty: [{ dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '3' } }], miesta: [null] })
    expect(bez.nezahrnute).toEqual([])
  })
})

describe('Uložiť ako skript – nabudúce bez AI (návrh AI s vecami)', () => {
  const ka = (): KontextAkcie => ({ definicia: DEF, miestnosti: miestnostiVzoru(), vypocet: V, noveId: idVyskytov('a') })
  const navrh = (r: Rozpocet, prace: Parameters<typeof pridajPrace>[2]) => {
    const konfig = pridajPrace(ka(), r.moduly[0]!.konfig ?? prazdnyKonfig03(), prace).konfig
    return operacieKonfiguratora(r, DEFINICIE, { modul: 'zdravotechnika', konfig }, idVyskytov('o'), { ceny: snimka03() })
  }

  it('bez straty (predvolené miesto, návrh) → krok rýchly štart s výskytmi vecí; v inom byte podľa okien', () => {
    const r = zakazka(prazdnyKonfig03())
    const ops = navrh(r, [{ dlazdica: 'wc' }, { dlazdica: 'radiator', miestnosti: 'navrh', volby: { co: 'zlozit' } }])
    const kroky = krokyZOperacii(ops, { rozpocet: r, definicie: DEFINICIE })
    expect(kroky).toEqual([
      {
        druh: 'rychlyStart',
        modul: 'zdravotechnika',
        nazov: 'Zdravotechnika',
        start: {
          druh: 'vyskyty',
          vyskyty: [
            { dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: null },
            { dlazdica: 'radiator', miestnosti: null, parametre: { co: 'zlozit', typ: 'd21' }, mnozstvo: { druh: 'navrh' } },
          ],
        },
      },
    ])
    const ciel = rozpocet03(null, INY_BYT)
    const po = aplikuj(ciel, spustiSkript(ciel, kroky as KrokSkriptu[], kontext()).operacie)
    expect(rozm(po, 'radiator')).toEqual([{ miestnosti: { b1: '1', b2: '1', b5: '1' }, inde: '0' }])
  })

  it('so stratou → bez tlačidla: konkrétne miestnosti s rôznym počtom, kusy do existujúcej veci', () => {
    const r = zakazka(konfig03({ wc: [vec('w1', { m6: 1 })] }))
    // miestnosti, ktoré vymedzí jedna značka (mokré), skript povie bez kódov; Obývačka + Spálňa + Kúpeľňa nie
    expect(krokyZOperacii(navrh(r, [{ dlazdica: 'radiator', miestnosti: ['Kúpeľňa', 'WC'] }]), { rozpocet: r, definicie: DEFINICIE })).not.toBeNull()
    expect(krokyZOperacii(navrh(r, [{ dlazdica: 'radiator', miestnosti: ['Obývačka', 'Spálňa', 'Kúpeľňa'] }]), { rozpocet: r, definicie: DEFINICIE })).toBeNull()
    expect(krokyZOperacii(navrh(r, [{ dlazdica: 'wc', miestnosti: ['Kúpeľňa'] }]), { rozpocet: r, definicie: DEFINICIE })).toBeNull()
    const iba = zakazka(prazdnyKonfig03())
    // 2 kusy v obývačke a 1 v spálni sa značkami povedať nedajú
    const ops = navrh(iba, [
      { dlazdica: 'radiator', miestnosti: ['Obývačka'], kusy: '2' },
      { dlazdica: 'radiator', miestnosti: ['Spálňa'] },
    ])
    expect(krokyZOperacii(ops, { rozpocet: iba, definicie: DEFINICIE })).toBeNull()
  })
})

describe('bez zmeny kódu: paleta, zvyklosti a súvislosti s vecami 03', () => {
  const ka = (): KontextAkcie => ({ definicia: DEF, miestnosti: miestnostiVzoru(), vypocet: V, noveId: idVyskytov('b') })
  const kompletna = () => zakazka(rychlyStart(ka(), prazdnyKonfig03(), 'kompletna'))

  it('paleta Ctrl K: veci sú bežné dlaždice (krok, druh „Dlaždica · Zdravotechnika“)', () => {
    const p = dlazdiceVPalete(kompletna(), { definicie: DEFINICIE, aktivne: AKTIVNE })
    expect(p.map((x) => x.nazov)).toEqual(expect.arrayContaining(['WC závesné', 'Umývadlo', 'Radiátor', 'Nové rozvody vody a kanalizácie']))
    expect(p.find((x) => x.nazov === 'Radiátor')).toMatchObject({ druh: 'Dlaždica · Zdravotechnika', kluceHladania: 'Kúrenie', ciel: { href: '/modul/zdravotechnika?krok=4' } })
  })

  it('zvyklosti: generované riadky 03 sa nerátajú (rovnaké ručné položky by skript navrhli)', () => {
    const r = kompletna()
    const m = r.moduly[0]!
    const ponuky = (generovana: boolean): PonukaNaRozbor[] =>
      [1, 2, 3].map((i) => ({
        zakazkaId: `z${i}`,
        cislo: `2026-00${i}`,
        nazov: `Byt ${i}`,
        moduly: [{ kod: m.kod, zapnuty: true, prirazka: m.prirazka, poznamky: [], termin: m.termin, platby: [], polozky: m.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, predmet: p.predmet, mnozstvo: p.mnozstvo, vazba: null, vazbaPrerusena: false, generovana })) }],
      }))
    const cennik = new Map(m.polozky.flatMap((p) => (p.katalogPolozkaId ? [[p.katalogPolozkaId, { nazov: p.predmet, modulKod: m.kod }] as const] : [])))
    const k = { predvolene: {}, nazvyKonfiguratorov: { zdravotechnika: 'Zdravotechnika' }, cennik, prikazy: [] }
    expect(m.polozky.length).toBe(28)
    expect(rozborZvyklosti(ponuky(true), k)).toEqual([])
    expect(rozborZvyklosti(ponuky(false), k).map((n) => n.druh)).toContain('skript')
  })

  it('kontrola súvislostí: pre Zdravotechniku nie je žiadne pravidlo – nič neponúkne', () => {
    expect(vyhodnotSuvislosti(kompletna(), 'zdravotechnika')).toEqual([])
  })
})
