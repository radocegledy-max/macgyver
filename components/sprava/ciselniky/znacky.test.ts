import { describe, expect, it } from 'vitest'
import { poradieCasti, posun } from './poradie'
import { kodZNazvu, nazovZnacky } from './znacky'

/** Šablóna miestností firmy (názvy ako v Správe). */
const SABLONA = [{ nazov: 'Obývačka' }, { nazov: 'Kuchyňa' }, { nazov: 'Kúpeľňa' }, { nazov: 'WC' }, { nazov: 'Šatník' }, { nazov: '' }]

describe('značky miestností ľudsky (kolo k20 C7 – iba zobrazenie)', () => {
  it('značka = názov miestnosti šablóny bez diakritiky → slovo firmy (malým, skratka veľkými)', () => {
    expect(nazovZnacky('kupelna', SABLONA)).toBe('kúpeľňa')
    expect(nazovZnacky('obyvacka', SABLONA)).toBe('obývačka')
    expect(nazovZnacky('satnik', SABLONA)).toBe('šatník')
    expect(nazovZnacky('wc', SABLONA)).toBe('WC')
  })
  it('značky konfigurátorov bez miestnosti v šablóne zo slovníka; ostatné s medzerami namiesto pomlčiek', () => {
    expect(nazovZnacky('mokra', SABLONA)).toBe('mokrá miestnosť')
    expect(nazovZnacky('vonkajsia')).toBe('vonkajšia')
    expect(nazovZnacky('izba')).toBe('izba')
    expect(nazovZnacky('kuchyna')).toBe('kuchyňa')
    expect(nazovZnacky('wc')).toBe('WC')
    expect(nazovZnacky('pod-strechou', SABLONA)).toBe('pod strechou')
    expect(nazovZnacky('satnik')).toBe('satnik')
  })
  it('technický kód šablóny = jej názov bez diakritiky; číslo miestnosti a kód bez názvu nie', () => {
    expect(kodZNazvu({ kod: 'detska-izba', nazov: 'Detská izba' })).toBe(true)
    expect(kodZNazvu({ kod: 'wc', nazov: 'WC' })).toBe(true)
    expect(kodZNazvu({ kod: 'Obyvacka', nazov: 'Obývačka' })).toBe(true)
    expect(kodZNazvu({ kod: '9.98', nazov: 'Komora' })).toBe(false)
    expect(kodZNazvu({ kod: '1.01', nazov: '' })).toBe(false)
    // k21 B8: kód z názvu s príponou a kód po premenovaní šablóny (formulár ho už nemá) sú technické
    expect(kodZNazvu({ kod: 'pracovna-2', nazov: 'Pracovňa' })).toBe(true)
    expect(kodZNazvu({ kod: 'pracovna', nazov: 'Kancelária' })).toBe(true)
    expect(kodZNazvu({ kod: 'A1', nazov: 'Kancelária' })).toBe(false)
  })
})

describe('poradie časti zoznamu (miestnosti s názvom, kódy bez názvu)', () => {
  const cely = ['a', 'x1', 'b', 'x2', 'c']
  const id = (s: string) => s
  it('nové poradie časti ide na jej miesta, ostatné položky sa nehýbu', () => {
    const cast = posun(['a', 'b', 'c'], 1, 'dole')!
    expect(cast).toEqual(['a', 'c', 'b'])
    expect(poradieCasti(cely, cast, id)).toEqual(['a', 'x1', 'c', 'x2', 'b'])
    expect(poradieCasti(cely, ['x2', 'x1'], id)).toEqual(['a', 'x2', 'b', 'x1', 'c'])
  })
  it('celý zoznam (odpoveď servera) platí, ako je – aj s novou položkou', () => {
    expect(poradieCasti(cely, ['c', 'b', 'a', 'x1', 'x2', 'd'], id)).toEqual(['c', 'b', 'a', 'x1', 'x2', 'd'])
  })
  it('položka časti, ktorá v celom zozname nie je, sa nevloží; položka mimo časti ostane na mieste', () => {
    expect(poradieCasti(cely, ['c', 'z', 'a'], id)).toEqual(['c', 'x1', 'b', 'x2', 'a'])
  })
})
