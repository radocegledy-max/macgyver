/**
 * Väzba medzi modulmi (docs/KONFIGURATOR-MATERIAL.md §4, §5): zmena 01 zosúladí riadky 02 v tej istej dávke,
 * doplnenie dávky pri zapnutí zdroja, idempotencia, miestnosti, strážca (odmietnutie s modulom 02), snímka cien.
 */
import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, idKatalogu01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_02_ID, definicie0102, idKatalogu02, konfig01, konfig02, rozpocet0102, snimka02, vyskyt } from '@/lib/testy/material'
import { chybaStrazcu, overGenerovaneRiadky, potrebneNaOverenie } from './overenie'
import { ChybaZosuladenia, doplnZavisle, operacieKonfiguratora, pouziteKatalogy, snimkaVolieb, zavisleModuly, zosuladModul } from './zosuladenie'

const DEF = definicie0102()
const AKTIVNE = { 'stavba-praca': DEFINICIA_01_ID, 'stavba-material': DEFINICIA_02_ID }
let n = 0
const noveId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}
const m02 = (r: Rozpocet) => r.moduly.find((m) => m.kod === 'stavba-material') as Rozpocet['moduly'][number]
const riadky02 = (r: Rozpocet) => m02(r).polozky.map((p) => [p.konfigKluc, p.predmet, p.mnozstvo])

const niv = (hr: string) => konfig01({ nivelizacia: [vyskyt('n1', { miestnosti: ['m1'], parametre: { hr } })] })

/** Rozpočet s nivelizáciou v 01 a skupinou materiálu na nivelizáciu v 02 (oba zosúladené). */
function zaklad(): Rozpocet {
  const r0 = rozpocet0102()
  const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: niv('h3') }, noveId))
  return aplikuj(r1, operacieKonfiguratora(r1, DEF, { modul: 'stavba-material', konfig: konfig02({ matNivelizacia: [vyskyt('g1')] }) }, noveId))
}

