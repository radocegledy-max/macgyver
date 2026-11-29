import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, ParameterCeny, PravidloSpotreby, SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, miestnostiVzoru, snimka01 } from '@/lib/testy/konfigurator'
import { definicia02, snimka02 } from '@/lib/testy/material'
import { definicia09 } from '@/lib/testy/sanita'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { cenaDlazdice, ineNahladu, miestnostiNahladu, nahladSpotreby, nahladStartu, predpokladPrepojenia, textPredpokladu, zavisiOdPrac } from './nahlad'
import { miestoDlazdice, vsetkyDlazdice } from './upravy'

const def = definicia01()
const dl = (id: string) => miestoDlazdice(def, id)?.dlazdica as Dlazdica
const k = { ceny: snimka01(), prirazka: '0.2', texty: def.texty }

describe('cena na karte dlaždice (ako v zákazke)', () => {
  it('pevná cena, „od“ pri voľbách s rôznou cenou, bez ceny', () => {
    expect(cenaDlazdice(dl('omietka'), k).text).toBe('4,80\u00a0€ / m²')
    expect(cenaDlazdice(dl('parapety'), k)).toMatchObject({ text: '60,00\u00a0€ / ks', bezCeny: false })
    expect(cenaDlazdice(dl('dlazba'), k).text).toMatch(/^od \d+,\d{2}\u00a0€ \/ m²$/)
    expect(cenaDlazdice(dl('vzt'), k)).toMatchObject({ text: 'bez ceny', bezCeny: true })
  })

  it('príklad (cena zo seedu) = štítok', () => {
    const snimka = snimka01()
    const ceny = Object.fromEntries(Object.entries(snimka).map(([id, s]) => [id, { ...s, priklad: true }]))
    expect(cenaDlazdice(dl('omietka'), { ...k, ceny }).priklad).toBe(true)
  })
})

describe('rýchly štart na šablóne miestností', () => {
  it('miestnosti náhľadu: „v novej zákazke“, inak všetky s rozmermi', () => {
    const s = (nazov: string, x: Partial<SablonaMiestnosti> = {}): SablonaMiestnosti => ({ id: nazov, kod: nazov, nazov, poradie: 1, dlzka: '3', sirka: '2', dvere: 1, okna: 0, znacky: [], vNovejZakazke: false, ...x })
    expect(miestnostiNahladu([s('A'), s('B', { dlzka: null }), s('C')]).map((m) => m.kod)).toEqual(['A', 'C'])
    expect(miestnostiNahladu([s('A'), s('B', { vNovejZakazke: true })]).map((m) => [m.kod, m.poradie])).toEqual([['B', 1]])
    // veci bez plôch (03): rozmery nerozhodujú – rátajú sa aj miestnosti bez rozmerov; 01 (plochy) a 02 (bez vecí) nie
    expect(miestnostiNahladu([s('A'), s('B', { dlzka: null, sirka: null }), s('C')], definicia03()).map((m) => m.kod)).toEqual(['A', 'B', 'C'])
    expect(miestnostiNahladu([s('A'), s('B', { dlzka: null }), s('C')], definicia01()).map((m) => m.kod)).toEqual(['A', 'C'])
    expect(miestnostiNahladu([s('A'), s('B', { dlzka: null }), s('C')], definicia02()).map((m) => m.kod)).toEqual(['A', 'C'])
    // šablóna bez názvu (zvyšok importu vzoru – iba kód „1.01“) do náhľadu nejde, kým je aspoň jedna pomenovaná
    expect(miestnostiNahladu([s('1.01', { nazov: '', dlzka: null, sirka: null }), s('A'), s('1.02', { nazov: ' ' })], definicia03()).map((m) => m.kod)).toEqual(['A'])
    expect(miestnostiNahladu([s('1.01', { nazov: '' }), s('A')]).map((m) => m.kod)).toEqual(['A'])
    expect(miestnostiNahladu([s('1.01', { nazov: '' }), s('1.02', { nazov: '' })], definicia03()).map((m) => m.kod)).toEqual(['1.01', '1.02'])
  })

  it('Kompletná rekonštrukcia na 7 miestnostiach ukážky: 30 riadkov, 2 bez ceny, 11 478,86 €', () => {
    const n = nahladStartu(def, def.rychleStarty[0]!, { ceny: snimka01(), prirazka: '0.2', miestnosti: miestnostiVzoru(), vypocet: VYCHODZI_VYPOCET_MIESTNOSTI })
    expect(n).toMatchObject({ pocetRiadkov: 30, bezCeny: 2 })
    expect(n.predaj.zaokruhlene).toBe('11478.86')
  })
})

