import { describe, expect, it } from 'vitest'
import type { PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { chybyFormulara, formularZoZostavy, posunRiadok, riadokZCennika, vstupFormulara, zmenDruh, zmenenyFormular } from './formularZostavy'

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const zostava: Zostava = {
  id: ID(100),
  modulKod: 'podlaha',
  nazov: 'Laminát',
  popis: 'S rezervou',
  poradie: 1,
  aktivna: true,
  verziaRiadku: 3,
  zmenene: { kedy: '2026-11-13T08:00:00.000Z', kto: 'Eva' },
  polozky: [
    { id: 'a', katalogPolozkaId: ID(1), poradie: 1, pravidlo: { druh: 'vymera', kod: 'podlaha_laminat', koeficient: '1.1' }, predvolene: true, skupina: '', nazov: 'Laminát', mj: 'm2', sekcia: 'Materiál', modulKod: 'podlaha', aktivna: true },
    { id: 'b', katalogPolozkaId: ID(2), poradie: 2, pravidlo: { druh: 'pevne', mnozstvo: '2.5' }, predvolene: false, skupina: 'Lišty', nazov: 'Lišta', mj: 'ks', sekcia: 'Materiál', modulKod: 'okna', aktivna: false },
    { id: 'c', katalogPolozkaId: ID(3), poradie: 3, pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '1' }, predvolene: true, skupina: '', nazov: 'Penetrácia', mj: 'm2', sekcia: '', modulKod: 'podlaha', aktivna: true },
    { id: 'd', katalogPolozkaId: ID(4), poradie: 4, pravidlo: { druh: 'cennik' }, predvolene: true, skupina: '', nazov: 'Podložka', mj: 'bal', sekcia: 'Materiál', modulKod: 'podlaha', aktivna: true },
  ],
}

const kp = (id: string, zmena: Partial<PolozkaKonfiguratora> = {}): PolozkaKonfiguratora => ({
  id,
  nazov: 'Soklová lišta',
  mj: 'bm',
  udaje: {},
  dodavatel: null,
  predvoleneMnozstvo: null,
  predvolenaVazba: null,
  cena: null,
  kod: null,
  modulKod: 'podlaha',
  sekcia: 'Materiál',
  poradie: 0,
  cenaPlatiOd: null,
  rezim: 'bezCeny',
  nakupMj: null,
  predajMj: null,
  staraCena: false,
  obrazok: null,
  ...zmena,
})

describe('formulár zostavy', () => {
  const cennik = new Map([[ID(4), kp(ID(4), { predvolenaVazba: 'podlahy_spolu' })]])

  it('zostava → polia (čísla ako v poliach, koeficient 1 prázdny) a späť na vstup servera', () => {
    const f = formularZoZostavy(zostava, cennik)
    expect(f.polozky.map((r) => [r.druh, r.mnozstvo, r.kod, r.koeficient, r.vInom, r.aktivna, r.predvolenaVazba])).toEqual([
      ['vymera', '', 'podlaha_laminat', '1,1', false, true, null],
      ['pevne', '2,5', '', '', true, false, null],
      ['vymera', '', 'steny', '', false, true, null],
      ['cennik', '', '', '', false, true, 'podlahy_spolu'],
    ])
    expect(vstupFormulara(f)).toEqual({
      nazov: 'Laminát',
      popis: 'S rezervou',
      aktivna: true,
      polozky: [
        { katalogPolozkaId: ID(1), pravidlo: { druh: 'vymera', kod: 'podlaha_laminat', koeficient: '1,1' }, predvolene: true, skupina: '' },
        { katalogPolozkaId: ID(2), pravidlo: { druh: 'pevne', mnozstvo: '2,5' }, predvolene: false, skupina: 'Lišty' },
        { katalogPolozkaId: ID(3), pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '' }, predvolene: true, skupina: '' },
        { katalogPolozkaId: ID(4), pravidlo: { druh: 'cennik' }, predvolene: true, skupina: '' },
      ],
    })
    expect(zmenenyFormular(f, f)).toBe(false)
    expect(zmenenyFormular(f, { ...f, polozky: posunRiadok(f.polozky, 0, 1) })).toBe(true)
    expect(chybyFormulara(f)).toEqual({})
  })

  it('zmena druhu navrhne kód z predvolenej väzby a 1 ks; nový riadok z cenníka; posun na okraji bez zmeny', () => {
    const f = formularZoZostavy(zostava, cennik)
    const podlozka = f.polozky[3]!
    expect(zmenDruh(podlozka, 'vymera')).toMatchObject({ druh: 'vymera', kod: 'podlahy_spolu' })
    expect(zmenDruh(podlozka, 'pevne')).toMatchObject({ druh: 'pevne', mnozstvo: '1' })
    expect(zmenDruh(f.polozky[1]!, 'pevne').mnozstvo).toBe('2,5')
    expect(zmenDruh(f.polozky[0]!, 'cennik').druh).toBe('cennik')
    expect(zmenDruh({ ...podlozka, predvolenaVazba: null }, 'vymera').kod).toBe('')
    expect(riadokZCennika(kp(ID(9)))).toMatchObject({ katalogPolozkaId: ID(9), druh: 'cennik', predvolene: true, aktivna: true, vInom: false })
    expect(posunRiadok([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
    expect(posunRiadok([1, 2, 3], 2, 1)).toEqual([1, 2, 3])
    expect(posunRiadok([1, 2, 3], 1, -1)).toEqual([2, 1, 3])
    expect(posunRiadok([1, 2, 3], 5, -1)).toEqual([1, 2, 3])
  })

  it('hlášky pri poliach podľa cesty (prvá pre pole)', () => {
    const f = formularZoZostavy(zostava, cennik)
    const zle = {
      ...f,
      nazov: ' ',
      polozky: [
        { ...f.polozky[0]!, koeficient: '0' },
        { ...f.polozky[1]!, mnozstvo: 'abc' },
        { ...f.polozky[2]!, kod: 'Zlý kód' },
      ],
    }
    expect(Object.keys(chybyFormulara(zle))).toEqual(['nazov', 'polozky.0.pravidlo.koeficient', 'polozky.1.pravidlo.mnozstvo', 'polozky.2.pravidlo.kod'])
  })
})
