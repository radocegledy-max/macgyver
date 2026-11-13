import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { cipyNaVlozenie, dovodPouzitia, kodZNazvu, navrhNovejVymery, navrhOdstranenia, navrhVyrazu, pohladVymer } from './vymery'

let rozpocet: Rozpocet
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

function po(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

const karty = (r: Rozpocet) => pohladVymer(r, vypocitajZakazku(r))

describe('karty výmer (Main:1424–1431)', () => {
  it('9 výmer v poradí dizajnu so štítkom zadaná / odvodená a hodnotou', () => {
    expect(karty(rozpocet).map((k) => [k.nazov, k.druh, k.hodnota])).toEqual([
      ['Plocha stien', 'zadaná', '72,80'],
      ['Plocha stropov', 'zadaná', '36,00'],
      ['Podlaha – laminát', 'zadaná', '30,24'],
      ['Dlažba 60 × 60', 'zadaná', '6,40'],
      ['Podlahy spolu', 'odvodená', '36,64'],
      ['Obklad 120 × 60', 'zadaná', '14,30'],
      ['Mozaika 30 × 30', 'zadaná', '2,50'],
      ['Maľba zelená', 'zadaná', '13,20'],
      ['Maľba biela', 'odvodená', '95,60'],
    ])
    expect(karty(rozpocet)[0]?.mj).toBe('m²')
  })

  it('odvodená výmera ako čipy výrazu (Steny + Stropy − Zelená)', () => {
    const biela = karty(rozpocet).find((k) => k.kod === 'malba_biela')
    expect(biela?.casti.map((c) => c.text)).toEqual(['Steny', '+', 'Stropy', '−', 'Zelená'])
    expect(biela?.casti.filter((c) => c.druh === 'vymera').length).toBe(3)
  })

  it('naviazané položky so štítkom modulu; ručne prepísaná väzba (R1: vzor má všetky väzby aktívne)', () => {
    const steny = karty(rozpocet)[0]
    expect(steny?.pocet).toBe('Naviazané položky: 5')
    expect(steny?.polozky.map((p) => p.tag)).toEqual(Array(5).fill('1 · Stavba – práca'))
    expect(steny?.polozky[0]).toMatchObject({ nazov: 'Odstránenie starej omietky vo všetkých miestnostiach', modul: 'stavba-praca' })
    const id = steny?.polozky[1]?.id as string
    const r = po(rozpocet, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id, zmeny: { vazbaPrerusena: true, mnozstvo: '70' } }])
    const prepisana = karty(r)[0]
    expect(prepisana?.pocet).toBe('Naviazané položky: 4 (+1 prepísaná)')
    expect(prepisana?.polozky[1]).toMatchObject({ tag: 'ručne prepísané', prerusena: true })
  })

  it('zmena výmery prepočíta odvodenú (steny 80 → biela 102,80)', () => {
    const r = po(rozpocet, [{ typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } }])
    expect(karty(r).find((k) => k.kod === 'malba_biela')?.hodnota).toBe('102,80')
  })

  it('dôvod, prečo sa použitá výmera nedá odstrániť', () => {
    expect(dovodPouzitia(rozpocet, 'steny')).toBe('Výmeru nemožno odstrániť – je na ňu naviazaných 5 položiek a používa ju výraz výmery „Maľba biela“.')
    expect(dovodPouzitia(rozpocet, 'malba_biela')).toBe('Výmeru nemožno odstrániť – je na ňu naviazaná 1 položka.')
    expect(dovodPouzitia(rozpocet, 'dlazba')).toBe('Výmeru nemožno odstrániť – sú na ňu naviazané 2\u00A0položky a používa ju výraz výmery „Podlahy spolu“.')
    expect(navrhOdstranenia(rozpocet, 'steny')).toMatchObject({ ok: false, pole: 'vymera' })
    expect(navrhOdstranenia(rozpocet, 'neznama')).toMatchObject({ ok: false, chyba: 'Výmera už v zákazke nie je.' })
  })
})

