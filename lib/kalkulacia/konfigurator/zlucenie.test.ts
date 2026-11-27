/**
 * Zlúčené riadky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4, §3.7 bod 4): kľúč `k-<uuid>:<slug sekcie>` stabilný
 * pri pridaní / odobratí veci (aj skupina s jednou časťou), rôzne ceny = dve skupiny, slug a kolízia „-2“, riadky bez
 * položky a vlastné položky sa nezlučujú, `castiRiadkov` = pôvodné časti a Σ častí = zlúčený riadok.
 */
import { describe, expect, it } from 'vitest'
import { definicia04, idKatalogu04, konfig04, PRIRAZKA_04, vec04, vstup04 } from '@/lib/testy/elektroinstalacia'
import { vypocitajModul } from '../modul'
import { generujModul } from './generuj'
import { modulZGenerovania } from './odhad'
import type { GenerovanyRiadok, KonfigModulu } from './typy'
import { castiRiadkov, klucZluceneho, slugSekcie, zlucRiadky } from './zlucenie'

const U = '00000000-0000-4000-8004-0000000000aa'
const riadok = (x: Partial<GenerovanyRiadok>): GenerovanyRiadok => ({
  konfigKluc: 'v:s',
  sekcia: 'Sekcia',
  krok: 'k',
  dlazdica: 'd',
  vyskyt: 'v',
  sucast: 's',
  predmet: 'Predmet',
  mj: 'ks',
  mnozstvo: '1',
  rezim: 'inherit',
  nakupMj: '1',
  pevnaCena: null,
  cennikovaCena: null,
  rabat: null,
  katalogPolozkaId: U,
  vzorka: null,
  ...x,
})
const konfig = (x: Partial<KonfigModulu> = {}): Pick<KonfigModulu, 'vlastneDlazdice' | 'ceny'> => ({ vlastneDlazdice: [], ceny: {}, ...x })
const gen = (k: KonfigModulu) => generujModul(vstup04(k))

describe('slug sekcie a kľúč zlúčeného riadku', () => {
  it('bez diakritiky, malé písmená, nealfanumerické → „-“, najviac 60 znakov aj s príponou; prázdna = „sekcia“', () => {
    expect(slugSekcie('Zásuvky a vypínače')).toBe('zasuvky-a-vypinace')
    expect(slugSekcie('Montáž svietidiel a pripojenie iných spotrebičov')).toBe('montaz-svietidiel-a-pripojenie-inych-spotrebicov')
    expect(slugSekcie('  „Rozvádzač“ / 2.  ')).toBe('rozvadzac-2')
    expect(slugSekcie('')).toBe('sekcia')
    expect(slugSekcie('–')).toBe('sekcia')
    const dlha = 'a'.repeat(58) + ' b c'
    expect(slugSekcie(dlha)).toBe('a'.repeat(58) + '-b')
    expect(slugSekcie(dlha, '-2')).toBe('a'.repeat(58) + '-2')
    expect(slugSekcie('a'.repeat(59) + ' b')).toBe('a'.repeat(59))
    expect(klucZluceneho(U, 'Rozvádzač')).toBe(`k-${U}:rozvadzac`)
    expect(klucZluceneho(U, 'Rozvádzač', '-3')).toBe(`k-${U}:rozvadzac-3`)
    expect(klucZluceneho(U, 'Rozvádzač')).toMatch(/^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,60}$/)
  })
})

