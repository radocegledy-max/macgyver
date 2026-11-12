import { describe, expect, it } from 'vitest'

import type { HistorickaCena, KatalogovaPolozka } from './ceny'
import { cenaMimoRozsahu, kandidatiCeny, mesiacovSpat, nakupKatalogu, platnaCena, predlozkaZ, statistikaHistorie } from './ceny'
import { podobnost, zhoda } from './text'

const DNES = '2026-11-11'

const katalog: KatalogovaPolozka[] = [
  {
    id: 'k1',
    nazov: 'Osadenie interiérových dverí',
    mj: 'ks',
    modulKod: 'stavba-praca',
    ceny: [
      { id: 'c2', platnostOd: '2027-01-01', nakupMj: '40', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: 'budúci' },
      { id: 'c1', platnostOd: '2026-03-01', nakupMj: '35', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: 'cenník Majer 2026/03' },
      { id: 'c0', platnostOd: '2025-01-01', nakupMj: '30', cennikovaCena: null, rabat: null, zdroj: 'import', zdrojPopis: '' },
    ],
  },
  { id: 'k2', nazov: 'Montáž kovania', mj: 'ks', modulKod: 'stavba-praca', ceny: [] },
  {
    id: 'k3',
    nazov: 'Batéria umývadlová',
    mj: 'ks',
    modulKod: null,
    ceny: [{ id: 'c3', platnostOd: '2026-01-01', nakupMj: null, cennikovaCena: '100', rabat: '0.12', zdroj: 'cennik', zdrojPopis: '' }],
  },
]

function historia(predmet: string, mj: string, ceny: [string, string, string][]): HistorickaCena[] {
  return ceny.map(([zakazka, nakupMj, kedy]) => ({ zakazka, predmet, mj, nakupMj, kedy }))
}

