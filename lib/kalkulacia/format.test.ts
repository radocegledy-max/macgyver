import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'

import { eur, fcislo, fd, fpr, fq, jeTvarDatumu, mjL, mjMnozne, NB, norm, parseDatum, parseNum, pct, pct2, pctKratko, plural, prirazkaVPoli, tvarBalenia, usd } from './format'

/** text s „_“ namiesto pevnej medzery – čitateľnejšie očakávania */
const s = (text: string) => text.replaceAll('_', NB)

describe('format – dvojice z docs/analyza/dizajn.md §5.1', () => {
  it('eur', () => {
    expect(eur('8893.583232')).toBe(s('8_893,58_€'))
    expect(eur('66131.20735')).toBe(s('66_131,21_€'))
    expect(eur('1234567.891')).toBe(s('1_234_567,89_€'))
    expect(eur('999.995')).toBe(s('1_000,00_€'))
    expect(eur('0.005')).toBe(s('0,01_€'))
    expect(eur('-1234.5')).toBe(s('-1_234,50_€'))
    expect(eur('-0.001')).toBe(s('0,00_€'))
    expect(eur('0')).toBe(s('0,00_€'))
    expect(eur(new Decimal('42.1'))).toBe(s('42,10_€'))
    expect(eur(null)).toBe('—')
  })

  it('usd – náklad AI (2 – 4 desatinné miesta)', () => {
    expect(usd('0.21')).toBe(s('0,21_USD'))
    expect(usd('0.0123')).toBe(s('0,0123_USD'))
    expect(usd('1.5')).toBe(s('1,50_USD'))
    expect(usd('0.000049')).toBe(s('0,00_USD'))
    expect(usd('1234.56789')).toBe(s('1_234,5679_USD'))
  })

  it('pct, pct2 a prirážka v poli', () => {
    expect(pct('0.2')).toBe(s('20,0_%'))
    expect(pct('0.2148')).toBe(s('21,5_%'))
    expect(pct(null)).toBe('—')
    expect(pct2('0.2143586807')).toBe(s('21,44_%'))
    expect(pct2('0.2148032473')).toBe(s('21,48_%'))
    expect(pct2(null)).toBe('—')
    // kolo k25: prirážka a marža vedľa seba – 0 až 2 desatinné miesta
    expect(pctKratko('0.1')).toBe(s('10_%'))
    expect(pctKratko('0.0909090909')).toBe(s('9,09_%'))
    expect(pctKratko(null)).toBe('—')
    expect(prirazkaVPoli('0.2')).toBe('20')
    expect(prirazkaVPoli('0.266')).toBe('26,6')
    expect(prirazkaVPoli('0.2143586807')).toBe('21,44')
  })

  it('množstvo podľa MJ', () => {
    expect(fq('3.7', 'm2')).toBe('3,70')
    expect(fq('2', 'ks')).toBe('2')
    expect(fq('1', 'bm')).toBe('1,00')
    expect(fq('7.7', 'm')).toBe('7,70')
    expect(fq('2.5', 'ks')).toBe('2,5')
    expect(fq('33.155', 'm2')).toBe('33,16')
    expect(fq(null, 'ks')).toBe('')
  })

  it('cena za MJ na 2 alebo 4 desatinné miesta', () => {
    expect(fpr('6.493')).toBe('6,4930')
    expect(fpr('27.576')).toBe('27,5760')
    expect(fpr('0.8')).toBe('0,80')
    expect(fpr('1.4973')).toBe('1,4973')
    expect(fpr('1045')).toBe(s('1_045,00'))
    // tolerancia ako v prototype: vypočítaný nákup cenník − rabat
    expect(fpr('15.49999999938')).toBe('15,50')
    expect(fpr('15.4999')).toBe('15,4999')
    expect(fpr(null)).toBe('')
  })

  it('MJ, dátum, plural', () => {
    expect(mjL('m2')).toBe('m²')
    expect(mjL('')).toBe('—')
    expect(mjL('ks')).toBe('ks')
    expect(fd('2027-03-01')).toBe('1. 3. 2027')
    expect(fd('2026-11-11')).toBe('11. 11. 2026')
    expect(fd('1. 3. 2027')).toBe('')
    expect(fd(null)).toBe('')
  })

  it('dátum z textu: D. M. RRRR (s medzerami aj bez, s nulami) aj RRRR-MM-DD; neexistujúci deň alebo iný tvar → null', () => {
    for (const t of ['1. 3. 2027', '1.3.2027', '01.03.2027', '1.  3.2027', ' 2027-03-01 ']) expect(parseDatum(t), t).toBe('2027-03-01')
    expect(parseDatum('29. 2. 2028')).toBe('2028-02-29')
    expect(parseDatum('2026-12-31')).toBe('2026-12-31')
    for (const t of ['29. 2. 2027', '31. 4. 2027', '0. 1. 2027', '1. 13. 2027', '2027-02-30', '2027-3-1', '1/3/2027', '1. 3. 27', '1. 3.', '', 'dnes']) {
      expect(parseDatum(t), t).toBeNull()
    }
    expect(parseDatum(null)).toBeNull()
    expect(parseDatum(undefined)).toBeNull()
    // tvar dátumu bez kontroly kalendára: neexistujúci deň má tvar, iný zápis nie
    for (const t of ['31. 2. 2027', '29.2.2027', '2027-02-30', '0. 1. 2027', '1. 3. 2027', ' 2027-03-01 ']) expect(jeTvarDatumu(t), t).toBe(true)
    for (const t of ['2027-3-1', '1/3/2027', '1. 3. 27', '1. 3.', '', 'dnes']) expect(jeTvarDatumu(t), t).toBe(false)
    expect(jeTvarDatumu(null)).toBe(false)
    expect(fd(parseDatum('1.3.2027'))).toBe('1. 3. 2027')
    expect(plural(1, 'položka', 'položky', 'položiek')).toBe(s('1_položka'))
    expect(plural(2, 'položka', 'položky', 'položiek')).toBe(s('2_položky'))
    expect(plural(4, 'položka', 'položky', 'položiek')).toBe(s('4_položky'))
    expect(plural(5, 'položka', 'položky', 'položiek')).toBe(s('5_položiek'))
    expect(plural(0, 'položka', 'položky', 'položiek')).toBe(s('0_položiek'))
  })

  it('parseNum', () => {
    expect(parseNum('9 000')).toBe('9000')
    expect(parseNum(s('9_000_€'))).toBe('9000')
    expect(parseNum('9' + String.fromCharCode(0x202f) + '000')).toBe('9000')
    expect(parseNum('12,5 %')).toBe('12.5')
    expect(parseNum('6.4')).toBe('6.4')
    expect(parseNum('36 m²')).toBe('36')
    expect(parseNum('1.234,5')).toBeNull()
    expect(parseNum('')).toBeNull()
    expect(parseNum('   ')).toBeNull()
    expect(parseNum(null)).toBeNull()
    expect(parseNum(undefined)).toBeNull()
    expect(parseNum('abc')).toBeNull()
    expect(parseNum('1e3')).toBeNull()
    expect(parseNum('0x10')).toBeNull()
    expect(parseNum('−5')).toBe('-5')
    expect(parseNum('-0')).toBe('0')
    expect(parseNum('.5')).toBe('0.5')
    expect(parseNum('5.')).toBe('5')
    expect(parseNum('+7,25')).toBe('7.25')
  })

  it('norm', () => {
    expect(norm('Zaokrúhli')).toBe('zaokruhli')
    expect(norm('ŽLTÉ Štvorce, ľad')).toBe('zlte stvorce, lad')
    expect(norm('7 Okná')).toBe('7 okna')
    expect(norm('Čalúnenie, Ľ, Ď, Ň, Š, Ť, Ž, Ĺ, Ŕ, Ä, Ô')).toBe('calunenie, l, d, n, s, t, z, l, r, a, o')
    // symboly palety ostávajú (Main:1513–1517)
    expect(norm('m² Výmery zákazky')).toBe('m² vymery zakazky')
    expect(norm('Σ Zhrnutie')).toBe('σ zhrnutie')
  })

  it('fcislo – rozsah desatinných miest', () => {
    expect(fcislo('1234.5678', 0, 0)).toBe(s('1_235'))
    expect(fcislo('-0.4', 0, 0)).toBe('0')
    expect(fcislo('12345', 0, 2)).toBe(s('12_345'))
    expect(fcislo('1000', 0, 2)).toBe(s('1_000'))
    expect(fcislo('999', 0, 2)).toBe('999')
    expect(fcislo('2.5', 1, 3)).toBe('2,5')
    expect(fcislo('2', 1, 3)).toBe('2,0')
  })

  it('zhoda s Intl sk-SK (U+202F normalizované na U+00A0), bez závislosti na ICU', () => {
    const uzka = new RegExp(String.fromCharCode(0x202f), 'g')
    const hodnoty = ['0', '1', '12.3', '999.99', '1000', '8893.583232', '66131.20735', '-1234.5', '1234567.891', '0.8777']
    for (const [min, max] of [
      [2, 2],
      [1, 1],
      [0, 2],
      [4, 4],
    ] as const) {
      const nf = new Intl.NumberFormat('sk-SK', { minimumFractionDigits: min, maximumFractionDigits: max })
      for (const h of hodnoty) expect(fcislo(h, min, max), `${h} ${min}–${max}`).toBe(nf.format(Number(h)).replace(uzka, NB))
    }
  })
})

