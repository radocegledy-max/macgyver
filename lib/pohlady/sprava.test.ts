import { describe, expect, it } from 'vitest'
import { ROLY } from '@/lib/auth/role'
import { NB } from '@/lib/kalkulacia/format'
import {
  klucZCesty,
  obrazovkaSpravy,
  obrazovkySpravy,
  OBRAZOVKY_SPRAVY,
  polozkySpravyVPalete,
  prvaObrazovkaSpravy,
  skupinySpravy,
  smieVidietSpravu,
  STARE_ADRESY_SPRAVY,
  textPoctuPouzivatelov,
  trasaSkriptu,
  trasaZalozkyAgenta,
  ZALOZKY_AGENTA,
  zalozkaAgentaZAdresy,
  trasaKonfiguratora,
  trasaSpravy,
  vidiSpravu,
} from './sprava'

describe('zoznam obrazoviek Správy', () => {
  it('jedinečné kľúče a štítky, trasa /sprava/<kluc>, každá obrazovka vidí aspoň Admin', () => {
    expect(new Set(OBRAZOVKY_SPRAVY.map((o) => o.kluc)).size).toBe(OBRAZOVKY_SPRAVY.length)
    expect(new Set(OBRAZOVKY_SPRAVY.map((o) => o.tag)).size).toBe(OBRAZOVKY_SPRAVY.length)
    for (const o of OBRAZOVKY_SPRAVY) {
      expect(o.kluc).toMatch(/^[a-z0-9-]+$/)
      expect(o.vidia).toContain('admin')
      expect(o.popis.length).toBeGreaterThan(20)
      expect(o.popis.endsWith('.')).toBe(true)
      expect(o.tag.length).toBeLessThanOrEqual(3)
    }
    expect(trasaSpravy('firma')).toBe('/sprava/firma')
    expect(obrazovkaSpravy('pouzivatelia').nazov).toBe('Používatelia')
    expect(obrazovkaSpravy('cennik').nazov).toBe('Položky a ceny')
    expect(obrazovkaSpravy('ciselniky').nazov).toBe('Jednotky a miestnosti')
  })

  it('menu v troch skupinách v poradí Konceptu 3 §4.7', () => {
    expect(skupinySpravy('admin').map((s) => [s.nazov, s.obrazovky.map((o) => o.nazov)])).toEqual([
      ['Cenník', ['Položky a ceny', 'Dodávatelia', 'Ceny a prirážky']],
      ['Konfigurátory', ['Konfigurátory', 'Jednotky a miestnosti', 'Harmonogram a profesie', 'Diktátor']],
      ['Firma', ['Firmy a ponuka', 'Používatelia', 'Agent', 'História zmien']],
    ])
    expect(skupinySpravy('rozpoctar').map((s) => [s.nazov, s.obrazovky.map((o) => o.kluc)])).toEqual([
      ['Cenník', ['cennik', 'dodavatelia']],
      ['Konfigurátory', ['ciselniky', 'harmonogram', 'diktator']],
    ])
    expect(skupinySpravy('citatel')).toEqual([])
    expect(prvaObrazovkaSpravy('admin')).toBe('cennik')
    expect(prvaObrazovkaSpravy('rozpoctar')).toBe('cennik')
    expect(prvaObrazovkaSpravy('citatel')).toBeNull()
  })

  it('Admin vidí všetko; Rozpočtár iba cenník, dodávateľov, jednotky, harmonogram a Diktátor (na čítanie); Len na čítanie Správu nevidí', () => {
    expect(obrazovkySpravy('admin').map((o) => o.kluc)).toEqual([
      'cennik',
      'dodavatelia',
      'ceny',
      'konfiguratory',
      'ciselniky',
      'harmonogram',
      'diktator',
      'firma',
      'pouzivatelia',
      'agent',
      'historia',
    ])
    expect(obrazovkySpravy('rozpoctar').map((o) => o.kluc)).toEqual(['cennik', 'dodavatelia', 'ciselniky', 'harmonogram', 'diktator'])
    expect(obrazovkySpravy('citatel')).toEqual([])
    expect(vidiSpravu('admin')).toBe(true)
    expect(vidiSpravu('rozpoctar')).toBe(true)
    expect(vidiSpravu('citatel')).toBe(false)
    expect(smieVidietSpravu('agent', 'admin')).toBe(true)
    expect(smieVidietSpravu('agent', 'rozpoctar')).toBe(false)
    expect(smieVidietSpravu('agent', 'citatel')).toBe(false)
    expect(smieVidietSpravu('cennik', 'rozpoctar')).toBe(true)
    expect(smieVidietSpravu('cennik', 'citatel')).toBe(false)
    expect(smieVidietSpravu('ciselniky', 'rozpoctar')).toBe(true)
    expect(smieVidietSpravu('harmonogram', 'rozpoctar')).toBe(true)
    expect(smieVidietSpravu('diktator', 'rozpoctar')).toBe(true)
    expect(smieVidietSpravu('konfiguratory', 'rozpoctar')).toBe(false)
    expect(smieVidietSpravu('historia', 'rozpoctar')).toBe(false)
    expect(smieVidietSpravu('dodavatelia', 'citatel')).toBe(false)
    for (const rola of ROLY) expect(vidiSpravu(rola)).toBe(obrazovkySpravy(rola).length > 0)
  })

  it('aktívna obrazovka podľa cesty (aj podstránky), úvod a iné cesty nič', () => {
    expect(klucZCesty('/sprava/firma')).toBe('firma')
    expect(klucZCesty('/sprava/pouzivatelia/novy')).toBe('pouzivatelia')
    expect(klucZCesty('/sprava')).toBeNull()
    expect(klucZCesty('/sprava/firmaX')).toBeNull()
    expect(klucZCesty('/sprava/konfiguratory/stavba-praca')).toBe('konfiguratory')
    expect(klucZCesty('/sprava/harmonogram')).toBe('harmonogram')
    expect(klucZCesty('/sprava/diktator')).toBe('diktator')
    expect(trasaKonfiguratora('dvere')).toBe('/sprava/konfiguratory/dvere')
    expect(klucZCesty('/zakazky')).toBeNull()
    expect(klucZCesty('/sprava/agent/novy')).toBe('agent')
  })

  it('Agent: záložky v adrese (bez parametra Skripty), detail skriptu a stará adresa AI', () => {
    expect(ZALOZKY_AGENTA.map((z) => z.nazov)).toEqual(['Skripty', 'Zvyklosti', 'AI a kredit'])
    expect(zalozkaAgentaZAdresy(undefined)).toBe('skripty')
    expect(zalozkaAgentaZAdresy('zvyklosti')).toBe('zvyklosti')
    expect(zalozkaAgentaZAdresy(['ai', 'skripty'])).toBe('ai')
    expect(zalozkaAgentaZAdresy('nieco')).toBe('skripty')
    expect(trasaZalozkyAgenta('skripty')).toBe('/sprava/agent')
    expect(trasaZalozkyAgenta('ai')).toBe('/sprava/agent?zalozka=ai')
    expect(trasaSkriptu('novy')).toBe('/sprava/agent/novy')
    expect(STARE_ADRESY_SPRAVY.ai).toBe('/sprava/agent?zalozka=ai')
    expect(obrazovkaSpravy('agent').popis).toBe('Skripty firmy, návrhy zo zvyklostí, AI a kredit.')
  })

  it('paleta: obrazovky Správy podľa roly po skupinách menu, až pri hľadaní', () => {
    const p = polozkySpravyVPalete('admin')
    expect(p.map((x) => [x.tag, x.nazov, x.druh, x.odZnakov, 'href' in x.ciel ? x.ciel.href : ''])).toEqual([
      ['C', 'Položky a ceny', 'Správa · Cenník', 1, '/sprava/cennik'],
      ['D', 'Dodávatelia', 'Správa · Cenník', 1, '/sprava/dodavatelia'],
      ['%', 'Ceny a prirážky', 'Správa · Cenník', 1, '/sprava/ceny'],
      ['K', 'Konfigurátory', 'Správa · Konfigurátory', 1, '/sprava/konfiguratory'],
      ['#', 'Jednotky a miestnosti', 'Správa · Konfigurátory', 1, '/sprava/ciselniky'],
      ['HR', 'Harmonogram a profesie', 'Správa · Konfigurátory', 1, '/sprava/harmonogram'],
      ['DI', 'Diktátor', 'Správa · Konfigurátory', 1, '/sprava/diktator'],
      ['F', 'Firmy a ponuka', 'Správa · Firma', 1, '/sprava/firma'],
      ['@', 'Používatelia', 'Správa · Firma', 1, '/sprava/pouzivatelia'],
      ['AG', 'Agent', 'Správa · Firma', 1, '/sprava/agent'],
      ['H', 'História zmien', 'Správa · Firma', 1, '/sprava/historia'],
      ['SK', 'Skripty', 'Správa · Agent', 2, '/sprava/agent'],
      ['ZV', 'Zvyklosti', 'Správa · Agent', 2, '/sprava/agent?zalozka=zvyklosti'],
      ['AI', 'AI a kredit', 'Správa · Agent', 2, '/sprava/agent?zalozka=ai'],
    ])
    expect(polozkySpravyVPalete('rozpoctar').map((x) => x.nazov)).toEqual([
      'Položky a ceny',
      'Dodávatelia',
      'Jednotky a miestnosti',
      'Harmonogram a profesie',
      'Diktátor',
    ])
    expect(polozkySpravyVPalete('citatel')).toEqual([])
  })
})

/** plural() dáva medzi číslo a slovo pevnú medzeru */
const t = (x: string) => x.replaceAll(NB, ' ')

describe('texty Správy', () => {
  it('používatelia so skloňovaním a deaktivovanými', () => {
    expect(t(textPoctuPouzivatelov([{ aktivny: true }]))).toBe('1 používateľ')
    expect(t(textPoctuPouzivatelov([{ aktivny: true }, { aktivny: true }, { aktivny: false }]))).toBe('3 používatelia · 1 deaktivovaný')
    expect(t(textPoctuPouzivatelov(Array.from({ length: 5 }, (_, i) => ({ aktivny: i > 1 }))))).toBe('5 používateľov · 2 deaktivovaní')
  })
})
