import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import type { NahladImportuCennika, PolozkaCennika } from '@/lib/sprava/typy'
import {
  cenaSDphFormulara,
  dovetokCenySDph,
  obeCeny,
  vetaBuducejCeny,
  vetaCenySDph,
  vetaDphImportu,
  zoznamZakaziek,
  chybaPrirazky,
  chybyCeny,
  chybyNovejPolozky,
  chybyZmien,
  formularPrirazky,
  formularZPolozky,
  maCenu,
  maVlastnuPrirazku,
  nahladCeny,
  nahladZmenyCien,
  noviDodavateliaImportu,
  podielPrirazky,
  poctyNahladuImportu,
  poleHlaskyServera,
  poliaUdajovFormulara,
  prazdnaCena,
  prazdnyFormular,
  predajPolozkyCennika,
  textVysledkuImportu,
  vstupCeny,
  vstupNovejPolozky,
  vstupPrirazky,
  zmenenaPrirazka,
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
    premenovania: [],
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
    expect(t(textVysledkuImportu({ nove: 1, zmenene: 5, premenovane: 0, bezZmeny: 300, chybne: 2, noveCeny: 4, noviDodavatelia: 0 }))).toBe(
      'Import je hotový: 1 nová položka, 5 zmenených položiek, 4 nové ceny. 2 chybné riadky sa preskočili.',
    )
    expect(t(textVysledkuImportu({ nove: 0, zmenene: 0, premenovane: 0, bezZmeny: 3, chybne: 0, noveCeny: 0, noviDodavatelia: 2 }))).toBe('Import je hotový: 2 noví dodávatelia.')
    expect(textVysledkuImportu({ nove: 0, zmenene: 0, premenovane: 0, bezZmeny: 3, chybne: 0, noveCeny: 0, noviDodavatelia: 0 })).toBe('Import je hotový, v cenníku sa nič nezmenilo.')
    // k21 B9: premenovaná položka (voľba v náhľade)
    expect(t(textVysledkuImportu({ nove: 0, zmenene: 1, premenovane: 1, bezZmeny: 3, chybne: 0, noveCeny: 2, noviDodavatelia: 0 }))).toBe('Import je hotový: 1 premenovaná položka, 1 zmenená položka, 2 nové ceny.')
  })

  it('počty náhľadu pri zvolenom premenovaní (k21 B9): zvolený pár je zmenená, nie nová položka', () => {
    const par = { riadok: 7, katalogPolozkaId: 'p', nazov: 'Zakrývanie a ochrana podláh', staryNazov: 'Zakrývanie', modulKod: 'stavba-praca', rozdiel: [], upozornenia: [], rabatDodavatela: null }
    const nova = { riadok: 7, nazov: 'Zakrývanie a ochrana podláh', modulKod: 'stavba-praca', kod: null, sekcia: '', mj: 'm2', cena: null, upozornenia: [], rabatDodavatela: null }
    const n = nahlad({ nove: [nova], zmenene: [{ ...par, riadok: 9 }], premenovania: [par] })
    expect(poctyNahladuImportu(n, new Set())).toEqual({ nove: 1, zmenene: 1 })
    expect(poctyNahladuImportu(n, new Set([7]))).toEqual({ nove: 0, zmenene: 2 })
    expect(poctyNahladuImportu(n, new Set([8]))).toEqual({ nove: 1, zmenene: 1 })
  })
})