describe('úpravy výmer (R10)', () => {
  it('kód z názvu: bez diakritiky, jedinečný, nezačína číslicou', () => {
    expect(kodZNazvu('Plocha kuchyne', [])).toBe('plocha_kuchyne')
    expect(kodZNazvu('Plocha kuchyne', ['plocha_kuchyne', 'plocha_kuchyne_2'])).toBe('plocha_kuchyne_3')
    expect(kodZNazvu('2. poschodie – steny', [])).toBe('v_2_poschodie_steny')
    expect(kodZNazvu('–––', [])).toBe('vymera')
  })

  it('pridanie zadanej výmery s hodnotou (čiarka) a bez hodnoty; potom sa dá odstrániť', () => {
    const z = navrhNovejVymery(rozpocet, { nazov: 'Plocha kuchyne', odvodena: false, hodnota: '12,5', vyraz: '' })
    expect(z).toEqual({
      ok: true,
      operacie: [{ typ: 'vymera.pridaj', vymera: { kod: 'plocha_kuchyne', nazov: 'Plocha kuchyne', mj: 'm2', hodnota: '12.5', vyraz: null } }],
    })
    const r = po(rozpocet, z.ok ? z.operacie : [])
    expect(karty(r).at(-1)).toMatchObject({ nazov: 'Plocha kuchyne', hodnota: '12,50', pocet: 'Naviazané položky: 0', pouzita: null })
    expect(navrhOdstranenia(r, 'plocha_kuchyne')).toEqual({ ok: true, operacie: [{ typ: 'vymera.odstran', kod: 'plocha_kuchyne' }] })
    expect(navrhNovejVymery(rozpocet, { nazov: 'Bez hodnoty', odvodena: false, hodnota: '', vyraz: '' })).toMatchObject({
      ok: true,
      operacie: [{ vymera: { hodnota: null } }],
    })
  })

  it('dĺžková výmera (bm) z konfigurátora dostane zvolenú jednotku; karta ju ukáže', () => {
    const z = navrhNovejVymery(rozpocet, { nazov: 'Obvod kúpeľne', odvodena: false, hodnota: '9,6', vyraz: '', mj: 'bm' })
    expect(z).toMatchObject({ ok: true, operacie: [{ typ: 'vymera.pridaj', vymera: { kod: 'obvod_kupelne', mj: 'bm', hodnota: '9.6' } }] })
    expect(karty(po(rozpocet, z.ok ? z.operacie : [])).at(-1)).toMatchObject({ nazov: 'Obvod kúpeľne', mj: 'bm' })
  })

  it('pridanie odvodenej výmery s výrazom; hodnota z enginu', () => {
    const z = navrhNovejVymery(rozpocet, { nazov: 'Steny a stropy', odvodena: true, hodnota: '', vyraz: 'steny + stropy' })
    const r = po(rozpocet, z.ok ? z.operacie : [])
    expect(karty(r).at(-1)).toMatchObject({ kod: 'steny_a_stropy', druh: 'odvodená', hodnota: '108,80' })
    expect(dovodPouzitia(r, 'steny')).toContain('„Maľba biela“, „Steny a stropy“')
  })

  it('chyby formulára a výrazu sú zrozumiteľné a s miestom chyby', () => {
    expect(navrhNovejVymery(rozpocet, { nazov: ' ', odvodena: false, hodnota: '', vyraz: '' })).toMatchObject({ ok: false, pole: 'nazov' })
    expect(navrhNovejVymery(rozpocet, { nazov: 'x'.repeat(201), odvodena: false, hodnota: '', vyraz: '' })).toMatchObject({ ok: false, pole: 'nazov' })
    expect(navrhNovejVymery(rozpocet, { nazov: 'plocha stien', odvodena: false, hodnota: '', vyraz: '' })).toEqual({
      ok: false,
      chyba: 'Výmera „plocha stien“ už v zákazke je.',
      pole: 'nazov',
    })
    expect(navrhNovejVymery(rozpocet, { nazov: 'A', odvodena: false, hodnota: '-3', vyraz: '' })).toMatchObject({ ok: false, pole: 'hodnota' })
    expect(navrhNovejVymery(rozpocet, { nazov: 'A', odvodena: false, hodnota: 'abc', vyraz: '' })).toMatchObject({ ok: false, pole: 'hodnota' })
    const neznama = navrhNovejVymery(rozpocet, { nazov: 'A', odvodena: true, hodnota: '', vyraz: 'steny + kuchyna' })
    expect(neznama).toMatchObject({ ok: false, pole: 'vyraz', pozicia: 8, dlzka: 7 })
    expect(!neznama.ok && neznama.chyba).toMatch(/kuchyna/)
    expect(navrhNovejVymery(rozpocet, { nazov: 'A', odvodena: true, hodnota: '', vyraz: 'steny +' })).toMatchObject({ ok: false, pole: 'vyraz' })
    expect(navrhNovejVymery(rozpocet, { nazov: 'A', odvodena: true, hodnota: '', vyraz: '' })).toMatchObject({ ok: false, pole: 'vyraz' })
  })

  it('úprava výrazu: platný, rovnaký, cyklus, neznáma výmera', () => {
    expect(navrhVyrazu(rozpocet, 'podlahy_spolu', 'podlaha_laminat + dlazba + 2')).toEqual({
      ok: true,
      operacie: [{ typ: 'vymera.uprav', kod: 'podlahy_spolu', zmeny: { vyraz: 'podlaha_laminat + dlazba + 2' } }],
    })
    expect(navrhVyrazu(rozpocet, 'podlahy_spolu', ' podlaha_laminat + dlazba ')).toEqual({ ok: true, operacie: [] })
    const cyklus = navrhVyrazu(rozpocet, 'podlahy_spolu', 'malba_biela + podlahy_spolu')
    expect(cyklus).toMatchObject({ ok: false, pole: 'vyraz' })
    expect(navrhVyrazu(rozpocet, 'neznama', 'steny')).toMatchObject({ ok: false, pole: 'vymera' })
  })

  it('čipy na vloženie do výrazu bez upravovanej výmery', () => {
    const cipy = cipyNaVlozenie(rozpocet, 'malba_biela')
    expect(cipy[0]).toEqual({ kod: 'steny', text: 'Steny' })
    expect(cipy.some((c) => c.kod === 'malba_biela')).toBe(false)
    expect(cipyNaVlozenie(rozpocet, null)).toHaveLength(9)
  })
})
