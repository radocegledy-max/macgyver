import { describe, expect, it } from 'vitest'

import type { HistorickaCena, KatalogovaPolozka } from './ceny'
import { cenaMimoRozsahu, kandidatiCeny, mesiacovSpat, nakupKatalogu, normalizujKod, platnaCena, predlozkaZ, rovnakyVyrobok, statistikaHistorie } from './ceny'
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

  it('cena mimo rozsahu: katalógová cena z aktívnej zákazky sa nepočíta (zákazka sa neporovnáva sama so sebou)', () => {
    const p = { id: 'p', predmet: 'Osadenie interiérových dverí', mj: 'ks', nakupMj: '20' }
    const zTejto = katalog.map((k) => ({ ...k, ceny: k.ceny.map((c) => ({ ...c, zAktivnejZakazky: true })) }))
    expect(cenaMimoRozsahu(p, zTejto, [], DNES)).toBeNull()
    // iná zákazka v histórii sa porovnáva ďalej
    expect(cenaMimoRozsahu(p, zTejto, historia('Osadenie interiérových dverí', 'ks', [['z1', '38', '2026-10-01']]), DNES)).toMatchObject({
      smer: 'nizka',
      rozsah: { min: '38', max: '38', pocet: 1, zdroj: 'historia' },
    })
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

  it('kód produktu (moduly 2 – 18): rovnaký kód a MJ s aspoň jedným spoločným slovom = presná zhoda aj pri inom názve', () => {
    expect(normalizujKod('174-92200000-00')).toBe('1749220000000')
    expect(normalizujKod('EAN: 8584138207446')).toBe('8584138207446')
    expect(normalizujKod('A43')).toBeNull()
    expect(normalizujKod(null)).toBeNull()
    const ambis = { predmet: 'BATÉRIA BLANCO AMBIS', mj: 'ks', kod: '523118' }
    expect(rovnakyVyrobok(ambis, { predmet: 'Drezová batéria Ambis, nerez', mj: 'ks', kod: '523 118' })).toBe(true)
    expect(rovnakyVyrobok(ambis, { predmet: 'Drezová batéria Ambis, nerez', mj: 'set', kod: '523118' })).toBe(false)
    // zhoda kódov rôznych výrobkov bez spoločného slova sa neráta
    expect(rovnakyVyrobok(ambis, { predmet: 'Sifón', mj: 'ks', kod: '523118' })).toBe(false)
    expect(rovnakyVyrobok({ ...ambis, kod: '' }, { predmet: 'Batéria Ambis', mj: 'ks', kod: '' })).toBe(false)

    const kat: KatalogovaPolozka[] = [
      {
        id: 'kb',
        nazov: 'Drezová batéria Ambis, nerez',
        mj: 'ks',
        modulKod: 'drez-bateria-a-vybavenie-kuchyne',
        kod: '523118',
        ceny: [{ id: 'cb', platnostOd: '2026-05-01', nakupMj: '149.9', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: 'Blanco 2026' }],
      },
    ]
    // podobnosť názvov je pod prahom približnej zhody – bez kódu žiadny zdroj
    expect(kandidatiCeny(ambis.predmet, 'ks', kat, [], DNES)).toEqual([])
    expect(kandidatiCeny(ambis.predmet, 'ks', kat, [], DNES, undefined, '523118')[0]).toMatchObject({ zhoda: 'presna', poradie: 1, zdroj: { typ: 'katalog', nakupMj: '149.9' } })
    const h: HistorickaCena[] = [
      { zakazka: 'z2', predmet: 'Batéria drezová Ambis', mj: 'ks', nakupMj: '150', kedy: '2026-09-01', kodProduktu: '523118' },
      { zakazka: 'z1', predmet: 'BATÉRIA BLANCO AMBIS', mj: 'ks', nakupMj: '140', kedy: '2026-08-01' },
    ]
    const zHistorie = kandidatiCeny(ambis.predmet, 'ks', [], h, DNES, undefined, '523118')
    expect(zHistorie).toHaveLength(1)
    // predmet zdroja = záznam s rovnakým predmetom (stabilný kľúč zamietnutia)
    expect(zHistorie[0]).toMatchObject({ zhoda: 'presna', zdroj: { typ: 'historia', predmet: 'BATÉRIA BLANCO AMBIS', nakupMj: '145', pocetZakaziek: 2 } })
  })
})