describe('vlastná prirážka položky (konfigurátor s predajom z cenníka – 04)', () => {
  const kryt = polozka({ nazov: 'Kryt zásuvky s clonkami', mj: 'ks', prirazka: '0.1', vlastnaPrirazka: '0.38', cena: { ...polozka().cena!, nakupMj: '0.8777' } })

  it('predaj = nákup × (1 + vlastná): platná cena, budúca aj história; cenníková cena a položka bez vlastnej ako doteraz', () => {
    expect(predajPolozkyCennika(kryt.cena, kryt).predajMj).toBe('1.2112')
    expect(predajPolozkyCennika({ nakupMj: '0.9', cennikovaCena: null, rabat: null }, kryt).predajMj).toBe('1.242')
    expect(predajPolozkyCennika({ nakupMj: null, cennikovaCena: '2', rabat: null }, kryt)).toMatchObject({ rezim: 'list', predajMj: '2' })
    expect(predajPolozkyCennika(kryt.cena, { prirazka: '0.1', vlastnaPrirazka: null }).predajMj).toBe('0.96547')
    expect(predajPolozkyCennika(kryt.cena, { prirazka: '0.1' }).predajMj).toBe('0.96547')
    expect([maVlastnuPrirazku(kryt.cena, kryt), maVlastnuPrirazku({ nakupMj: null, cennikovaCena: '2', rabat: null }, kryt), maVlastnuPrirazku(kryt.cena, { vlastnaPrirazka: null })]).toEqual([true, false, false])
    // náhľad novej nákupnej ceny – vlastná prirážka ostáva
    expect(nahladCeny({ ...prazdnaCena('2026-11-26'), nakupMj: '1' }, '0.1', '0.38')?.predajMj).toBe('1.38')
    expect(nahladCeny({ ...prazdnaCena('2026-11-26'), nakupMj: '1' }, '0.1')?.predajMj).toBe('1.1')
  })

  it('pole „Prirážka“: podľa konfigurátora / vlastná v %, chyby, zmena, hromadná zmena cien s vlastnou prirážkou', () => {
    expect(formularPrirazky(kryt)).toEqual({ vlastna: true, percento: '38' })
    expect(formularPrirazky({ vlastnaPrirazka: null })).toEqual({ vlastna: false, percento: '' })
    expect(formularPrirazky({ vlastnaPrirazka: '1.2' })).toEqual({ vlastna: true, percento: '120' })
    expect(vstupPrirazky({ vlastna: false, percento: '38' })).toBe('')
    expect(vstupPrirazky({ vlastna: true, percento: '38,5' })).toBe('38,5')
    expect(chybaPrirazky({ vlastna: false, percento: '' })).toBeNull()
    expect(chybaPrirazky({ vlastna: true, percento: '38' })).toBeNull()
    expect(chybaPrirazky({ vlastna: true, percento: '' })).toMatch(/^Doplňte vlastnú prirážku/)
    expect(chybaPrirazky({ vlastna: true, percento: '-5' })).toBe('Vlastná prirážka musí byť od 0 do 1 000 %, napríklad „38“.')
    expect(chybaPrirazky({ vlastna: true, percento: '2000' })).toBe('Vlastná prirážka musí byť od 0 do 1 000 %, napríklad „38“.')
    expect(chybaPrirazky({ vlastna: true, percento: 'veľa' })).toBe('Vlastná prirážka musí byť od 0 do 1 000 %, napríklad „38“.')
    expect(podielPrirazky({ vlastna: true, percento: '38 %' })).toBe('0.38')
    expect(podielPrirazky({ vlastna: false, percento: '38' })).toBeNull()
    expect(zmenenaPrirazka({ vlastna: true, percento: '38,0' }, kryt)).toBe(false)
    expect(zmenenaPrirazka({ vlastna: true, percento: '40' }, kryt)).toBe(true)
    expect(zmenenaPrirazka({ vlastna: false, percento: '' }, kryt)).toBe(true)
    expect(zmenenaPrirazka({ vlastna: false, percento: '' }, { vlastnaPrirazka: null })).toBe(false)
    expect(zmenenaPrirazka({ vlastna: true, percento: 'x' }, kryt)).toBe(true)
    // prirážka s viac než 2 miestami (laminát 05): pole ukazuje „29,87“ – nedotknutý text nie je zmena
    const laminat = { vlastnaPrirazka: '0.2987137302' }
    expect(formularPrirazky(laminat)).toEqual({ vlastna: true, percento: '29,87' })
    expect(zmenenaPrirazka(formularPrirazky(laminat), laminat)).toBe(false)
    expect(zmenenaPrirazka({ vlastna: true, percento: '29,9' }, laminat)).toBe(true)
    expect(zmenenaPrirazka({ vlastna: true, percento: '30' }, laminat)).toBe(true)
    const n = nahladZmenyCien([kryt], '10')
    // nákup 0,8777 + 10 % = 0,9655 (4 desatinné miesta) × 1,38
    expect(n.ok && n.priklad?.predajNovy).toBe('1.3324')
  })
})

