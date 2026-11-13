import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import type { NahladImportuCennika, PolozkaCennika } from '@/lib/sprava/typy'
import {
  chybyCeny,
  chybyNovejPolozky,
  chybyZmien,
  formularZPolozky,
  maCenu,
  nahladCeny,
  nahladZmenyCien,
  noviDodavateliaImportu,
  poleHlaskyServera,
  poliaUdajovFormulara,
  prazdnaCena,
  prazdnyFormular,
  textVysledkuImportu,
  vstupCeny,
  vstupNovejPolozky,
  zmenyFormulara,
} from './formular'

const t = (x: string) => x.replaceAll(NB, ' ')
const ID = '11111111-2222-4333-8444-555555555555'

const polozka = (x: Partial<PolozkaCennika> = {}): PolozkaCennika => ({
  id: ID,
  kod: 'DL-1',
  nazov: 'Dlažba Rako',
  mj: 'm2',
  popis: 'Rektifikovaná, do kúpeľne aj chodby',
  modulKod: 'podlaha',
  sekcia: 'Dlažba',
  udaje: { vyrobca: 'Rako', rozmer: '600 × 600', miestnost: '1.01' },
  poradie: 1,
  predvoleneMnozstvo: '2.5',
  predvolenaVazba: 'dlazba',
  poznamka: 'pozor',
  dodavatel: { id: ID, nazov: 'Siko' },
  aktivna: true,
  cena: {
    id: 'c1',
    platnostOd: '2026-11-01',
    nakupMj: '20',
    cennikovaCena: null,
    rabat: null,
    predajMj: null,
    zdroj: 'rucne',
    zdrojPopis: '',
    vytvorene: '2026-11-01T10:00:00.000Z',
    dodavatel: null,
    zdrojZakazka: null,
    vytvoril: 'Admin',
  },
  buducaCena: null,
  rezim: 'inherit',
  prirazka: '0.2',
  nakupMj: '20',
  predajMj: '24',
  pouzitaVZakazkach: 0,
  obrazok: null,
  pouzitaVZostavach: 0,
  verziaRiadku: 3,
  zmenene: { kedy: '2026-11-01T10:00:00.000Z', kto: 'Admin' },
  ...x,
})