describe('tvar balenia (materiál z prác)', () => {
  it('1 · 2 – 4 · 5 a viac, neznáma MJ a necelý počet bez skloňovania', () => {
    const t = (mj: string, n: string) => tvarBalenia(mj, n).replace(NB, ' ')
    expect([t('vrece', '1'), t('vrece', '2'), t('vrece', '4'), t('vrece', '10')]).toEqual(['1 vrece', '2 vrecia', '4 vrecia', '10 vriec'])
    expect([t('kanister', '2'), t('vedro', '6'), t('plechovka', '2'), t('kartuša', '3'), t('platňa', '9'), t('rol', '1'), t('set', '1'), t('sada', '5'), t('ks', '84')]).toEqual([
      '2 kanistre',
      '6 vedier',
      '2 plechovky',
      '3 kartuše',
      '9 platní',
      '1 rolka',
      '1 set',
      '5 sád',
      '84 ks',
    ])
    expect([t('vrece', '0'), t('kg', '25'), t('m2', '2.5'), t('vrece', '1.5')]).toEqual(['0 vriec', '25 kg', '2,5 m²', '1,5 vrece'])
    expect(tvarBalenia('vrece', new Decimal(1000))).toBe(`1${NB}000${NB}vriec`)
  })

  it('MJ v množnom čísle bez počtu', () => {
    expect([mjMnozne('vrece'), mjMnozne('kanister'), mjMnozne('rol'), mjMnozne('ks'), mjMnozne('kg'), mjMnozne('m2')]).toEqual(['vrecia', 'kanistre', 'rolky', 'ks', 'kg', 'm²'])
  })
})