describe('materiál k práci', () => {
  const def02 = definicia02()
  const skupina = (id: string) => miestoDlazdice(def02, id)?.dlazdica as Dlazdica
  const praca = (id: string) => miestoDlazdice(def, id)?.dlazdica as Dlazdica
  const sucast = (d: Dlazdica, id: string) => d.sucasti.find((s) => s.id === id)!
  /** Riadky náhľadu ako text (pevné medzery ako obyčajné, tučné v hviezdičkách). */
  const text = (r: ReturnType<typeof nahladSpotreby>) => r.map((x) => `${x.variant ? `${x.variant}: ` : ''}${x.casti.map((c) => (c.tucne ? `*${c.text}*` : c.text)).join('')}`.replaceAll(' ', ' '))

  it('karta: „Materiál k práci · 4 riadky“ namiesto ceny', () => {
    expect(cenaDlazdice(skupina('matObklad'), { ceny: snimka02(), prirazka: '0.1', texty: def02.texty })).toEqual({ text: 'Materiál k práci · 4 riadky', priklad: false, bezCeny: false })
    expect(cenaDlazdice(skupina('matOmietka'), { ceny: snimka02(), prirazka: '0.1', texty: def02.texty }).text).toBe('Materiál k práci · 1 riadok')
  })

  it('rýchly štart „ku všetkým prácam“ a výskyt materiálu k práci závisia od prác zákazky', () => {
    expect(def02.rychleStarty.map((r) => zavisiOdPrac(def02, r))).toEqual([true, true])
    expect(zavisiOdPrac(def02, { id: 'x', nazov: 'X', ikona: 'vrstvy', vyskyty: [{ dlazdica: 'matObklad', miestnosti: null, parametre: {}, mnozstvo: null }] })).toBe(true)
    expect(zavisiOdPrac(def02, { id: 'x', nazov: 'X', ikona: 'vrstvy', vyskyty: [{ dlazdica: 'rohVentil', miestnosti: null, parametre: {}, mnozstvo: null }] })).toBe(false)
    expect(def.rychleStarty.some((r) => zavisiOdPrac(def, r))).toBe(false)
  })

  it('veta výpočtu na 10 m² pri každom variante lepidla (rezerva 10 %)', () => {
    const d = skupina('matObklad')
    expect(text(nahladSpotreby(d, sucast(d, 'lepidlo'), praca('obklad')))).toEqual([
      'Štandardné: Pri 10 m²: 10 m² × 4 kg = 40 kg + 10 % rezerva → *2 vrecia* po 25 kg',
      'Flexibilné: Pri 10 m²: 10 m² × 5,5 kg = 55 kg + 10 % rezerva → *3 vrecia* po 25 kg',
    ])
    expect(text(nahladSpotreby(d, sucast(d, 'pen'), praca('obklad')))).toEqual(['Pri 10 m²: 10 m² × 0,15 l = 1,5 l + 10 % rezerva → *1 kanister* po 5 l'])
    // podlaha mokrých miestností práce
    expect(text(nahladSpotreby(d, sucast(d, 'hydro'), praca('obklad')))).toEqual(['Pri 10 m²: 10 m² × 1,2 kg = 12 kg + 10 % rezerva → *2 vedrá* po 7 kg'])
  })

  it('zmena spotreby variantu a balenia sa prejaví vo vete (jadro, nie vlastná aritmetika)', () => {
    const d = skupina('matObklad')
    const p = d.parametre.find((x) => x.id === 'lepidlo') as ParameterCeny
    const flex6 = { ...d, parametre: d.parametre.map((x) => (x.id === 'lepidlo' ? { ...p, volby: p.volby.map((v) => (v.id === 'flex' ? { ...v, spotreba: '6', balenie: '20' } : v)) } : x)) }
    expect(text(nahladSpotreby(flex6, sucast(flex6, 'lepidlo'), praca('obklad')))[1]).toBe('Flexibilné: Pri 10 m²: 10 m² × 6 kg = 60 kg + 10 % rezerva → *4 vrecia* po 20 kg')
  })

  // tá istá veta ako pri riadku v zákazke (textVypoctu): spotreba pred násobkami (ako ukážka), bez rezervy a balenia
  // rovno výsledok
  it('delenie, násobky, navyše, celé za prácu, bez rezervy, bez balenia, voľba práce bez čísla', () => {
    expect(text(nahladSpotreby(skupina('matMalbaBiela'), sucast(skupina('matMalbaBiela'), 'farba'), praca('malba')))).toEqual(['Pri 10 m²: 10 m² × 2 vrstvy ÷ 10 m² = 2 l + 10 % rezerva → *1 vedro* po 10 l'])
    const priecky = skupina('matPriecky')
    expect(text(nahladSpotreby(priecky, sucast(priecky, 'cd'), praca('novePriecky')))).toEqual(['Pri 4 m: 4 m ÷ 0,6 m + 1 = 7,67 ks → *8 ks*'])
    expect(text(nahladSpotreby(priecky, sucast(priecky, 'lepidlo'), praca('novePriecky')))).toEqual(['Pri 10 m²: 10 m² × 0,25 kg × 5 cm = 12,5 kg + 10 % rezerva → *1 vrece* po 25 kg'])
    const niv = skupina('matNivelizacia')
    expect(text(nahladSpotreby(niv, sucast(niv, 'hmota'), praca('nivelizacia')))).toEqual(['Pri 10 m²: 10 m² × 1,6 kg × 3 mm = 48 kg + 10 % rezerva → *3 vrecia* po 25 kg'])
    expect(text(nahladSpotreby(skupina('matOmietka'), sucast(skupina('matOmietka'), 'vrecia'), praca('omietka')))).toEqual(['Pri 10 m²: 10 m² × 0,5 ks = *5 ks*'])
    // bez balenia: v jednotke spotreby na 2 desatinné miesta
    const bezBalenia = { ...sucast(niv, 'pen'), mj: 'l', mnozstvo: { ...(sucast(niv, 'pen').mnozstvo as PravidloSpotreby), balenie: null } }
    expect(text(nahladSpotreby(niv, bezBalenia, praca('nivelizacia')))).toEqual(['Pri 10 m²: 10 m² × 0,15 l = 1,5 l + 10 % rezerva → *1,65 l*'])
    // práca už nie je: násobok podľa voľby nemá číslo → 0
    expect(text(nahladSpotreby(niv, sucast(niv, 'hmota'), null))).toEqual(['Pri 10 m²: 10 m² × 1,6 kg = 0 kg + 10 % rezerva → *0 vriec* po 25 kg · Voľba práce nemá v Správe spotrebu – materiál sa zaň neráta.'])
    expect(nahladSpotreby(niv, { ...sucast(niv, 'hmota'), mnozstvo: { druh: 'hlavne' } }, praca('nivelizacia'))).toEqual([])
  })
})

