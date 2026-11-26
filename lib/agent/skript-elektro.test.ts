/**
 * Skripty a mriežka 04 Elektroinštalácia (kolo k15 B3, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1 bod 4):
 * „Uložiť zákazku ako skript“ – rozmiestnenie, ktoré je presne zvyčajné počty (všetky miestnosti, alebo miestnosti
 * vymedzené značkami), ide ako výskyt štartu „podľa zvyčajných počtov“; prázdne stĺpce sa vynechajú; ručne upravené
 * počty a čísla na kus = zvyčajné počty a veta pod prehľadom; skript pustený v zákazke s inými miestnosťami
 * rozmiestni kusy podľa jej značiek. „Uložiť ako skript – nabudúce bez AI“ pri návrhu so zvyčajnými počtami.
 */
import { describe, expect, it } from 'vitest'

import { vetaNezahrnutych } from '@/components/agent/UlozenieSkriptu'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavCisloSucasti, rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { chybaStrazcu } from '@/lib/konfigurator/dynamicky/overenie'
import { pridajPrace } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { DEFINICIA_04_ID, definicia04, konfig04, miestnostiSablony04, prazdnyKonfig04, rozpocet04, snimka04, vec04 } from '@/lib/testy/elektroinstalacia'

import type { KrokSkriptu } from './kroky'
import { spustiSkript, type KontextSpustenia } from './spustenie'
import { krokyZOperacii, skriptZoZakazky } from './zo-zakazky'

const DEF = definicia04()
const DEFINICIE = { [DEFINICIA_04_ID]: DEF }
const AKTIVNE = { elektroinstalacia: DEFINICIA_04_ID }
const ZO_ZAKAZKY = { cenniky: {}, predvolene: {}, definicie: DEFINICIE }
const ka = (miestnosti: Miestnost[] = miestnostiSablony04()): KontextAkcie => ({ definicia: DEF, miestnosti, vypocet: V, noveId: idVyskytov('k') })

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

/** Zákazka 04 so zosúladenými riadkami volieb `konfig`. */
function zakazka(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiSablony04()): Rozpocet {
  const r = rozpocet04(null, miestnosti)
  return aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'elektroinstalacia', konfig }, idVyskytov('z'), { ceny: snimka04() }))
}

function kontext(): KontextSpustenia {
  return { cenniky: {}, zostavy: {}, archivovane: new Set(), definicie: DEFINICIE, aktivneDefinicie: AKTIVNE, cenyDefinicii: { elektroinstalacia: snimka04() }, bezneVymery: [], noveId: idVyskytov('s') }
}