describe('zosúladenie závislého modulu', () => {
  const r = zaklad()

  it('výsledok prvých dvoch klikov: riadky 02 z práce 01', () => {
    // Obývačka 21,84 m² × 3 mm × 1,6 kg = 104,832 × 1,1 = 115,3152 ÷ 25 → 5 vriec; 21,84 × 0,15 = 3,276 × 1,1 ÷ 5 → 1
    expect(riadky02(r)).toEqual([
      ['g1:hmota', 'Samonivelizačná hmota – nivelizácia', '5'],
      ['g1:pen', 'Penetrácia hĺbková – nivelizácia', '1'],
    ])
    expect(zavisleModuly(r, DEF)).toEqual(['stavba-material'])
    expect(zavisleModuly(r, DEF, ['stavba-praca'])).toEqual(['stavba-material'])
    expect(zavisleModuly(r, DEF, ['stavba-material'])).toEqual([])
    expect(zavisleModuly(r, {})).toEqual([])
  })

  it('zmena hrúbky v 01 = riadky 02 v tej istej dávke; jedno Vrátiť vráti oboje; idempotencia', () => {
    const ops = operacieKonfiguratora(r, DEF, { modul: 'stavba-praca', konfig: niv('h10') }, noveId)
    expect(ops.filter((o) => 'modul' in o && o.modul === 'stavba-material').map((o) => o.typ)).toEqual(['polozka.uprav'])
    const v = aplikujDavku(r, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    // 21,84 × 10 × 1,6 = 349,44 × 1,1 = 384,384 ÷ 25 → 16 vriec
    expect(riadky02(v.rozpocet)[0]).toEqual(['g1:hmota', 'Samonivelizačná hmota – nivelizácia', '16'])
    expect(zosuladModul(v.rozpocet, DEF, 'stavba-material', noveId)).toEqual([])
    expect(doplnZavisle(r, DEF, ops, noveId)).toEqual(ops)
    expect(aplikuj(v.rozpocet, v.inverzne)).toEqual(r)
    expect(chybaStrazcu(r, v.rozpocet, DEF, AKTIVNE)).toBeNull()
  })

  it('vypnutie 01 (krok 1, Ponuka) doplní zosúladenie 02 – skupina stíšená; zapnutie ju vráti', () => {
    const vypni: Operacia[] = [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }]
    const ops = doplnZavisle(r, DEF, vypni, noveId)
    expect(ops.map((o) => o.typ)).toEqual(['modul.uprav', 'polozka.odstran', 'polozka.odstran'])
    const vypnute = aplikuj(r, ops)
    expect(riadky02(vypnute)).toEqual([])
    expect(m02(vypnute).konfig?.dlazdice.matNivelizacia?.vyskyty).toHaveLength(1)
    expect(overGenerovaneRiadky(r, vypnute, DEF, AKTIVNE)).toBeNull()
    // bez doplnenia strážca odmietne – s modulom 02 a ako závislý (zmenil sa iba zdroj)
    expect(chybaStrazcu(r, aplikuj(r, vypni), DEF, AKTIVNE)).toEqual({ sprava: 'Riadok vzniká z voľby konfigurátora – zmeňte voľbu.', modul: 'stavba-material', zavisla: true })
    const zapni = doplnZavisle(vypnute, DEF, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: true } }], noveId)
    expect(riadky02(aplikuj(vypnute, zapni)).map((x) => x[0])).toEqual(['g1:hmota', 'g1:pen'])
  })

  it('doplnenie bez zmeny zdroja, bez závislých modulov, prázdna a neplatná dávka = dávka bez zmeny', () => {
    const ina: Operacia[] = [{ typ: 'modul.uprav', modul: 'stavba-material', zmeny: { prirazka: '0.2' } }]
    expect(doplnZavisle(r, DEF, ina, noveId)).toEqual(ina)
    expect(doplnZavisle(rozpocet0102(), DEF, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }], noveId)).toHaveLength(1)
    expect(doplnZavisle(r, DEF, [], noveId)).toEqual([])
    const zla: Operacia[] = [{ typ: 'modul.uprav', modul: 'neexistuje', zmeny: { zapnuty: false } }]
    expect(doplnZavisle(r, DEF, zla, noveId)).toEqual(zla)
  })

  it('zmena miestností zosúladí 01 aj 02 v jednej dávke', () => {
    const ops = operacieKonfiguratora(r, DEF, { miestnosti: [{ typ: 'miestnost.uprav', kod: 'm1', zmeny: { sirka: '10' } }] }, noveId)
    const po = aplikuj(r, ops)
    // 5,2 × 10 = 52 m² × 3 × 1,6 = 249,6 × 1,1 = 274,56 ÷ 25 → 11
    expect(riadky02(po)[0]?.[2]).toBe('11')
    expect(chybaStrazcu(r, po, DEF, AKTIVNE)).toBeNull()
  })

  it('chýbajúca revízia zdroja = chyba zosúladenia (riadky 02 sa nezmažú) aj odmietnutie strážcom', () => {
    const bez01 = { [DEFINICIA_02_ID]: DEF[DEFINICIA_02_ID]! }
    expect(() => zosuladModul(r, bez01, 'stavba-material', noveId)).toThrow(ChybaZosuladenia)
    const zmena = aplikuj(r, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }])
    expect(chybaStrazcu(r, zmena, bez01, AKTIVNE)).toEqual({ sprava: 'Konfigurátor, z ktorého sa materiál ráta, nie je načítaný – načítajte stránku znova.', modul: 'stavba-material', zavisla: true })
    expect(chybaStrazcu(r, zmena, {}, AKTIVNE)).toBeNull()
  })

  it('strážca: zmena volieb 02 s chybnými riadkami = neplatné (nie závislý konflikt); čo načítať', () => {
    const k = m02(r).konfig!
    const zle = aplikuj(r, [{ typ: 'konfig.nastav', modul: 'stavba-material', konfig: { ...k, dlazdice: {} } }])
    expect(chybaStrazcu(r, zle, DEF, AKTIVNE)).toMatchObject({ modul: 'stavba-material', zavisla: false })
    expect(potrebneNaOverenie(r, zle)).toEqual({ kontrola: true, definicie: [DEFINICIA_01_ID, DEFINICIA_02_ID].sort(), aktivneModuly: [] })
    // zmena zapnutia 01 pri module 02 s voľbami = treba kontrolu (aj keď 01 sám riadky nemení)
    const vypnute = aplikuj(r, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }])
    expect(potrebneNaOverenie(r, vypnute).kontrola).toBe(true)
    // bez iného modulu s voľbami zmena zapnutia kontrolu nepotrebuje (01 bez zmeny)
    const iba01 = { ...r, moduly: r.moduly.filter((m) => m.kod === 'stavba-praca') }
    expect(potrebneNaOverenie(iba01, aplikuj(iba01, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }])).kontrola).toBe(false)
  })
})

describe('snímka cien závislého modulu', () => {
  it('všetky položky skupiny bez ohľadu na podmienku práce (YTONG 150 pri hrúbke 10 cm); názov iba pri riadkoch materiálu', () => {
    const k = konfig02({ matPriecky: [vyskyt('g1')] })
    const pouzite = pouziteKatalogy(DEF[DEFINICIA_02_ID]!, k)
    for (const n of ['YTONG 50', 'YTONG 75', 'YTONG 100', 'YTONG 125', 'YTONG 150', 'Lepidlo YTONG', 'SDK Rigips biely', 'CD - 100 profil', 'PUR pena']) {
      expect(pouzite.has(idKatalogu02(n))).toBe(true)
    }
    const s = snimkaVolieb(DEF[DEFINICIA_02_ID]!, k, snimka02())
    expect(s[idKatalogu02('YTONG 150')]?.nazov).toBe('YTONG 150')
    // 01: názov zo snímky cenníka sa do volieb nedostane (snímky 01 bez zmeny)
    const s01 = konfig01({ kontajner: [vyskyt('k')] })
    const sNazvom = { [idKatalogu01('Prenájom a odvoz kontajnera na odpad')]: { ...s01.ceny[idKatalogu01('Prenájom a odvoz kontajnera na odpad')]!, nazov: 'Prenájom a odvoz kontajnera na odpad' } }
    expect(snimkaVolieb(DEF[DEFINICIA_01_ID]!, { ...s01, ceny: {} }, sNazvom)).toEqual({ [idKatalogu01('Prenájom a odvoz kontajnera na odpad')]: s01.ceny[idKatalogu01('Prenájom a odvoz kontajnera na odpad')] })
  })
})
