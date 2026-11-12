import { describe, expect, it } from 'vitest'
import { ROLY } from '@/lib/auth/role'
import { NB } from '@/lib/kalkulacia/format'
import {
  klucZCesty,
  obrazovkaSpravy,
  obrazovkySpravy,
  OBRAZOVKY_SPRAVY,
  polozkySpravyVPalete,
  smieVidietSpravu,
  textPoctuPouzivatelov,
  textStavuAi,
  textUdajovFirmy,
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
      expect(o.tag.length).toBeLessThanOrEqual(3)
    }
    expect(trasaSpravy('firma')).toBe('/sprava/firma')
    expect(obrazovkaSpravy('pouzivatelia').nazov).toBe('Používatelia')
  })

  it('presunuté obrazovky (Používatelia, Firma a ponuka, AI) vidí iba Admin, Cenník aj Rozpočtár; Len na čítanie Správu nevidí', () => {
    expect(obrazovkySpravy('admin').map((o) => o.kluc)).toEqual(['cennik', 'pouzivatelia', 'firma', 'ai'])
    expect(obrazovkySpravy('rozpoctar').map((o) => o.kluc)).toEqual(['cennik'])
    expect(obrazovkySpravy('citatel')).toEqual([])
    expect(vidiSpravu('admin')).toBe(true)
    // Rozpočtár vidí Správu kvôli obrazovke na čítanie (Cenník)
    expect(vidiSpravu('rozpoctar')).toBe(true)
    expect(vidiSpravu('citatel')).toBe(false)
    expect(smieVidietSpravu('ai', 'admin')).toBe(true)
    expect(smieVidietSpravu('ai', 'rozpoctar')).toBe(false)
    expect(smieVidietSpravu('cennik', 'rozpoctar')).toBe(true)
    expect(smieVidietSpravu('cennik', 'citatel')).toBe(false)
    for (const rola of ROLY) expect(vidiSpravu(rola)).toBe(obrazovkySpravy(rola).length > 0)
  })

  it('aktívna obrazovka podľa cesty (aj podstránky), úvod a iné cesty nič', () => {
    expect(klucZCesty('/sprava/firma')).toBe('firma')
    expect(klucZCesty('/sprava/pouzivatelia/novy')).toBe('pouzivatelia')
    expect(klucZCesty('/sprava')).toBeNull()
    expect(klucZCesty('/sprava/firmaX')).toBeNull()
    expect(klucZCesty('/zakazky')).toBeNull()
  })

  it('paleta: obrazovky Správy podľa roly, až pri hľadaní', () => {
    const p = polozkySpravyVPalete('admin')
    expect(p.map((x) => [x.tag, x.nazov, x.druh, x.odZnakov, 'href' in x.ciel ? x.ciel.href : ''])).toEqual([
      ['C', 'Cenník', 'Správa', 1, '/sprava/cennik'],
      ['@', 'Používatelia', 'Správa', 1, '/sprava/pouzivatelia'],
      ['F', 'Firma a ponuka', 'Správa', 1, '/sprava/firma'],
      ['AI', 'AI', 'Správa', 1, '/sprava/ai'],
    ])
    expect(polozkySpravyVPalete('citatel')).toEqual([])
  })
})

/** plural() dáva medzi číslo a slovo pevnú medzeru */
const t = (x: string) => x.replaceAll(NB, ' ')

describe('texty na kartách úvodnej stránky', () => {
  it('používatelia so skloňovaním a deaktivovanými', () => {
    expect(t(textPoctuPouzivatelov([{ aktivny: true }]))).toBe('1 používateľ')
    expect(t(textPoctuPouzivatelov([{ aktivny: true }, { aktivny: true }, { aktivny: false }]))).toBe('3 používatelia · 1 deaktivovaný')
    expect(t(textPoctuPouzivatelov(Array.from({ length: 5 }, (_, i) => ({ aktivny: i > 1 }))))).toBe('5 používateľov · 2 deaktivovaní')
  })

  it('údaje firmy a stav AI', () => {
    expect(t(textUdajovFirmy([]))).toBe('Všetky údaje firmy sú vyplnené')
    expect(t(textUdajovFirmy(['[IČO]']))).toBe('V ponuke chýba 1 údaj firmy')
    expect(t(textUdajovFirmy(['[IČO]', '[DIČ]', '[LOGO FIRMY]']))).toBe('V ponuke chýbajú 3 údaje firmy')
    expect(t(textUdajovFirmy(['a', 'b', 'c', 'd', 'e', 'f']))).toBe('V ponuke chýba 6 údajov firmy')
    expect(t(textStavuAi(true, 0))).toBe('Zapnutá · dnes 0 volaní')
    expect(t(textStavuAi(true, 1))).toBe('Zapnutá · dnes 1 volanie')
    expect(t(textStavuAi(false, 12))).toBe('Vypnutá pre celú aplikáciu')
  })
})