describe('formulár údajov položky', () => {
  it('z položky: polia cenníka bez miestnosti, množstvo s čiarkou', () => {
    const f = formularZPolozky(polozka())
    expect(f).toMatchObject({ nazov: 'Dlažba Rako', modulKod: 'podlaha', kod: 'DL-1', dodavatelId: ID, predvoleneMnozstvo: '2,5', predvolenaVazba: 'dlazba', popis: 'Rektifikovaná, do kúpeľne aj chodby' })
    expect(f.udaje).toEqual({ vyrobca: 'Rako', rozmer: '600 × 600' })
  })

  it('polia údajov podľa konfigurátora (+ vyplnené mimo neho), nikdy miestnosť', () => {
    expect(poliaUdajovFormulara({ modulKod: 'stavba-praca', udaje: {} })).not.toContain('miestnost')
    const svietidla = poliaUdajovFormulara({ modulKod: 'svietidla', udaje: {} })
    expect(svietidla.length).toBeGreaterThan(0)
    expect(poliaUdajovFormulara({ modulKod: 'stavba-praca', udaje: { vyrobca: 'Baumit' } })).toContain('vyrobca')
  })

  it('zmeny: iba naozaj zmenené polia (množstvo „2,5“ = „2.50“, údaje bez prázdnych)', () => {
    const povodny = formularZPolozky(polozka())
    expect(zmenyFormulara(povodny, { ...povodny })).toEqual({})
    expect(zmenyFormulara(povodny, { ...povodny, predvoleneMnozstvo: '2.50', nazov: ' Dlažba Rako ' })).toEqual({})
    expect(zmenyFormulara(povodny, { ...povodny, nazov: 'Dlažba Rako 60', dodavatelId: '', udaje: { ...povodny.udaje, typ: ' ' } })).toEqual({ nazov: 'Dlažba Rako 60', dodavatelId: null })
    expect(zmenyFormulara(povodny, { ...povodny, udaje: { vyrobca: 'Marazzi', rozmer: '600 × 600' }, sekcia: 'Obklad', modulKod: 'kamenarstvo' })).toEqual({
      modulKod: 'kamenarstvo',
      sekcia: 'Obklad',
      udaje: { vyrobca: 'Marazzi', rozmer: '600 × 600' },
    })
    expect(zmenyFormulara(povodny, { ...povodny, predvoleneMnozstvo: '' })).toEqual({ predvoleneMnozstvo: '' })
    // popis: zmena aj vymazanie, okrajové medzery nie sú zmena
    expect(zmenyFormulara(povodny, { ...povodny, popis: ' Rektifikovaná, do kúpeľne aj chodby ' })).toEqual({})
    expect(zmenyFormulara(povodny, { ...povodny, popis: 'Iba do kúpeľne' })).toEqual({ popis: 'Iba do kúpeľne' })
    expect(zmenyFormulara(povodny, { ...povodny, popis: '' })).toEqual({ popis: '' })
  })

  it('chyby pri poliach rovnakou schémou ako server', () => {
    expect(chybyZmien({})).toEqual({})
    expect(chybyZmien({ nazov: '' })).toEqual({ nazov: 'Zadajte názov položky.' })
    expect(chybyZmien({ predvoleneMnozstvo: '-1' }).predvoleneMnozstvo).toMatch(/kladné číslo/)
    expect(chybyZmien({ predvolenaVazba: 'Steny!' }).predvolenaVazba).toMatch(/kód výmery/)
    expect(chybyZmien({ popis: 'x'.repeat(4001) })).toEqual({ popis: 'Popis smie mať najviac 4000 znakov.' })
    const nova = prazdnyFormular(null, null)
    expect(Object.keys(chybyNovejPolozky(nova, null)).sort()).toEqual(['modulKod', 'nazov'])
    expect(chybyNovejPolozky({ ...nova, nazov: 'X', modulKod: 'okna' }, { ...prazdnaCena('2026-11-12'), nakupMj: 'abc' })).toEqual({
      'cena.nakupMj': 'Nákup / MJ musí byť nezáporná suma v €, napríklad „12,50“.',
    })
  })

  it('nová položka: vstup s cenou iba ak je vyplnená; predvolený konfigurátor a sekcia z filtra', () => {
    const f = { ...prazdnyFormular('podlaha', 'Dlažba'), nazov: 'Nová', udaje: { vyrobca: ' Rako ', typ: '' } }
    expect(f.modulKod).toBe('podlaha')
    expect(vstupNovejPolozky(f, prazdnaCena('2026-11-12'))).toEqual({
      nazov: 'Nová',
      modulKod: 'podlaha',
      sekcia: 'Dlažba',
      mj: '',
      kod: '',
      udaje: { vyrobca: 'Rako' },
      predvoleneMnozstvo: '',
      predvolenaVazba: '',
      popis: '',
      poznamka: '',
      dodavatelId: null,
    })
    expect(vstupNovejPolozky(f, { ...prazdnaCena('2026-11-12'), nakupMj: '12,5' }).cena).toEqual({ platnostOd: '2026-11-12', zdrojPopis: '', nakupMj: '12,5' })
  })

  it('hláška servera pri poli', () => {
    expect(poleHlaskyServera('Kód „DL-1“ už má položka cenníka „Dlažba“.')).toBe('kod')
    expect(poleHlaskyServera('Rabat musí byť od 0 do 100 %, napríklad „12“.')).toBe('cena.rabat')
    expect(poleHlaskyServera('Popis smie mať najviac 4000 znakov.')).toBe('popis')
    expect(poleHlaskyServera('Popis zdroja smie mať najviac 300 znakov.')).toBe('cena.zdrojPopis')
    expect(poleHlaskyServera('Položku „X“ medzitým zmenil Eva (12. 11. 2026 o 10:00). Načítajte ho znova.')).toBeNull()
  })
})