/** Iný byt: kuchyňa, dve izby, kúpeľňa, chodba – značky ako šablóny, iné kódy a iný počet miestností. */
const INY_BYT: Miestnost[] = [
  { kod: 'b1', nazov: 'Kuchyňa', poradie: 1, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { kod: 'b2', nazov: 'Izba', poradie: 2, dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { kod: 'b3', nazov: 'Kúpeľňa', poradie: 3, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { kod: 'b4', nazov: 'Chodba', poradie: 4, dlzka: '3', sirka: '1', vyska: null, dvere: 3, okna: 0, znacky: ['chodba'] },
  { kod: 'b5', nazov: 'Pracovňa', poradie: 5, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

const start = (kroky: KrokSkriptu[]) => (kroky.find((x) => x.druh === 'rychlyStart') as Extract<KrokSkriptu, { druh: 'rychlyStart' }>).start
const vyskytyStartu = (kroky: KrokSkriptu[]) => {
  const s = start(kroky)
  return s.druh === 'vyskyty' ? s.vyskyty : []
}
const rozm = (r: Rozpocet, id: string) => r.moduly[0]!.konfig!.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)

describe('Uložiť zákazku ako skript – zvyčajné počty v mriežke', () => {
  it('Kompletná: veci mriežky „podľa zvyčajných počtov“ bez kódov; v inom byte kusy podľa jeho značiek, strážca dávku prijme', () => {
    const r = zakazka(rychlyStart(ka(), prazdnyKonfig04(), 'kompletna'))
    const s = skriptZoZakazky(r, ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    const v = vyskytyStartu(s.kroky)
    for (const id of ['zasuvky', 'vypinace', 'svetla', 'internet']) {
      expect(v.find((x) => x.dlazdica === id), id).toMatchObject({ miestnosti: null, mnozstvo: { druh: 'zvycajne' } })
    }
    expect(JSON.stringify(v)).not.toMatch(/"m\d"/)
    const ciel = rozpocet04(null, INY_BYT)
    const po = aplikuj(ciel, spustiSkript(ciel, s.kroky, kontext()).operacie)
    expect(chybaStrazcu(ciel, po, DEFINICIE, AKTIVNE)).toBeNull()
    // kuchyňa 7, izby 4, kúpeľňa 2, chodba 2 – zvyčajné počty tohto bytu
    expect(rozm(po, 'zasuvky')).toEqual([{ miestnosti: { b1: '7', b2: '4', b3: '2', b4: '2', b5: '4' }, inde: '0' }])
    expect(rozm(po, 'internet')).toEqual([{ miestnosti: { b2: '1', b5: '1' }, inde: '0' }])
    expect(vypocitajZakazku(po).moduly.elektroinstalacia?.predaj.zaokruhlene).not.toBe('0.00')
  })

  it('Kuchyňa: miestnosti vymedzené značkou → výber so zvyčajnými počtami; doska na predvolené miesto', () => {
    const r = zakazka(rychlyStart(ka(), prazdnyKonfig04(), 'kuchyna'))
    const s = skriptZoZakazky(r, ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    const v = vyskytyStartu(s.kroky)
    expect(v.find((x) => x.dlazdica === 'zasuvky')).toMatchObject({ miestnosti: { druh: 'soZnackou', znacky: ['kuchyna'] }, mnozstvo: { druh: 'zvycajne' } })
    expect(v.find((x) => x.dlazdica === 'doska')).toMatchObject({ miestnosti: null, mnozstvo: null })
    const ciel = rozpocet04(null, INY_BYT)
    const po = aplikuj(ciel, spustiSkript(ciel, s.kroky, kontext()).operacie)
    expect(rozm(po, 'zasuvky')).toEqual([{ miestnosti: { b1: '7' }, inde: '0' }])
    expect(rozm(po, 'doska')).toEqual([{ miestnosti: { b1: '1' }, inde: '0' }])
  })

  it('prázdne stĺpce sa vynechajú; rovnaký počet v miestnostiach so značkou ostáva presný (k14)', () => {
    const r = zakazka(konfig04({ zasuvky: [vec04('z', { m1: 2, m2: 2, m3: 2, m4: 2, m5: 2, m6: 2 })], vypinace: [vec04('p', {})], svetla: [vec04('s1', { m2: 3 }), vec04('s2', {})] }))
    const s = skriptZoZakazky(r, ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    expect(vyskytyStartu(s.kroky).map((x) => [x.dlazdica, x.miestnosti, x.mnozstvo])).toEqual([
      ['svetla', { druh: 'soZnackou', znacky: ['kuchyna'] }, { druh: 'zvycajne' }],
      ['zasuvky', { druh: 'soZnackou', znacky: ['izba'] }, { druh: 'pevne', hodnota: '2' }],
    ])
  })

  it('ručne upravené počty a počet na kus: zvyčajné počty a veta „skript ho nezopakuje presne“ rečou mriežky', () => {
    const kompletna = rychlyStart(ka(), prazdnyKonfig04(), 'kompletna')
    const z = kompletna.dlazdice.zasuvky!.vyskyty[0]!
    // Kuchyňa 9 namiesto 7
    const rucne = { ...kompletna, dlazdice: { ...kompletna.dlazdice, zasuvky: { zapnuta: true, vyskyty: [{ ...z, rozmiestnenie: { miestnosti: { ...z.rozmiestnenie!.miestnosti, m2: '9' }, inde: '0' } }] } } }
    const s = skriptZoZakazky(zakazka(rucne), ZO_ZAKAZKY)
    expect(vyskytyStartu(s.kroky).find((x) => x.dlazdica === 'zasuvky')).toMatchObject({ miestnosti: null, mnozstvo: { druh: 'zvycajne' } })
    expect(s.nezahrnute).toEqual([{ modul: 'elektroinstalacia', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 1, upravyZvycajne: 1 }])
    expect(vetaNezahrnutych(s.nezahrnute, () => 'Elektroinštalácia')?.replace(/ /g, ' ')).toBe(
      'Do skriptu sa nedostanú ručné úpravy pri 1 veci v mriežke (upravené počty v miestnostiach, počty na kus alebo prepnuté riadky – skript dá zvyčajné počty a predvolené hodnoty).',
    )
    // „5 m na kus“ pri zásuvkách (rozmiestnenie presne zvyčajné) a deliteľ ističov rozvádzača (práca, nie vec)
    let c = nastavCisloSucasti(ka(), kompletna, 'zasuvky', z.id, 'kabel', '5')
    c = nastavCisloSucasti(ka(), c, 'rozvadzac', c.dlazdice.rozvadzac!.vyskyty[0]!.id, 'b16', '5')
    const n = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY).nezahrnute
    expect(n).toEqual([{ modul: 'elektroinstalacia', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 2, upravyZvycajne: 1 }])
    expect(vetaNezahrnutych(n, () => 'Elektroinštalácia')?.replace(/\u00a0/g, ' ')).toMatch(/^Do skriptu sa nedostanú ručné úpravy pri 1 práci \(.*\) a ručné úpravy pri 1 veci v mriežke/)
  })
})

describe('Uložiť ako skript – nabudúce bez AI (návrh s mriežkou)', () => {
  const navrh = (pred: KonfigModulu, prace: Parameters<typeof pridajPrace>[2]) => {
    const r = zakazka(pred)
    const konfig = pridajPrace(ka(), r.moduly[0]!.konfig ?? prazdnyKonfig04(), prace).konfig
    return { r, operacie: operacieKonfiguratora(r, DEFINICIE, { modul: 'elektroinstalacia', konfig }, idVyskytov('a'), { ceny: snimka04() }) }
  }

  it('nová vec so zvyčajnými počtami a nová vec do kuchyne (5 – nie zvyčajný počet): kroky bez straty', () => {
    const { r, operacie } = navrh(prazdnyKonfig04(), [
      { dlazdica: 'zasuvky', miestnosti: 'zvycajne' },
      { dlazdica: 'svetla', miestnosti: ['m2'], kusy: '5' },
    ])
    const kroky = krokyZOperacii(operacie, { rozpocet: r, definicie: DEFINICIE })
    expect(kroky).not.toBeNull()
    expect(vyskytyStartu(kroky ?? []).map((x) => [x.dlazdica, x.miestnosti, x.mnozstvo])).toEqual([
      ['zasuvky', null, { druh: 'zvycajne' }],
      ['svetla', { druh: 'soZnackou', znacky: ['kuchyna'] }, { druh: 'pevne', hodnota: '5' }],
    ])
  })

  it('cieľový počet v existujúcom stĺpci (Kuchyňa 7 → 8) sa skriptom nezopakuje – tlačidlo nie je', () => {
    const { r, operacie } = navrh(rychlyStart(ka(), prazdnyKonfig04(), 'kompletna'), [{ dlazdica: 'zasuvky', miestnosti: ['m2'], kusy: '8' }])
    expect(krokyZOperacii(operacie, { rozpocet: r, definicie: DEFINICIE })).toBeNull()
  })
})