describe('návrh z iného konfigurátora – predpoklad podľa konfigurátora aj veci (kolo k21 B6)', () => {
  const d09 = definicia09()
  const INE_09 = [
    { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() },
    { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() },
  ]
  const miestnosti = miestnostiVzoru()
  const { predpoklady } = ineNahladu(d09, INE_09, miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI)
  const dl09 = (id: string) => miestoDlazdice(d09, id)?.dlazdica as Dlazdica

  it('Sprchový kút, Vaňa a WC hovoria o svojej veci v Zdravotechnike, Umývadlo o umývadle', () => {
    for (const [id, tam] of [
      ['umyvadlo', 'Umývadlo'],
      ['sprcha', 'Sprchový kút'],
      ['vana', 'Vaňa'],
      ['wc', 'WC závesné'],
    ] as const) {
      const p = predpokladPrepojenia(predpoklady, dl09(id).prepojenie)
      expect(p?.dlazdica, id).toBe(tam)
      expect(p?.nazovModulu, id).toBe('Zdravotechnika')
    }
  })

  it('vec tam má miestnosti podľa kusov – veta si neprotirečí („žiadnu miestnosť“ a zároveň Kúpeľňa)', () => {
    const umyvadlo = predpokladPrepojenia(predpoklady, dl09('umyvadlo').prepojenie)!
    expect(umyvadlo.miestnosti.length).toBeGreaterThan(0)
    expect(textPredpokladu(umyvadlo)).toMatch(/^Predpokladá, že v konfigurátore Zdravotechnika je Umývadlo( \([^)]+\))? v jej predvolených miestnostiach: /)
    for (const id of ['sprcha', 'vana', 'wc']) expect(textPredpokladu(predpokladPrepojenia(predpoklady, dl09(id).prepojenie)!), id).not.toMatch(/žiadnu miestnosť/)
    // vec z kusov bez miestností (vešiak v 01): veta bez „žiadnej miestnosti“
    const vesiak = vsetkyDlazdice(d09).find((m) => m.dlazdica.prepojenie?.dlazdica === 'vesiak')!.dlazdica
    const p = predpokladPrepojenia(predpoklady, vesiak.prepojenie)!
    expect(p.bezMiestnosti).toBe(true)
    expect(textPredpokladu(p)).toMatch(/v konfigurátore Stavba – práca – tam sa ráta na kusy bez miestností\.$/)
    // bez prepojenia nič
    expect(predpokladPrepojenia(predpoklady, undefined)).toBeNull()
  })
})
