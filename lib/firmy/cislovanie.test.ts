import { describe, expect, it } from 'vitest'
import {
  chybaObsadenejPredpony,
  chybaTvaruPredpony,
  cisloZakazky,
  dalsieCisloPonuky,
  firmaSPredponou,
  navrhPredpony,
  ukazkaCisla,
  upravPredponu,
  vetaDalsiehoCisla,
  type CislovanieFiriem,
} from './cislovanie'

describe('predpona čísla ponuky', () => {
  it('úprava zadaného textu: okraje, diakritika, veľké písmená', () => {
    expect(upravPredponu('  ab ')).toBe('AB')
    expect(upravPredponu('Čs1')).toBe('CS1')
    expect(upravPredponu('')).toBe('')
  })

  it('tvar: 0 – 6 znakov A – Z a 0 – 9', () => {
    expect(chybaTvaruPredpony('')).toBeNull()
    expect(chybaTvaruPredpony('AB12CD')).toBeNull()
    expect(chybaTvaruPredpony('ABCDEFG')).toBe('Predpona môže mať najviac 6 znakov.')
    expect(chybaTvaruPredpony('A-B')).toBe('Predpona môže mať iba písmená A – Z a číslice, bez medzier a pomlčiek.')
    expect(chybaTvaruPredpony('A B')).not.toBeNull()
    expect(chybaTvaruPredpony('ab')).not.toBeNull()
  })

  it('návrh z názvu: začiatočné písmená prvých dvoch slov bez diakritiky', () => {
    expect(navrhPredpony('MacGuyver Interiéry s. r. o.', [])).toBe('MI')
    expect(navrhPredpony('Ďalšia Fírma', [])).toBe('DF')
    expect(navrhPredpony('Stavby', [])).toBe('S')
    expect(navrhPredpony('ABC s. r. o.', [])).toBe('AS')
    expect(navrhPredpony('4 Izby, s.r.o.', [])).toBe('4I')
    expect(navrhPredpony('  Šťastný–Žltý  ', [])).toBe('SZ')
    expect(navrhPredpony('', [])).toBe('F')
    expect(navrhPredpony(' – . ', [])).toBe('F')
  })

  it('obsadená predpona dostane číslicu (bez ohľadu na veľkosť písmen)', () => {
    expect(navrhPredpony('Druhá firma', ['', 'DF'])).toBe('DF2')
    expect(navrhPredpony('Druhá firma', ['df', 'DF2'])).toBe('DF3')
    expect(navrhPredpony('', new Set(['F']))).toBe('F2')
  })

  it('tvar čísla zákazky a ponuky ako trigger v DB', () => {
    expect(cisloZakazky('', 2026, 7)).toBe('2026-007')
    expect(cisloZakazky('AB', 2026, 1234)).toBe('AB-2026-1234')
    expect(dalsieCisloPonuky('AB', 2026, 0)).toBe('AB-2026-001/1')
    expect(dalsieCisloPonuky('', 2026, 41)).toBe('2026-042/1')
    expect(vetaDalsiehoCisla('MI', 2027, 2)).toBe('Ďalšia ponuka dostane číslo MI-2027-003/1.')
  })

  it('formulár firmy: ukážka z počítadiel, obsadená predpona inou firmou', () => {
    const c: CislovanieFiriem = {
      rok: 2026,
      posledne: { '': 41, AB: 2 },
      firmy: [
        { id: 'a', nazov: 'Prvá', predpona: '' },
        { id: 'b', nazov: 'Druhá', predpona: 'AB' },
      ],
    }
    expect(ukazkaCisla(c, '')).toBe('Ďalšia ponuka dostane číslo 2026-042/1.')
    expect(ukazkaCisla(c, 'AB')).toBe('Ďalšia ponuka dostane číslo AB-2026-003/1.')
    expect(ukazkaCisla(c, 'XY')).toBe('Ďalšia ponuka dostane číslo XY-2026-001/1.')
    expect(firmaSPredponou(c, 'AB', null)?.nazov).toBe('Druhá')
    expect(firmaSPredponou(c, 'AB', 'b')).toBeNull()
    expect(firmaSPredponou(c, '', 'b')?.id).toBe('a')
    expect(chybaObsadenejPredpony('AB', 'Druhá')).toBe('Predponu AB už má firma „Druhá“ – zvoľte inú.')
    expect(chybaObsadenejPredpony('', 'Prvá')).toBe('Bez predpony je už firma „Prvá“ – zadajte predponu.')
  })
})