describe('štítok „príklad“ (kolo k17 K4)', () => {
  it('cena z ukážky konfigurátora je príklad; iná ručná cena ani cenník nie', async () => {
    const { jeCenaPrikladu, POPIS_CENY_PRIKLADU } = await import('./formular')
    const { POPIS_PRIKLADU_CENY } = await import('@/lib/data/jadro/definicie')
    expect(POPIS_CENY_PRIKLADU).toBe(POPIS_PRIKLADU_CENY)
    expect(jeCenaPrikladu({ zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY })).toBe(true)
    expect(jeCenaPrikladu({ zdroj: 'rucne', zdrojPopis: 'cena firmy' })).toBe(false)
    expect(jeCenaPrikladu({ zdroj: 'import', zdrojPopis: POPIS_PRIKLADU_CENY })).toBe(false)
    expect(jeCenaPrikladu(null)).toBe(false)
  })
})

describe('kolo k24 b-B5 – nová položka s budúcim „Platí od“', () => {
  it('nákup a predaj na 2 miesta, dátum a „dovtedy bez ceny“', () => {
    expect(vetaBuducejCeny({ platnostOd: '2027-01-01', nakupMj: '216.392', predajMj: '245.9' }).replaceAll(NB, ' ')).toBe('Od 1. 1. 2027: nákup 216,39 €, predaj 245,90 € – dovtedy bez ceny.')
    expect(vetaBuducejCeny({ platnostOd: '2027-03-15', nakupMj: '10', predajMj: null }).replaceAll(NB, ' ')).toBe('Od 15. 3. 2027: nákup 10,00 €, predaj — – dovtedy bez ceny.')
  })

  it('zoznam rozpracovaných zákaziek (aj údaje firmy – b-C8): najviac 5 menom', () => {
    const z = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), nazov: `Z${i + 1}`, verzia: i === 0 ? 2 : 1 }))
    expect(zoznamZakaziek(z(2))).toBe('Z1 v2, Z2')
    expect(zoznamZakaziek(z(7)).replaceAll(NB, ' ')).toBe('Z1 v2, Z2, Z3, Z4, Z5 a 2 ďalšie')
  })
})


