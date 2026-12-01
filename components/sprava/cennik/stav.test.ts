import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import type { PolozkaCennika, SablonaSekcie } from '@/lib/sprava/typy'
import {
  adresaZoStavu,
  cenaMj,
  cislaStran,
  filterExportu,
  filterZoStavu,
  klucSkupiny,
  moznostiSekcii,
  poctyFiltrov,
  poctySkupinStrany,
  PREDVOLENY_STAV,
  sablonaModulu,
  skupinyStrany,
  stavZAdresy,
  textCienVZakazkach,
  textPoctuCennika,
  textPouzitia,
  textPouzitiaVZostavach,
  textPrazdneho,
  textRabatu,
  textRozsahu,
  textZdroja,
  udajeRiadku,
  zmenStav,
  type PolozkaFiltra,
  type StavCennika,
} from './stav'

const t = (x: string) => x.replaceAll(NB, ' ')
const ID = '11111111-2222-4333-8444-555555555555'
const ID2 = '11111111-2222-4333-8444-666666666666'

describe('stav v adrese', () => {
  it('prázdna adresa = predvolený stav a späť prázdna', () => {
    expect(stavZAdresy(new URLSearchParams())).toEqual(PREDVOLENY_STAV)
    expect(adresaZoStavu(PREDVOLENY_STAV)).toBe('')
  })

  it('všetky filtre tam a späť (URLSearchParams aj searchParams stránky)', () => {
    const s: StavCennika = { modul: 'podlaha', sekcia: 'Dlažba a obklad', dodavatel: ID, zobrazenie: 'bezCeny', hladat: 'rako 60', strana: 3, polozka: ID2 }
    const adresa = adresaZoStavu(s)
    expect(adresa).toBe(`?modul=podlaha&sekcia=Dla%C5%BEba+a+obklad&dodavatel=${ID}&zobrazit=bez-ceny&hladat=rako+60&strana=3&polozka=${ID2}`)
    expect(stavZAdresy(new URLSearchParams(adresa))).toEqual(s)
    expect(stavZAdresy({ modul: 'podlaha', sekcia: ['Dlažba a obklad', 'iná'], zobrazit: 'archivovane' })).toMatchObject({ modul: 'podlaha', sekcia: 'Dlažba a obklad', zobrazenie: 'archivovane' })
  })

  it('nezaradené (prázdna sekcia) a sekcia iba pri konfigurátore', () => {
    const s = { ...PREDVOLENY_STAV, modul: 'okna', sekcia: '' }
    expect(adresaZoStavu(s)).toBe('?modul=okna&nezaradene=1')
    expect(stavZAdresy(new URLSearchParams('?modul=okna&nezaradene=1')).sekcia).toBe('')
    expect(stavZAdresy(new URLSearchParams('?sekcia=Murárske')).sekcia).toBeNull()
  })

  it('neplatné hodnoty sa ticho vynechajú', () => {
    expect(stavZAdresy(new URLSearchParams('?modul=xyz&dodavatel=abc&strana=0&polozka=zle&zobrazit=ine'))).toEqual(PREDVOLENY_STAV)
    expect(stavZAdresy(new URLSearchParams('?strana=2.5')).strana).toBe(1)
    expect(stavZAdresy(new URLSearchParams('?dodavatel=bez&polozka=nova'))).toMatchObject({ dodavatel: 'bez', polozka: 'nova' })
    expect(stavZAdresy(new URLSearchParams(`?hladat=${'a'.repeat(300)}`)).hladat).toHaveLength(200)
  })

  it('zmena filtra vráti prvú stranu, zmena konfigurátora zruší sekciu', () => {
    const s: StavCennika = { ...PREDVOLENY_STAV, modul: 'podlaha', sekcia: 'Dlažba', strana: 4 }
    expect(zmenStav(s, { dodavatel: 'bez' })).toMatchObject({ strana: 1, sekcia: 'Dlažba' })
    expect(zmenStav(s, { modul: 'okna' })).toMatchObject({ modul: 'okna', sekcia: null, strana: 1 })
    expect(zmenStav(s, { modul: null })).toMatchObject({ modul: null, sekcia: null })
    expect(zmenStav(s, { strana: 2 })).toMatchObject({ strana: 2, sekcia: 'Dlažba' })
    expect(zmenStav(s, { modul: 'podlaha' }).strana).toBe(4)
  })

  it('filter pre zoznam a export', () => {
    expect(filterZoStavu(PREDVOLENY_STAV)).toEqual({ archivovane: 'aktivne', strana: 1, naStranu: 50 })
    const s: StavCennika = { modul: 'podlaha', sekcia: '', dodavatel: 'bez', zobrazenie: 'bezCeny', hladat: ' rako ', strana: 2, polozka: null }
    expect(filterZoStavu(s, 20)).toEqual({ modul: 'podlaha', sekcia: '', dodavatelId: 'bez', bezCeny: true, archivovane: 'aktivne', hladat: 'rako', strana: 2, naStranu: 20 })
    expect(filterExportu({ ...s, zobrazenie: 'archivovane' })).toEqual({ modul: 'podlaha', sekcia: '', dodavatelId: 'bez', archivovane: 'archivovane', hladat: 'rako' })
  })

  it('čísla strán s vynechaním', () => {
    expect(cislaStran(1, 1)).toEqual([1])
    expect(cislaStran(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(cislaStran(1, 12)).toEqual([1, 2, null, 12])
    expect(cislaStran(6, 12)).toEqual([1, null, 5, 6, 7, null, 12])
    expect(cislaStran(12, 12)).toEqual([1, null, 11, 12])
  })
})

const p = (x: Partial<PolozkaFiltra> & { nazov: string }): PolozkaFiltra => ({
  kod: null,
  udaje: {},
  modulKod: 'podlaha',
  sekcia: '',
  dodavatel: null,
  aktivna: true,
  rezim: 'inherit',
  ...x,
})

const CENNIK: PolozkaFiltra[] = [
  p({ nazov: 'Laminát Egger', sekcia: 'Podlahy', dodavatel: { id: ID, nazov: 'Egger' }, udaje: { vyrobca: 'Egger' } }),
  p({ nazov: 'Lepidlo na dlažbu', sekcia: 'podlahy ', rezim: 'bezCeny' }),
  p({ nazov: 'Soklová lišta', sekcia: 'Doplnky', dodavatel: { id: ID, nazov: 'Egger' } }),
  p({ nazov: 'Stará dlažba', sekcia: 'Podlahy', aktivna: false }),
  p({ nazov: 'Okno plastové', modulKod: 'okna', sekcia: 'Okná', kod: 'OK-1' }),
  p({ nazov: 'Parapet', modulKod: 'okna', sekcia: '', rezim: 'bezCeny', dodavatel: { id: ID2, nazov: 'Okná s.r.o.' } }),
]

describe('počty pri filtroch', () => {
  it('bez filtra: zobrazenie, konfigurátory, dodávatelia, skupiny', () => {
    const x = poctyFiltrov(CENNIK, PREDVOLENY_STAV)
    expect(x.zobrazenie).toEqual({ aktivne: 5, bezCeny: 2, archivovane: 1 })
    expect(x.moduly).toEqual({ podlaha: 3, okna: 2 })
    expect(x.spoluModuly).toBe(5)
    expect(x.sekcie).toEqual([])
    expect(x.dodavatelia).toEqual({ [ID]: 2, bez: 2, [ID2]: 1 })
    expect(x.spolu).toBe(5)
    expect(x.skupiny[klucSkupiny('podlaha', 'Podlahy')]).toBe(2)
    expect(x.skupiny[klucSkupiny('okna', '')]).toBe(1)
  })

  it('každý filter počíta s ostatnými, nie so sebou', () => {
    const s: StavCennika = { ...PREDVOLENY_STAV, modul: 'podlaha', sekcia: 'Podlahy', dodavatel: ID }
    const x = poctyFiltrov(CENNIK, s)
    // konfigurátor: dodávateľ Egger, bez ohľadu na konfigurátor a sekciu
    expect(x.moduly).toEqual({ podlaha: 2 })
    // sekcie Podlahy: Egger v Podlahe po sekciách (kľúč bez ohľadu na veľkosť písmen a medzery)
    expect(x.sekcie).toEqual([
      { kluc: 'podlahy', nazov: 'Podlahy', pocet: 1 },
      { kluc: 'doplnky', nazov: 'Doplnky', pocet: 1 },
    ])
    expect(x.dodavatelia).toEqual({ [ID]: 1, bez: 1 })
    expect(x.zobrazenie).toEqual({ aktivne: 1, bezCeny: 0, archivovane: 0 })
    expect(x.spolu).toBe(1)
  })

  it('hľadanie bez diakritiky (názov, kód, výrobca), bez ceny a archív', () => {
    expect(poctyFiltrov(CENNIK, { ...PREDVOLENY_STAV, hladat: 'dlazb' }).zobrazenie).toEqual({ aktivne: 1, bezCeny: 1, archivovane: 1 })
    expect(poctyFiltrov(CENNIK, { ...PREDVOLENY_STAV, hladat: 'ok-1' }).spolu).toBe(1)
    expect(poctyFiltrov(CENNIK, { ...PREDVOLENY_STAV, hladat: 'egger' }).spolu).toBe(1)
    expect(poctyFiltrov(CENNIK, { ...PREDVOLENY_STAV, zobrazenie: 'bezCeny' }).moduly).toEqual({ podlaha: 1, okna: 1 })
    expect(poctyFiltrov(CENNIK, { ...PREDVOLENY_STAV, zobrazenie: 'archivovane' }).spolu).toBe(1)
  })

  it('počty skupín iba pre skupiny na strane', () => {
    const x = poctyFiltrov(CENNIK, PREDVOLENY_STAV)
    expect(poctySkupinStrany(x.skupiny, [{ modulKod: 'okna', sekcia: 'Okná' }])).toEqual({ [klucSkupiny('okna', 'Okná')]: 1 })
  })
})

const sablona = (modulKod: string, nazov: string, poradie: number, aktivna = true): SablonaSekcie => ({
  id: `${modulKod}-${nazov}`,
  modulKod,
  nazov,
  poradie,
  aktivna,
  pocetPoloziek: 0,
  pouzitie: [],
  verziaRiadku: 1,
  zmenene: { kedy: '2026-11-12T10:00:00.000Z', kto: null },
})

describe('sekcie a skupiny', () => {
  const SABLONY = [sablona('podlaha', 'Podlahy', 2), sablona('podlaha', 'Príprava', 1), sablona('podlaha', 'Staré', 3, false), sablona('okna', 'Okná', 1)]

  it('šablóna konfigurátora v poradí, iba aktívne', () => {
    expect(sablonaModulu(SABLONY, 'podlaha').map((s) => s.nazov)).toEqual(['Príprava', 'Podlahy'])
    expect(sablonaModulu(SABLONY, null)).toEqual([])
  })

  it('možnosti filtra sekcie: šablóna (aj prázdne), mimo šablóny, nezaradené, zvolená vždy', () => {
    const m = moznostiSekcii(sablonaModulu(SABLONY, 'podlaha'), [
      { kluc: 'podlahy', nazov: 'Podlahy', pocet: 3 },
      { kluc: 'doplnky', nazov: 'Doplnky', pocet: 1 },
      { kluc: '', nazov: '', pocet: 2 },
    ], null)
    expect(m).toEqual([
      { hodnota: 'Príprava', nazov: 'Príprava', pocet: 0, mimoSablony: false },
      { hodnota: 'Podlahy', nazov: 'Podlahy', pocet: 3, mimoSablony: false },
      { hodnota: 'Doplnky', nazov: 'Doplnky', pocet: 1, mimoSablony: true },
      { hodnota: '', nazov: 'Nezaradené', pocet: 2, mimoSablony: false },
    ])
    expect(moznostiSekcii([], [], 'Iná').map((x) => [x.hodnota, x.pocet])).toEqual([['Iná', 0]])
    expect(moznostiSekcii([], [], '').map((x) => x.nazov)).toEqual(['Nezaradené'])
  })

  it('skupiny strany za sebou; hlavička konfigurátora iba pri prvej skupine', () => {
    const s = skupinyStrany([
      { modulKod: 'stavba-praca', sekcia: 'Búracie', id: 'a' },
      { modulKod: 'stavba-praca', sekcia: 'búracie ', id: 'b' },
      { modulKod: 'stavba-praca', sekcia: 'Murárske', id: 'c' },
      { modulKod: 'okna', sekcia: '', id: 'd' },
    ])
    expect(s.map((x) => [x.modulKod, x.sekcia, x.prvaVModule, x.polozky.map((y) => y.id).join('')])).toEqual([
      ['stavba-praca', 'Búracie', true, 'ab'],
      ['stavba-praca', 'Murárske', false, 'c'],
      ['okna', '', true, 'd'],
    ])
  })

  it('tichý riadok údajov: výrobca, typ, rozmer, kód produktu, kód', () => {
    expect(udajeRiadku({ kod: 'C-12', udaje: { vyrobca: 'Rako', rozmer: '600 × 600', popis: 'dlhý', kodProduktu: 'DAK63' } })).toEqual(['Rako', '600 × 600', 'DAK63', 'kód C-12'])
    expect(udajeRiadku({ kod: null, udaje: {} })).toEqual([])
  })
})

describe('texty', () => {
  it('karta Správy, rozsah strany, použitie', () => {
    expect(t(textPoctuCennika(349, 67))).toBe('349 položiek · 67 bez ceny')
    expect(t(textPoctuCennika(2, 0))).toBe('2 položky')
    expect(textPoctuCennika(0, 0)).toBe('Zatiaľ bez položiek')
    expect(t(textRozsahu({ spolu: 349, strana: 2, naStranu: 50, pocetStran: 7 }))).toBe('51–100 z 349 položiek')
    expect(t(textRozsahu({ spolu: 349, strana: 7, naStranu: 50, pocetStran: 7 }))).toBe('301–349 z 349 položiek')
    expect(t(textRozsahu({ spolu: 1, strana: 1, naStranu: 50, pocetStran: 1 }))).toBe('1 položka')
    expect(textRozsahu({ spolu: 0, strana: 1, naStranu: 50, pocetStran: 1 })).toBe('Žiadna položka')
    expect(t(textPouzitia(3))).toBe('Použitá v 3 zákazkách')
    expect(textPouzitia(1)).toBe('Použitá v 1 zákazke')
    expect(textPouzitia(0)).toBe('Zatiaľ nie je v žiadnej zákazke')
    expect(textPouzitiaVZostavach(1)).toBe('V 1 zostave konfigurátorov')
    expect(t(textPouzitiaVZostavach(2))).toBe('V 2 zostavách konfigurátorov')
    // k21 B2 / B3: pravda o cenách v zákazkách – riadok pridaný znova a „Načítať aktuálne ceny z cenníka“
    expect(textCienVZakazkach(1)).toBe('Zákazka si ceny nechá. Novú cenu dostane iba riadok, ktorý rozpočtár pridá znova, alebo celý konfigurátor cez ⋯ → Načítať aktuálne ceny z cenníka.')
    expect(textCienVZakazkach(3)).toMatch(/^Zákazky si ceny nechajú\. Novú cenu dostane iba riadok, ktorý rozpočtár pridá znova/)
  })

  it('ceny, rabat a zdroj', () => {
    expect(t(cenaMj('6.5'))).toBe('6,50 €')
    expect(t(cenaMj('6.493'))).toBe('6,4930 €')
    expect(cenaMj(null)).toBe('—')
    expect(t(textRabatu('0.1'))).toBe('−10 %')
    expect(textRabatu('0')).toBe('')
    expect(textRabatu(null)).toBe('')
    expect(textZdroja({ zdroj: 'import', zdrojPopis: 'cennik.xlsx', zdrojZakazka: null })).toBe('import · cennik.xlsx')
    expect(textZdroja({ zdroj: 'zakazka', zdrojPopis: '', zdrojZakazka: { id: ID, nazov: 'Byt Ružinov' } })).toBe('zo zákazky Byt Ružinov')
  })

  it('prázdny výber podľa filtra a roly', () => {
    expect(textPrazdneho({ ...PREDVOLENY_STAV, hladat: 'xyz' }, true).nadpis).toBe('„xyz“ sa v cenníku nenašlo')
    expect(textPrazdneho({ ...PREDVOLENY_STAV, modul: 'okna' }, true)).toMatchObject({ nadpis: 'Okná zatiaľ nemá v cenníku nič' })
    expect(textPrazdneho({ ...PREDVOLENY_STAV, modul: 'okna' }, false).text).toContain('administrátor')
    expect(textPrazdneho({ ...PREDVOLENY_STAV, zobrazenie: 'archivovane' }, true).nadpis).toBe('Žiadna archivovaná položka')
    expect(textPrazdneho({ ...PREDVOLENY_STAV, zobrazenie: 'bezCeny' }, true).nadpis).toBe('Všetky položky majú cenu')
    expect(textPrazdneho({ ...PREDVOLENY_STAV, dodavatel: 'bez' }, true).nadpis).toBe('Pre tento výber tu nič nie je')
  })
})

// typ PolozkaCennika sa v teste nepoužíva priamo – kontrola, že PolozkaFiltra je jeho podmnožina
const _kontrola: PolozkaFiltra = {} as PolozkaCennika
void _kontrola
