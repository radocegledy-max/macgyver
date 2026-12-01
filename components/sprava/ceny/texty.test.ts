import { describe, expect, it } from 'vitest'
import {
  mesiacovZTextu,
  pocetStarych,
  poliaSpolocnych,
  textRabatov,
  textSpolocnych,
  textStarychCien,
  textUlozeniaSpolocnych,
  textVlastnych,
  vetaZadaniaCien,
  vPoli,
  zmenaZadaniaCien,
  zmenySpolocnych,
} from './texty'

const NB = ' '
const PRAVIDLA = { predvolenaPrirazka: '0.2', minimalnaPrirazka: null, sadzbaDph: '0.23' }

describe('Spoločné prirážky a DPH', () => {
  it('polia z pravidiel v percentách, prázdne minimum', () => {
    expect(poliaSpolocnych(PRAVIDLA)).toEqual({ predvolenaPrirazka: '20', minimalnaPrirazka: '', sadzbaDph: '23' })
    expect(vPoli('0.125')).toBe('12,5')
    expect(vPoli(null)).toBe('')
  })
  it('na server idú iba zmenené polia (medzery na okrajoch nie sú zmena)', () => {
    expect(zmenySpolocnych({ predvolenaPrirazka: ' 20 ', minimalnaPrirazka: '', sadzbaDph: '23' }, PRAVIDLA)).toEqual({})
    expect(zmenySpolocnych({ predvolenaPrirazka: '20', minimalnaPrirazka: '15', sadzbaDph: '20' }, PRAVIDLA)).toEqual({ minimalnaPrirazka: '15', sadzbaDph: '20' })
  })
  it('spoločná hodnota v popise tabuľky konfigurátorov', () => {
    expect(textSpolocnych(PRAVIDLA)).toBe(`prirážka 20${NB}%, minimum bez kontroly`)
    expect(textSpolocnych({ predvolenaPrirazka: '0.2', minimalnaPrirazka: '0.15' })).toBe(`prirážka 20${NB}%, minimum 15${NB}%`)
  })
})

describe('tiché vety častí', () => {
  it('konfigurátory s vlastnou hodnotou', () => {
    expect(textVlastnych([{ predvolenaPrirazka: null, minimalnaPrirazka: null }])).toBe('Všetky konfigurátory majú spoločné hodnoty.')
    expect(textVlastnych([{ predvolenaPrirazka: '0.3', minimalnaPrirazka: null }])).toBe(`1${NB}konfigurátor má vlastnú hodnotu.`)
    expect(
      textVlastnych([
        { predvolenaPrirazka: '0.3', minimalnaPrirazka: null },
        { predvolenaPrirazka: null, minimalnaPrirazka: '0.1' },
      ]),
    ).toBe(`2${NB}konfigurátory majú vlastnú hodnotu.`)
  })
  it('rabaty dodávateľov', () => {
    expect(textRabatov([])).toBe('Zatiaľ žiadny aktívny dodávateľ.')
    expect(textRabatov([{ predvolenyRabat: null }])).toBe(`1${NB}aktívny dodávateľ · zatiaľ bez rabatov`)
    expect(textRabatov(Array.from({ length: 5 }, (_, i) => ({ predvolenyRabat: i < 2 ? '0.1' : null })))).toBe(`5${NB}aktívnych dodávateľov · 2 s${NB}rabatom`)
  })
})

describe('Stará cena', () => {
  it('platný počet mesiacov je 1 až 120', () => {
    expect(mesiacovZTextu(' 6 ')).toBe(6)
    expect(mesiacovZTextu('0')).toBeNull()
    expect(mesiacovZTextu('121')).toBeNull()
    expect(mesiacovZTextu('6,5')).toBeNull()
    expect(mesiacovZTextu('')).toBeNull()
  })
  it('počet cien starších než hranica (deň pred hranicou je starý)', () => {
    const datumy = ['2024-01-15', '2026-05-13', '2026-05-14', '2026-11-01']
    expect(pocetStarych(datumy, '6', '2026-11-13')).toBe(1)
    expect(pocetStarych(datumy, '1', '2026-11-13')).toBe(3)
    expect(pocetStarych(datumy, 'veľa', '2026-11-13')).toBeNull()
  })
  it('veta pod poľom', () => {
    expect(textStarychCien('', null, 10)).toBe('Upozornenie je vypnuté.')
    expect(textStarychCien('0', null, 10)).toBe('Zadajte počet mesiacov.')
    expect(textStarychCien('6', 1, 640)).toBe(`Dnes by sa to týkalo 1${NB}položky z 640${NB}položiek s cenou.`)
  })
})

describe('Cenníkové ceny dodávateľov zadávam (k25 R1)', () => {
  it('na server ide iba zmenená voľba', () => {
    expect(zmenaZadaniaCien(false, { zadanieCienSDph: false })).toEqual({})
    expect(zmenaZadaniaCien(true, { zadanieCienSDph: true })).toEqual({})
    expect(zmenaZadaniaCien(true, { zadanieCienSDph: false })).toEqual({ zadanieCienSDph: true })
    expect(zmenaZadaniaCien(false, { zadanieCienSDph: true })).toEqual({ zadanieCienSDph: false })
  })
  it('hláška po uložení povie, čo zmena znamená', () => {
    expect(textUlozeniaSpolocnych({ sadzbaDph: '20' })).toBe('Spoločné prirážky a DPH sú uložené.')
    expect(textUlozeniaSpolocnych({ zadanieCienSDph: true })).toBe(
      'Spoločné prirážky a DPH sú uložené. Cenníkové ceny zadávate s DPH – nová cena položky a import ich prepočítajú na ceny bez DPH.',
    )
    expect(textUlozeniaSpolocnych({ zadanieCienSDph: false })).toBe('Spoločné prirážky a DPH sú uložené. Cenníkové ceny zadávate bez DPH.')
  })
  it('veta pod voľbou s deliteľom uloženej sadzby', () => {
    expect(vetaZadaniaCien('0.23')).toBe(
      `Predvolený režim pre novú cenu položky a import – pri každej sa dá prepnúť. Cenník ostáva bez DPH: cenu s DPH aplikácia prepočíta (÷${NB}1,23) a uloží bez DPH. Existujúce ceny sa nemenia.`,
    )
    expect(vetaZadaniaCien('0.2')).toContain(`(÷${NB}1,20)`)
    expect(vetaZadaniaCien('0')).toContain(`(÷${NB}1,00)`)
  })
})