describe('kolo k25 R1 – cena s DPH', () => {
  const f = prazdnaCena('2026-12-01')
  const nb = (t: string | null) => (t === null ? null : t.replace(/[\u00a0\u202f]/g, ' '))

  it('prázdna cena: „s DPH“ podľa nastavenia (predvolené bez DPH ako doteraz)', () => {
    expect(f.sDph).toBe(false)
    expect(prazdnaCena('2026-12-01', 'list', null, true)).toMatchObject({ druh: 'cennik', sDph: true })
  })

  it('na server ide „s DPH“ iba zapnuté – bez neho vstup ako doteraz', () => {
    expect(vstupCeny({ ...f, nakupMj: '4,10' })).toEqual({ platnostOd: '2026-12-01', zdrojPopis: '', nakupMj: '4,10' })
    expect(vstupCeny({ ...f, nakupMj: '4,10', sDph: true })).toEqual({ platnostOd: '2026-12-01', zdrojPopis: '', nakupMj: '4,10', sDph: true })
    expect(vstupCeny({ ...f, druh: 'cennik', cennikovaCena: '4,10', rabat: '10', sDph: true })).toEqual({ platnostOd: '2026-12-01', zdrojPopis: '', cennikovaCena: '4,10', rabat: '10', sDph: true })
  })

  it('obe ceny z rozpísaného formulára: 4,10 € s DPH pri 23 % = 3,3333 € bez DPH', () => {
    expect(cenaSDphFormulara({ ...f, nakupMj: '4,10', sDph: true }, '0.23')).toEqual({ sDph: '4.1', bezDph: '3.3333' })
    expect(cenaSDphFormulara({ ...f, druh: 'cennik', cennikovaCena: '14,19', sDph: true }, '0.23')).toEqual({ sDph: '14.19', bezDph: '11.5366' })
    // bez „s DPH“, bez sadzby, bez čísla alebo s nezmyslom nič
    expect(cenaSDphFormulara({ ...f, nakupMj: '4,10' }, '0.23')).toBeNull()
    expect(cenaSDphFormulara({ ...f, nakupMj: '4,10', sDph: true }, null)).toBeNull()
    expect(cenaSDphFormulara({ ...f, sDph: true }, '0.23')).toBeNull()
    expect(cenaSDphFormulara({ ...f, nakupMj: 'abc', sDph: true }, '0.23')).toBeNull()
  })

  it('veta „4,10 € s DPH = 3,33 € bez DPH (sadzba 23 % …, uloží sa 3,3333 €)“; presná cena na centy bez „uloží sa“', () => {
    expect(nb(obeCeny({ sDph: '4.1', bezDph: '3.3333' }))).toBe('4,10 € s DPH = 3,33 € bez DPH')
    expect(nb(vetaCenySDph({ sDph: '4.1', bezDph: '3.3333' }, '0.23'))).toBe(
      '4,10 € s DPH = 3,33 € bez DPH (sadzba 23 % z Nastavení firmy, uloží sa 3,3333 €). Ďalej sa ráta s cenou bez DPH.',
    )
    expect(nb(dovetokCenySDph({ bezDph: '10' }, '0.23'))).toBe('(sadzba 23 % z Nastavení firmy). Ďalej sa ráta s cenou bez DPH.')
    expect(nb(dovetokCenySDph({ bezDph: '100' }, '0.2'))).toBe('(sadzba 20 % z Nastavení firmy). Ďalej sa ráta s cenou bez DPH.')
  })

  it('náhľad predaja ráta s cenou bez DPH (nákup aj cenník); bez sadzby ako doteraz', () => {
    expect(nahladCeny({ ...f, nakupMj: '12,30', sDph: true }, '0.2', null, '0.23')).toMatchObject({ nakupMj: '10', predajMj: '12' })
    expect(nahladCeny({ ...f, druh: 'cennik', cennikovaCena: '12,30', rabat: '10', sDph: true }, '0.2', null, '0.23')).toMatchObject({ rezim: 'list', nakupMj: '9', predajMj: '10' })
    expect(nahladCeny({ ...f, nakupMj: '12,30', sDph: true }, '0.2')).toMatchObject({ nakupMj: '12.3' })
    expect(nahladCeny({ ...f, nakupMj: '12,30' }, '0.2', null, '0.23')).toMatchObject({ nakupMj: '12.3' })
  })

  it('náhľad importu: obe ceny pri prvých riadkoch, ďalšie počtom; export z aplikácie; bez riadkov s DPH nič', () => {
    expect(vetaDphImportu(undefined)).toBeNull()
    expect(vetaDphImportu({ sadzba: '0.23', pocet: 0, priklady: [], zExportu: false })).toBeNull()
    expect(vetaDphImportu({ sadzba: '0.23', pocet: 0, priklady: [], zExportu: true })).toBe('Súbor je export z aplikácie – ceny v ňom sú bez DPH a neprepočítajú sa.')
    const priklady = [
      { riadok: 2, nazov: 'Baumit Estrich', sDph: '4.1', bezDph: '3.3333' },
      { riadok: 3, nazov: 'Nivelák', sDph: '14.19', bezDph: '11.5366' },
    ]
    expect(nb(vetaDphImportu({ sadzba: '0.23', pocet: 2, priklady, zExportu: false }))).toBe(
      '2 riadky majú ceny s DPH – uložia sa bez DPH (÷ 1,23): Baumit Estrich: 4,10 € s DPH = 3,33 € bez DPH; Nivelák: 14,19 € s DPH = 11,54 € bez DPH.',
    )
    expect(nb(vetaDphImportu({ sadzba: '0.2', pocet: 7, priklady: priklady.slice(0, 1), zExportu: false }))).toBe(
      '7 riadkov má ceny s DPH – uložia sa bez DPH (÷ 1,20): Baumit Estrich: 4,10 € s DPH = 3,33 € bez DPH a 6 ďalších riadkov.',
    )
    expect(nb(vetaDphImportu({ sadzba: '0.23', pocet: 1, priklady: priklady.slice(0, 1), zExportu: false }))).toMatch(/^1 riadok má ceny s DPH/)
  })
})
