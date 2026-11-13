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
  textPoctuCiselnikov,
  textPoctuDodavatelov,
  textPoctuKonfiguratorov,
  textPoctuPouzivatelov,
  textPoslednejZmeny,
  textPravidielCien,
  textStavuAi,
  textUdajovFirmy,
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
      ['Konfigurátory', ['Konfigurátory', 'Jednotky a miestnosti']],
      ['Firma', ['Firma a ponuka', 'Používatelia', 'AI', 'História zmien']],
    ])
    expect(skupinySpravy('rozpoctar').map((s) => [s.nazov, s.obrazovky.map((o) => o.kluc)])).toEqual([
      ['Cenník', ['cennik', 'dodavatelia']],
      ['Konfigurátory', ['ciselniky']],
    ])
    expect(skupinySpravy('citatel')).toEqual([])
    expect(prvaObrazovkaSpravy('admin')).toBe('cennik')
    expect(prvaObrazovkaSpravy('rozpoctar')).toBe('cennik')
    expect(prvaObrazovkaSpravy('citatel')).toBeNull()
  })

  it('Admin vidí všetko; Rozpočtár iba cenník, dodávateľov a jednotky (na čítanie); Len na čítanie Správu nevidí', () => {
    expect(obrazovkySpravy('admin').map((o) => o.kluc)).toEqual(['cennik', 'dodavatelia', 'ceny', 'konfiguratory', 'ciselniky', 'firma', 'pouzivatelia', 'ai', 'historia'])
    expect(obrazovkySpravy('rozpoctar').map((o) => o.kluc)).toEqual(['cennik', 'dodavatelia', 'ciselniky'])
    expect(obrazovkySpravy('citatel')).toEqual([])
    expect(vidiSpravu('admin')).toBe(true)
    expect(vidiSpravu('rozpoctar')).toBe(true)
    expect(vidiSpravu('citatel')).toBe(false)
    expect(smieVidietSpravu('ai', 'admin')).toBe(true)
    expect(smieVidietSpravu('ai', 'rozpoctar')).toBe(false)
    expect(smieVidietSpravu('cennik', 'rozpoctar')).toBe(true)
    expect(smieVidietSpravu('cennik', 'citatel')).toBe(false)
    expect(smieVidietSpravu('ciselniky', 'rozpoctar')).toBe(true)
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
    expect(trasaKonfiguratora('dvere')).toBe('/sprava/konfiguratory/dvere')
    expect(klucZCesty('/zakazky')).toBeNull()
  })

  it('paleta: obrazovky Správy podľa roly po skupinách menu, až pri hľadaní', () => {
    const p = polozkySpravyVPalete('admin')
    expect(p.map((x) => [x.tag, x.nazov, x.druh, x.odZnakov, 'href' in x.ciel ? x.ciel.href : ''])).toEqual([
      ['C', 'Položky a ceny', 'Správa · Cenník', 1, '/sprava/cennik'],
      ['D', 'Dodávatelia', 'Správa · Cenník', 1, '/sprava/dodavatelia'],
      ['%', 'Ceny a prirážky', 'Správa · Cenník', 1, '/sprava/ceny'],
      ['K', 'Konfigurátory', 'Správa · Konfigurátory', 1, '/sprava/konfiguratory'],
      ['#', 'Jednotky a miestnosti', 'Správa · Konfigurátory', 1, '/sprava/ciselniky'],
      ['F', 'Firma a ponuka', 'Správa · Firma', 1, '/sprava/firma'],
      ['@', 'Používatelia', 'Správa · Firma', 1, '/sprava/pouzivatelia'],
      ['AI', 'AI', 'Správa · Firma', 1, '/sprava/ai'],
      ['H', 'História zmien', 'Správa · Firma', 1, '/sprava/historia'],
    ])
    expect(polozkySpravyVPalete('rozpoctar').map((x) => x.nazov)).toEqual(['Položky a ceny', 'Dodávatelia', 'Jednotky a miestnosti'])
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

  it('dodávatelia, číselníky, konfigurátory a posledná zmena', () => {
    expect(t(textPoctuDodavatelov([]))).toBe('Zatiaľ žiadny dodávateľ')
    expect(t(textPoctuDodavatelov([{ aktivny: true }]))).toBe('1 dodávateľ')
    expect(t(textPoctuDodavatelov([{ aktivny: true }, { aktivny: false }, { aktivny: false }]))).toBe('3 dodávatelia · 2 neaktívni')
    expect(t(textPoctuDodavatelov(Array.from({ length: 27 }, (_, i) => ({ aktivny: i > 0 }))))).toBe('27 dodávateľov · 1 neaktívny')
    expect(t(textPoctuCiselnikov({ jednotky: 9, sekcie: 48, miestnosti: 1 }))).toBe('9 merných jednotiek · 48 sekcií · 1 miestnosť')
    expect(t(textPoctuCiselnikov({ jednotky: 2, sekcie: 1, miestnosti: 0 }))).toBe('2 merné jednotky · 1 sekcia · 0 miestností')
    const moduly = Array.from({ length: 18 }, (_, i) => ({ skryty: i < 2, predvoleneZapnuty: i !== 5 }))
    expect(t(textPoctuKonfiguratorov(moduly))).toBe('18 konfigurátorov · 2 skryté · 1 vypnutý v novej zákazke')
    expect(t(textPoctuKonfiguratorov(moduly.map(() => ({ skryty: false, predvoleneZapnuty: true }))))).toBe('18 konfigurátorov · všetky na rozcestníku')
    expect(t(textPravidielCien({ predvolenaPrirazka: '0.2', minimalnaPrirazka: '0.15', sadzbaDph: '0.23' }, 2))).toBe('Prirážka 20 % · minimum 15 % · DPH 23 % · 2 konfigurátory s vlastnou')
    expect(t(textPravidielCien({ predvolenaPrirazka: '0.225', minimalnaPrirazka: null, sadzbaDph: '0.2' }))).toBe('Prirážka 22,5 % · bez minima · DPH 20 %')
    expect(textPoslednejZmeny(null)).toBe('Zatiaľ bez zmien')
    expect(textPoslednejZmeny({ kedy: '2026-11-12T20:05:00.000Z', kto: { meno: 'Eva' } })).toBe('Posledná zmena 12. 11. 2026 o 21:05 · Eva')
    expect(textPoslednejZmeny({ kedy: '2026-11-12T20:05:00.000Z', kto: null })).toBe('Posledná zmena 12. 11. 2026 o 21:05')
  })
})