describe('nová cena', () => {
  it('druh podľa doterajšieho režimu, rabat sa predvyplní', () => {
    expect(prazdnaCena('2026-11-12')).toMatchObject({ druh: 'nakup', platnostOd: '2026-11-12', rabat: '' })
    expect(prazdnaCena('2026-11-12', 'list', '0.12')).toMatchObject({ druh: 'cennik', rabat: '12' })
  })

  it('vstup a chyby: nákup alebo cenník s rabatom', () => {
    const f = prazdnaCena('2026-11-12')
    expect(maCenu(f)).toBe(false)
    expect(chybyCeny(f)).toEqual({ nakupMj: 'Zadajte nákup / MJ alebo cenníkovú cenu.' })
    expect(chybyCeny({ ...f, druh: 'cennik' })).toEqual({ cennikovaCena: 'Zadajte nákup / MJ alebo cenníkovú cenu.' })
    expect(chybyCeny({ ...f, nakupMj: '12,50' })).toEqual({})
    expect(chybyCeny({ ...f, druh: 'cennik', cennikovaCena: '20', rabat: '150' }).rabat).toMatch(/Rabat/)
    expect(vstupCeny({ ...f, druh: 'cennik', cennikovaCena: '20', rabat: '10', nakupMj: '5' })).toEqual({ platnostOd: '2026-11-12', zdrojPopis: '', cennikovaCena: '20', rabat: '10' })
  })

  it('náhľad predaja počíta engine pri prirážke konfigurátora', () => {
    const f = prazdnaCena('2026-11-12')
    expect(nahladCeny(f, '0.2')).toBeNull()
    expect(nahladCeny({ ...f, nakupMj: '55,5' }, '0.2')).toMatchObject({ rezim: 'inherit', nakupMj: '55.5', predajMj: '66.6' })
    expect(nahladCeny({ ...f, druh: 'cennik', cennikovaCena: '20', rabat: '10' }, '0.2')).toMatchObject({ rezim: 'list', nakupMj: '18', predajMj: '20' })
    expect(nahladCeny({ ...f, druh: 'cennik', cennikovaCena: '20', rabat: '200' }, '0.2')).toBeNull()
  })
})

describe('hromadná zmena cien', () => {
  it('neplatné percento → hláška servera', () => {
    expect(nahladZmenyCien([polozka()], '')).toMatchObject({ ok: false })
    expect(nahladZmenyCien([polozka()], '0')).toMatchObject({ ok: false, chyba: expect.stringMatching(/nie 0/) })
  })

  it('koľkých sa týka, koľko sa preskočí a príklad stará → nová cena', () => {
    const bez = polozka({ id: 'b', nazov: 'Bez ceny', cena: null, rezim: 'bezCeny', nakupMj: null, predajMj: null })
    const v = nahladZmenyCien([bez, polozka()], '5')
    expect(v).toMatchObject({ ok: true, percento: '5', sCenou: 1, bezCeny: 1 })
    if (!v.ok || !v.priklad) throw new Error('chýba príklad')
    expect(v.priklad).toMatchObject({ nazov: 'Dlažba Rako', mj: 'm2', nova: { nakupMj: '21', cennikovaCena: null }, predajStary: '24', predajNovy: '25.2' })
  })
})

describe('import', () => {
  const nahlad = (x: object = {}): NahladImportuCennika => ({
    nazovSuboru: 'c.csv',
    stlpce: { rozpoznane: [], ignorovane: [] },
    nove: [],
    zmenene: [],
    bezZmeny: [],
    chybne: [],
    noviDodavatelia: [],
    odtlacok: 'x',
    ...x,
  })

  it('noví dodávatelia podľa názvu', () => {
    expect(noviDodavateliaImportu(nahlad())).toEqual([])
    expect(
      noviDodavateliaImportu(nahlad({ noviDodavatelia: [{ nazov: 'Siko', pocetRiadkov: 3 }, { nazov: 'Čierny', pocetRiadkov: 1 }, { nazov: 'Albio', pocetRiadkov: 2 }] })).map((d) => d.nazov),
    ).toEqual(['Albio', 'Čierny', 'Siko'])
  })

  it('výsledok jednou vetou', () => {
    expect(t(textVysledkuImportu({ nove: 1, zmenene: 5, bezZmeny: 300, chybne: 2, noveCeny: 4, noviDodavatelia: 0 }))).toBe(
      'Import je hotový: 1 nová položka, 5 zmenených položiek, 4 nové ceny. 2 chybné riadky sa preskočili.',
    )
    expect(t(textVysledkuImportu({ nove: 0, zmenene: 0, bezZmeny: 3, chybne: 0, noveCeny: 0, noviDodavatelia: 2 }))).toBe('Import je hotový: 2 noví dodávatelia.')
    expect(textVysledkuImportu({ nove: 0, zmenene: 0, bezZmeny: 3, chybne: 0, noveCeny: 0, noviDodavatelia: 0 })).toBe('Import je hotový, v cenníku sa nič nezmenilo.')
  })
})
