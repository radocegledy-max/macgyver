import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, novaPolozka, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { novyModul } from '@/lib/testy/tvorba'
import { CHYBA_GENEROVANEHO, overGenerovaneRiadky, potrebneNaOverenie } from './overenie'
import { operacieKonfiguratora, type Definicie } from './zosuladenie'

const DEF = { [DEFINICIA_01_ID]: definicia01() }
const AKTIVNE = { 'stavba-praca': DEFINICIA_01_ID }
const vyskyt = (id: string, x: Partial<Vyskyt> = {}): Vyskyt => ({ id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })
const konfig = (dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}) =>
  prazdnyKonfig({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])), ...x })
let n = 0
const noveId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

function aplikuj(r: Rozpocet, ops: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}
/** stav pred, stav po a výsledok strážcu */
function over(r: Rozpocet, ops: Operacia[], aktivne: Record<string, string | null> = AKTIVNE, definicie: Definicie = DEF) {
  return overGenerovaneRiadky(r, aplikuj(r, ops), definicie, aktivne)
}

const r0 = rozpocet01()
const k1 = konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m5', 'm6'] })] })
const prvy = operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: k1 }, noveId)
const r1 = aplikuj(r0, prvy)
const hl = r1.moduly[0]!.polozky[0]!

describe('strážca generovaných riadkov', () => {
  it('úplná dávka zo zosúladenia prejde; čo treba načítať', () => {
    expect(over(r0, prvy)).toBeNull()
    expect(potrebneNaOverenie(r0, r1)).toEqual({ kontrola: true, definicie: [DEFINICIA_01_ID], aktivneModuly: ['stavba-praca'] })
    expect(potrebneNaOverenie(r1, r1)).toEqual({ kontrola: false, definicie: [], aktivneModuly: [] })
    const zmena = operacieKonfiguratora(r1, DEF, { modul: 'stavba-praca', konfig: konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m5'] })] }) }, noveId)
    expect(over(r1, zmena)).toBeNull()
    expect(over(r1, operacieKonfiguratora(r1, DEF, { miestnosti: [{ typ: 'miestnost.uprav', kod: 'm5', zmeny: { sirka: '2' } }] }, noveId))).toBeNull()
  })

  it('odmietne ručnú úpravu a odstránenie generovaného riadku; poznámky, výkres a presun dovolí', () => {
    expect(over(r1, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: hl.id, zmeny: { predmet: 'Iný' } }])).toBe(CHYBA_GENEROVANEHO)
    expect(over(r1, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: hl.id, zmeny: { nakupMj: '1' } }])).toBe(CHYBA_GENEROVANEHO)
    expect(over(r1, [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: hl.id }])).toBe(CHYBA_GENEROVANEHO)
    expect(over(r1, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: hl.id, zmeny: { poznamka: 'a', internaPoznamka: 'b', vykres: 'V-2' } }])).toBeNull()
    expect(over(r1, [{ typ: 'polozka.presun', modul: 'stavba-praca', id: hl.id, sekciaId: hl.sekciaId, za: null }])).toBeNull()
    // ručná (pôvodná) položka v module s voľbami sa nekontroluje
    expect(over(r1, [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: hl.sekciaId, polozka: novaPolozka('r1', { predmet: 'Ručná' }) }])).toBeNull()
  })

  it('odmietne falošný konfigKluc (v module s voľbami aj bez nich) a zmenu miestností bez zosúladenia', () => {
    const falosny = novaPolozka('f1', { predmet: 'Falošná', konfigKluc: 'd1:nieco' })
    expect(over(r1, [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: hl.sekciaId, polozka: falosny }])).toBe(CHYBA_GENEROVANEHO)
    const sDruhym: Rozpocet = { ...r1, moduly: [...r1.moduly, novyModul({ kod: 'iny' })] }
    expect(over(sDruhym, [{ typ: 'polozka.pridaj', modul: 'iny', sekciaId: 's1', polozka: falosny }])).toBe(CHYBA_GENEROVANEHO)
    expect(over(r1, [{ typ: 'miestnost.uprav', kod: 'm5', zmeny: { sirka: '2' } }])).toBe(CHYBA_GENEROVANEHO)
    // zmena miestností bez modulov s voľbami sa nekontroluje
    expect(over(r0, [{ typ: 'miestnost.uprav', kod: 'm5', zmeny: { sirka: '2' } }])).toBeNull()
  })

  it('prechody revízie: null → aktívna áno (aj s pôvodnými položkami), iná nie, zmena revízie nie, späť na null iba bez generovaných riadkov', () => {
    const sPovodnymi = aplikuj(r0, [
      { typ: 'sekcia.pridaj', modul: 'stavba-praca', sekcia: { id: 's1', nazov: 'Práce búracie' } },
      { typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: 's1', polozka: novaPolozka('p1', { predmet: 'Pôvodná' }) },
    ])
    expect(over(sPovodnymi, [{ typ: 'konfig.nastav', modul: 'stavba-praca', konfig: prazdnyKonfig() }])).toBeNull()
    expect(over(r0, prvy, { 'stavba-praca': null })).toBe('Konfigurátor má novšiu podobu – načítajte stránku znova.')
    const ina = '22222222-2222-4222-8222-222222222222'
    const dalsia = { ...DEF, [ina]: definicia01() }
    expect(over(r1, [{ typ: 'konfig.nastav', modul: 'stavba-praca', konfig: { ...r1.moduly[0]!.konfig!, definiciaId: ina } }], AKTIVNE, dalsia)).toBe(
      'Zákazka ostáva na svojej podobe konfigurátora – revíziu nemožno zmeniť.',
    )
    expect(over(r1, [{ typ: 'konfig.nastav', modul: 'stavba-praca', konfig: null }])).toBe(CHYBA_GENEROVANEHO)
    expect(over(r1, operacieKonfiguratora(r1, DEF, { modul: 'stavba-praca', konfig: null }, noveId))).toBeNull()
    // revízia iného modulu alebo neznáma
    expect(over(r0, prvy, AKTIVNE, {})).toBe('Definícia konfigurátora pre tento modul neexistuje.')
    expect(over(r0, prvy, AKTIVNE, { [DEFINICIA_01_ID]: { ...definicia01(), modulKod: 'podlaha' } })).toBe('Definícia konfigurátora pre tento modul neexistuje.')
  })
})