describe('zlucRiadky', () => {
  it('rovnaká položka, sekcia a cena = jeden riadok na mieste prvej časti; predmet zo snímky, množstvo súčet, zloženie', () => {
    const a = riadok({ konfigKluc: 'z:krabica', vyskyt: 'z', dlazdica: 'zasuvky', sucast: 'krabica', mnozstvo: '25' })
    const b = riadok({ konfigKluc: 'z:pristroj', vyskyt: 'z', sucast: 'pristroj', katalogPolozkaId: null })
    const c = riadok({ konfigKluc: 'v:krabica', vyskyt: 'v', dlazdica: 'vypinace', sucast: 'krabica', mnozstvo: '12.5' })
    const out = zlucRiadky([a, b, c], konfig({ ceny: { [U]: { nakupMj: '1', cennikovaCena: null, rabat: null, platnostOd: null, priklad: false, nazov: 'krabičky univerzálne' } } }))
    expect(out.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo])).toEqual([
      [`k-${U}:sekcia`, 'krabičky univerzálne', '37.5'],
      ['z:pristroj', 'Predmet', '1'],
    ])
    expect(out[0]).toMatchObject({ vyskyt: 'z', dlazdica: 'zasuvky', sucast: 'krabica' })
    expect(out[0]?.zlozenie).toEqual([
      { kluc: 'z:krabica', vyskyt: 'z', dlazdica: 'zasuvky', krok: 'k', sucast: 'krabica', mnozstvo: '25' },
      { kluc: 'v:krabica', vyskyt: 'v', dlazdica: 'vypinace', krok: 'k', sucast: 'krabica', mnozstvo: '12.5' },
    ])
    // predmet bez názvu v snímke = predmet prvej časti
    expect(zlucRiadky([a], konfig())[0]?.predmet).toBe('Predmet')
  })

  it('skupina s jednou časťou má zlúčený kľúč; iná cena tej istej položky a sekcie ostane po častiach; iná sekcia = iný kľúč', () => {
    const a = riadok({ konfigKluc: 'a:s' })
    const ina = riadok({ konfigKluc: 'b:s', rezim: 'fixed', pevnaCena: '9' })
    const sekcia = riadok({ konfigKluc: 'c:s', sekcia: 'Iná' })
    expect(zlucRiadky([a, ina, sekcia], konfig()).map((r) => r.konfigKluc)).toEqual([`k-${U}:sekcia`, 'b:s', `k-${U}:ina`])
  })

  it('rovnaký slug dvoch rôznych sekcií tej istej položky dostane „-2“ podľa poradia; vlastná položka zákazky sa nezlučuje', () => {
    const a = riadok({ konfigKluc: 'a:s', sekcia: 'Práce' })
    const b = riadok({ konfigKluc: 'b:s', sekcia: 'prace' })
    const v = riadok({ konfigKluc: 'x:hl', dlazdica: 'x-1' })
    const out = zlucRiadky([a, b, v], konfig({ vlastneDlazdice: [{ id: 'x-1', krok: 'k', nazov: 'V', mj: 'ks', katalog: U, mnozstvo: 'kusy' }] }))
    expect(out.map((r) => r.konfigKluc)).toEqual([`k-${U}:prace`, `k-${U}:prace-2`, 'x:hl'])
  })

  it('castiRiadkov: časti s cenami zlúčeného riadku; bez zlúčenia tie isté riadky; Σ častí = zlúčený riadok (engine)', () => {
    const k = konfig04({ zasuvky: [vec04('z', { m1: 6, m2: 7 })], vypinace: [vec04('v', { m1: 2 })], internet: [vec04('i', { m1: 1 })] })
    const g = gen(k)
    const casti = castiRiadkov(g)
    const krabice = g.riadky.find((r) => r.katalogPolozkaId === idKatalogu04('krabičky univerzálne'))!
    expect(krabice.mnozstvo).toBe('16')
    expect(casti.filter((r) => r.katalogPolozkaId === krabice.katalogPolozkaId).map((r) => [r.konfigKluc, r.mnozstvo, r.zlozenie])).toEqual([
      ['z:krabica', '13', undefined],
      ['v:krabica', '2', undefined],
      ['i:krabica', '1', undefined],
    ])
    const m = vypocitajModul(modulZGenerovania(g, PRIRAZKA_04), { vymery: null, sadzbaDph: '0' })
    const mc = vypocitajModul(modulZGenerovania({ ...g, riadky: casti }, PRIRAZKA_04), { vymery: null, sadzbaDph: '0' })
    expect(mc.predaj.presne).toBe(m.predaj.presne)
    const bez = { riadky: [riadok({})] }
    expect(castiRiadkov(bez)).toEqual(bez.riadky)
  })

  it('kľúč je stabilný pri pridaní a odobratí veci (krabice zásuviek, potom aj vypínačov, potom iba vypínačov)', () => {
    const kluc = (k: KonfigModulu) => gen(k).riadky.find((r) => r.katalogPolozkaId === idKatalogu04('krabičky univerzálne'))?.konfigKluc
    const z = vec04('z', { m1: 1 })
    const v = vec04('v', { m1: 1 })
    const k1 = kluc(konfig04({ zasuvky: [z] }))
    expect(k1).toBe(`k-${idKatalogu04('krabičky univerzálne')}:elektroinstalacny-material`)
    expect(kluc(konfig04({ zasuvky: [z], vypinace: [v] }))).toBe(k1)
    expect(kluc(konfig04({ vypinace: [v] }))).toBe(k1)
    // definícia bez zlučovania = riadky po častiach ako 01 – 03
    expect(generujModul(vstup04(konfig04({ zasuvky: [z] }), undefined, definicia04({ zlucitRiadky: false }))).riadky.map((r) => r.konfigKluc)).toContain('z:krabica')
  })
})
