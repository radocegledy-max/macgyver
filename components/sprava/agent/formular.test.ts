import { describe, expect, it } from 'vitest'
import type { KrokSkriptu } from '@/lib/agent/kroky'
import { bezKroku, krokTextov, polozkyZRiadkov, poliaTextovKroku, posunKrok, prirazkaDoPola, prirazkaZPola, riadokZKroku, sKrokom, zoradKody } from './formular'

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'

describe('formulár skriptu', () => {
  it('položka kroku ↔ riadok formulára (pravidlá množstva ako v zostave)', () => {
    const r = riadokZKroku({ katalogPolozkaId: A, nazov: 'Snímka', pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '1.1' } }, 'stavba-praca', {
      nazov: 'Penetrácia',
      mj: 'm2',
      aktivna: true,
      modulKod: 'stavba-praca',
    })
    expect(r).toMatchObject({ nazov: 'Penetrácia', mj: 'm2', druh: 'vymera', kod: 'steny', koeficient: '1,1', vInom: false })
    const bezInfo = riadokZKroku({ katalogPolozkaId: B, nazov: 'Silikón', pravidlo: { druh: 'pevne', mnozstvo: '2.5' } }, 'okna', undefined)
    expect(bezInfo).toMatchObject({ nazov: 'Silikón', druh: 'pevne', mnozstvo: '2,5', aktivna: true, vInom: false })
    expect(riadokZKroku({ katalogPolozkaId: B, nazov: 'X', pravidlo: { druh: 'cennik' } }, 'okna', { nazov: 'X', mj: 'ks', aktivna: false, modulKod: 'dvere' })).toMatchObject({ aktivna: false, vInom: true })

    const v = polozkyZRiadkov([r, bezInfo])
    expect(v).toEqual({
      ok: true,
      polozky: [
        { katalogPolozkaId: A, nazov: 'Penetrácia', pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '1.1' } },
        { katalogPolozkaId: B, nazov: 'Silikón', pravidlo: { druh: 'pevne', mnozstvo: '2.5' } },
      ],
    })
    expect(polozkyZRiadkov([])).toEqual({ ok: false, chyby: { polozky: 'Pridajte aspoň jednu položku z cenníka.' } })
    const zle = polozkyZRiadkov([{ ...bezInfo, mnozstvo: 'veľa' }])
    expect(zle.ok).toBe(false)
    expect(Object.keys((zle as { chyby: Record<string, string> }).chyby)).toEqual(['polozky.0.pravidlo.mnozstvo'])
  })

  it('kroky: posun, odstránenie, pridanie a úprava; konfigurátory v poradí čísel', () => {
    const k1: KrokSkriptu = { druh: 'konfiguratory', kody: ['okna'] }
    const k2: KrokSkriptu = { druh: 'prirazka', modul: 'okna', prirazka: '0.25' }
    const k3: KrokSkriptu = { druh: 'texty', modul: 'okna', poznamky: ['A'] }
    expect(posunKrok([k1, k2, k3], 2, -1)).toEqual([k1, k3, k2])
    expect(posunKrok([k1, k2], 0, -1)).toEqual([k1, k2])
    expect(bezKroku([k1, k2, k3], 1)).toEqual([k1, k3])
    expect(sKrokom([k1], k2, null)).toEqual([k1, k2])
    expect(sKrokom([k1, k2], k3, 0)).toEqual([k3, k2])
    expect(zoradKody(['okna', 'stavba-praca'], ['stavba-praca', 'dvere', 'okna'])).toEqual(['stavba-praca', 'okna'])
  })

  it('prirážka v % a texty kroku (iba zaškrtnuté časti)', () => {
    expect(prirazkaDoPola('0.25')).toBe('25')
    expect(prirazkaZPola('12,5')).toEqual({ ok: true, prirazka: '0.125' })
    expect(prirazkaZPola('').ok).toBe(false)
    expect(prirazkaZPola('-3').ok).toBe(false)

    const prazdne = poliaTextovKroku(null)
    expect(prazdne).toMatchObject({ menitPoznamky: false, menitTermin: false, menitPlatby: false, poznamky: [], platby: [] })
    expect(krokTextov('okna', prazdne)).toMatchObject({ ok: false, chyby: { casti: expect.stringMatching(/Vyberte/) } })
    const f = { ...prazdne, menitTermin: true, termin: 'cca 4 týždne', menitPlatby: true, platby: [{ kluc: 'a', podiel: '30', udalost: 'po podpise' }, { kluc: 'b', podiel: '70', udalost: 'po odovzdaní' }] }
    expect(krokTextov('okna', f)).toEqual({
      ok: true,
      krok: {
        druh: 'texty',
        modul: 'okna',
        termin: { rezim: 'dohoda', od: null, do: null, text: 'cca 4 týždne' },
        platby: [
          { podiel: '0.3', udalost: 'po podpise' },
          { podiel: '0.7', udalost: 'po odovzdaní' },
        ],
      },
    })
    const zly = krokTextov('okna', { ...f, platby: [{ kluc: 'a', podiel: '30', udalost: '' }] })
    expect(zly.ok).toBe(false)
    // nezaškrtnuté časti sa nekontrolujú
    expect(krokTextov('okna', { ...prazdne, menitPoznamky: true, poznamky: [{ kluc: 'p', text: 'Ceny bez lešenia.' }], platby: [{ kluc: 'x', podiel: '10', udalost: '' }] })).toEqual({
      ok: true,
      krok: { druh: 'texty', modul: 'okna', poznamky: ['Ceny bez lešenia.'] },
    })
    const zKroku = poliaTextovKroku({ druh: 'texty', modul: 'okna', poznamky: ['A'], platby: [{ podiel: '0.5', udalost: 'záloha' }] })
    expect(zKroku).toMatchObject({ menitPoznamky: true, menitTermin: false, menitPlatby: true, termin: '' })
    expect(zKroku.platby[0]).toMatchObject({ podiel: '50', udalost: 'záloha' })
  })
})