describe('zdroje cien bez AI', () => {
  it('platná cena katalógu: posledná s platnosťou do dnes; cenník − rabat = nákup', () => {
    expect(platnaCena(katalog[0]!, DNES)?.id).toBe('c1')
    expect(platnaCena(katalog[1]!, DNES)).toBeNull()
    expect(nakupKatalogu(katalog[2]!.ceny[0]!)).toBe('88')
  })

  it('presná zhoda v katalógu (bez diakritiky a veľkosti písmen) so zdrojom ako údajom', () => {
    const [k] = kandidatiCeny('osadenie interierovych dveri', 'ks', katalog, [], DNES)
    expect(k).toEqual({
      zhoda: 'presna',
      poradie: 1,
      zdroj: {
        typ: 'katalog',
        popis: 'posledná cena z katalógu (cenník – cenník Majer 2026/03, platná od 1. 3. 2026)',
        katalogPolozkaId: 'k1',
        katalogCenaId: 'c1',
        nazov: 'Osadenie interiérových dverí',
        mj: 'ks',
        nakupMj: '35',
        platnostOd: '2026-03-01',
      },
    })
  })

  it('iná MJ alebo bez ceny → bez zdroja (cena sa nenavrhne)', () => {
    expect(kandidatiCeny('Osadenie interiérových dverí', 'm2', katalog, [], DNES)).toEqual([])
    expect(kandidatiCeny('Montáž kovania', 'ks', katalog, [], DNES)).toEqual([])
    expect(kandidatiCeny('', 'ks', katalog, [], DNES)).toEqual([])
  })

  it('história: priemer posledných cien zo 6 zákaziek za 12 mesiacov, staršie ceny a duplicity zákazky sa nerátajú', () => {
    const h = historia('Montáž kovania', 'ks', [
      ['z1', '30', '2026-10-01'],
      ['z1', '40', '2026-11-01'], // novšia cena tej istej zákazky
      ['z2', '35', '2026-06-01'],
      ['z3', '36', '2026-02-01'],
      ['z4', '34', '2026-01-01'],
      ['z5', '30', '2025-12-01'],
      ['z6', '35', '2025-11-12'],
      ['z7', '10', '2025-11-10'], // mimo obdobia
    ])
    const [k] = kandidatiCeny('Montáž kovania', 'ks', katalog, h, DNES)
    expect(k?.zdroj).toEqual({
      typ: 'historia',
      popis: 'priemer zo 6 zákaziek za 12 mesiacov',
      predmet: 'Montáž kovania',
      mj: 'ks',
      nakupMj: '35',
      metoda: 'priemer',
      pocetZakaziek: 6,
      obdobieMesiacov: 12,
      min: '30',
      max: '40',
    })
    expect(statistikaHistorie(h.slice(0, 1))?.popis).toBe('cena z 1 zákazky za 12 mesiacov')
    expect(statistikaHistorie([])).toBeNull()
  })

  it('približná zhoda (podobné slová, rovnaká MJ) je horšia než presná', () => {
    const h = historia('Montáž kovania dverí', 'ks', [['z1', '12', '2026-10-01']])
    const k = kandidatiCeny('Osadenie interiérových dverí', 'ks', katalog, h, DNES)
    expect(k.map((x) => [x.zdroj.typ, x.zhoda])).toEqual([['katalog', 'presna']])
    const p = kandidatiCeny('Montáž kovania dverí interiérových', 'ks', katalog, h, DNES)
    expect(p[0]).toMatchObject({ zhoda: 'priblizna', zdroj: { typ: 'historia', nakupMj: '12' } })
  })

  it('cena mimo rozsahu katalógu a histórie (tolerancia 10 %)', () => {
    const h = historia('Osadenie interiérových dverí', 'ks', [['z1', '38', '2026-10-01']])
    const p = { id: 'p', predmet: 'Osadenie interiérových dverí', mj: 'ks' }
    expect(cenaMimoRozsahu({ ...p, nakupMj: '36' }, katalog, h, DNES)).toBeNull()
    expect(cenaMimoRozsahu({ ...p, nakupMj: '41' }, katalog, h, DNES)).toBeNull()
    expect(cenaMimoRozsahu({ ...p, nakupMj: '50' }, katalog, h, DNES)).toMatchObject({
      smer: 'vysoka',
      rozsah: { min: '35', max: '38', pocet: 2, zdroj: 'historia' },
      sprava: 'Nákup „Osadenie interiérových dverí“ (50 €) je vyšší než rozsah katalógu a histórie zákaziek 35 € – 38 €.',
    })
    expect(cenaMimoRozsahu({ ...p, nakupMj: '20' }, katalog, [], DNES)).toMatchObject({ smer: 'nizka', rozsah: { zdroj: 'katalog' } })
    expect(cenaMimoRozsahu({ ...p, predmet: 'Niečo iné', nakupMj: '1' }, katalog, h, DNES)).toBeNull()
  })

  it('pomôcky: mesiace späť, predložka z/zo, podobnosť', () => {
    expect(mesiacovSpat('2026-11-11', 12)).toBe('2025-11-11')
    expect(mesiacovSpat('2026-03-31', 1)).toBe('2026-02-28')
    expect([1, 2, 4, 6, 7, 10, 14, 16, 17, 40, 70, 100, 150, 400, 1000, 4000].map(predlozkaZ)).toEqual([
      'z', 'z', 'zo', 'zo', 'zo', 'z', 'zo', 'zo', 'zo', 'zo', 'zo', 'zo', 'zo', 'zo', 'z', 'zo',
    ])
    expect(podobnost('Pokládka dlažby 60 x 60cm', 'pokladka dlazba 60x60')).toBeGreaterThan(0.3)
    expect(zhoda('Špárovanie dlažby', 'm²', 'sparovanie dlazby', 'm2')).toBe('presna')
    expect(zhoda('a', 'ks', 'b', 'm2')).toBeNull()
  })
})
