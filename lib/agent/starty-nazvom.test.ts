/**
 * Štart aj podľa názvu (kolo k19, S1 – docs/KOLO-K19.md): názov rýchleho štartu (to, čo je na karte) je frázou štartu
 * otvoreného konfigurátora – nad skutočnými definíciami 01 – 18 ako v paneli (všetky štarty, všetky konfigurátory
 * zákazky, dlaždice otvoreného konfigurátora, miestnosti vzoru). Prednosť: fráza z definície > názov > doterajšie
 * pravidlá; časť názvu nestačí; „pridaj …“, mená dlaždíc, „vypni <konfigurátor>“, miestnosti a skripty ostávajú.
 */
import { describe, expect, it } from 'vitest'

import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { MODULY } from '@/lib/moduly'
import { definicia01, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia02, prazdnyKonfig02 } from '@/lib/testy/material'
import { definicia03, prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import { definicia04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { definicia05, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import { definiciaVyrobkov, prazdnyKonfigVyrobkov } from '@/lib/testy/vyrobky'
import { definicia07, prazdnyKonfig07 } from '@/lib/testy/okna'
import { definicia09, prazdnyKonfig09 } from '@/lib/testy/sanita'
import { definicia10, prazdnyKonfig10 } from '@/lib/testy/svietidla'
import { definicia11, prazdnyKonfig11 } from '@/lib/testy/dvere'
import { definicia12, prazdnyKonfig12 } from '@/lib/testy/drez'
import { definicia14, prazdnyKonfig14 } from '@/lib/testy/elektrospotrebice'
import { definicia17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { definicia18, prazdnyKonfig18 } from '@/lib/testy/rezia'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'

const M = miestnostiVzoru()

/** Definícia a prázdne voľby každého z 18 konfigurátorov (testovacie dáta s pevnými id). */
const KONFIGURATORY: readonly (readonly [string, () => DefiniciaKonfiguratora, () => KonfigModulu])[] = [
  ['stavba-praca', definicia01, () => prazdnyKonfig()],
  ['stavba-material', definicia02, () => prazdnyKonfig02()],
  ['zdravotechnika', () => definicia03(), () => prazdnyKonfig03()],
  ['elektroinstalacia', () => definicia04(), () => prazdnyKonfig04()],
  ['podlaha', () => definicia05(), () => prazdnyKonfig05()],
  ['kamenarstvo', () => definiciaVyrobkov('kamenarstvo'), () => prazdnyKonfigVyrobkov('kamenarstvo')],
  ['okna', () => definicia07(), () => prazdnyKonfig07()],
  ['kovovyroba', () => definiciaVyrobkov('kovovyroba'), () => prazdnyKonfigVyrobkov('kovovyroba')],
  ['baterie-sanita-obklad-dlazba-radiatory', () => definicia09(), () => prazdnyKonfig09()],
  ['svietidla', definicia10, () => prazdnyKonfig10()],
  ['dvere', () => definicia11(), () => prazdnyKonfig11()],
  ['drez-bateria-a-vybavenie-kuchyne', definicia12, () => prazdnyKonfig12()],
  ['vstavany-nabytok', () => definiciaVyrobkov('vstavany-nabytok'), () => prazdnyKonfigVyrobkov('vstavany-nabytok')],
  ['elektrospotrebice', definicia14, () => prazdnyKonfig14()],
  ['calunenie', () => definiciaVyrobkov('calunenie'), () => prazdnyKonfigVyrobkov('calunenie')],
  ['mobiliar', () => definiciaVyrobkov('mobiliar'), () => prazdnyKonfigVyrobkov('mobiliar')],
  ['klimatizacie', () => definicia17(), () => prazdnyKonfig17()],
  ['rezijne-naklady', definicia18, () => prazdnyKonfig18()],
]

/** Kontext panela v Skladaní konfigurátora `kod` ako `kontextPrikazu` v `AgentKontext` (od k19 všetky štarty). */
function sk(kod: string, def: DefiniciaKonfiguratora, konfig: KonfigModulu, skripty: KontextPrikazu['skripty'] = []): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty,
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: ['Obývačka', 'Kuchyňa', 'Spálňa', 'Kúpeľňa', 'WC', 'Chodba'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(def, konfig, null, M),
    miestnostiZakazky: M.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    starty: def.rychleStarty.map((s) => ({ id: s.id, nazov: s.nazov, frazy: s.frazy ?? [] })),
  }
}

const kontextKodu = (kod: string) => {
  const x = KONFIGURATORY.find(([k]) => k === kod)
  if (!x) throw new Error(kod)
  return sk(kod, x[1](), x[2]())
}

/**
 * Názvy, ktoré sú zároveň frázou z definície (fráza má prednosť): 10 „Svietidlá podľa elektroinštalácie“ je aj fráza
 * prepojenia dlaždice Svietidlo (`svietidla podla elektroinstalacie`) – pás návrhu podľa Elektroinštalácie, to isté, čo
 * štart (`podlaPrepojenia`). S „spusti“ / „štart“ na začiatku fráza nesedí – spustí sa štart.
 */
const FRAZOU: Readonly<Record<string, unknown>> = {
  'svietidla:elektro': { druh: 'prepojenie', dlazdica: 'svietidlo', krok: 'svietidla' },
}

describe('názov štartu = fráza štartu (všetky štarty 01 – 18)', () => {
  for (const [kod, def] of KONFIGURATORY) {
    const d = def()
    it(`${MODULY.find((m) => m.kod === kod)?.cislo} ${kod}: ${d.rychleStarty.map((s) => `„${s.nazov}“`).join(', ')}`, () => {
      const k = kontextKodu(kod)
      for (const s of d.rychleStarty) {
        expect(rozpoznajPrikaz(s.nazov, k), s.nazov).toEqual(FRAZOU[`${kod}:${s.id}`] ?? { druh: 'start', start: s.id })
        // malými, bez diakritiky, s „spusti“ / „štart“ na začiatku
        expect(rozpoznajPrikaz(`spusti ${s.nazov.toLowerCase()}`, k), s.nazov).toEqual({ druh: 'start', start: s.id })
        expect(rozpoznajPrikaz(`štart ${s.nazov.normalize('NFD').replace(/\p{Diacritic}/gu, '')}`, k), s.nazov).toEqual({ druh: 'start', start: s.id })
      }
    })
  }
})

describe('17 Klimatizácie – „Obývačka a spálňa“ (štart bez fráz)', () => {
  const k = kontextKodu('klimatizacie')
  it('celý názov aj v inom páde a s „daj“, „spusti rýchly štart“; časť názvu nestačí', () => {
    for (const t of ['obývačka a spálňa', 'Obývačka a spálňa.', 'obývačku a spálňu', 'daj obývačku a spálňu', 'spusti rýchly štart Obývačka a spálňa', 'obyvacka spalna']) {
      expect(rozpoznajPrikaz(t, k), t).toEqual({ druh: 'start', start: 'obyvackaSpalna' })
    }
    expect(rozpoznajPrikaz('do každej izby', k)).toEqual({ druh: 'start', start: 'izby' })
    expect(rozpoznajPrikaz('jedna do obývačky', k)).toEqual({ druh: 'start', start: 'obyvacka' })
    // časť názvu, skratky a slová navyše nie
    for (const t of ['obývačka', 'spálňa', 'obýv a spál', 'obývačka a spálňa a kuchyňa', 'obývačka a kuchyňa', 'do izby']) expect(rozpoznajPrikaz(t, k).druh, t).not.toBe('start')
  })
  it('doterajšie pravidlá ostávajú: „pridaj …“, miestnosti, „vypni <konfigurátor>“', () => {
    expect(rozpoznajPrikaz('pridaj klimatizáciu do obývačky a spálne', k)).toMatchObject({ druh: 'dlazdice', kusy: [{ id: 'klima', miestnosti: ['m1', 'm3'] }] })
    expect(rozpoznajPrikaz('pridaj klimatizáciu do obývačky', k)).toMatchObject({ druh: 'dlazdice', kusy: [{ id: 'klima', miestnosti: ['m1'] }] })
    expect(rozpoznajPrikaz('obývačka 4x5, spálňa 3x4', k).druh).toBe('miestnosti')
    expect(rozpoznajPrikaz('vypni klimatizácie', k)).toMatchObject({ druh: 'konfiguratory', vypnut: ['klimatizacie'] })
    expect(rozpoznajPrikaz('vypni svietidlá', k)).toMatchObject({ druh: 'konfiguratory', vypnut: ['svietidla'] })
  })
  it('skript firmy s rovnakým názvom má prednosť (skripty idú prvé); časť názvu skriptu sa ponúkne až za štartom', () => {
    const skripty = [{ id: 's1', nazov: 'Obývačka a spálňa', frazy: [] }]
    expect(rozpoznajPrikaz('obývačka a spálňa', { ...k, skripty })).toEqual({ druh: 'skript', skriptId: 's1' })
    const ciastocne = [{ id: 's2', nazov: 'Obývačka a spálňa komplet', frazy: [] }]
    expect(rozpoznajPrikaz('obývačka a spálňa', { ...k, skripty: ciastocne })).toEqual({ druh: 'start', start: 'obyvackaSpalna' })
  })
  it('mimo Skladania a bez dlaždíc názov štartu nič nespustí', () => {
    expect(rozpoznajPrikaz('obývačka a spálňa', { ...k, obrazovka: 'konfiguratory' }).druh).not.toBe('start')
    expect(rozpoznajPrikaz('obývačka a spálňa', { ...k, vZakazke: false }).druh).not.toBe('start')
    expect(rozpoznajPrikaz('obývačka a spálňa', { ...k, dlazdice: undefined }).druh).not.toBe('start')
  })
})

describe('prednosť: fráza z definície > názov štartu > doterajšie pravidlá', () => {
  it('fráza iného štartu vyhrá nad rovnakým názvom', () => {
    const k = kontextKodu('dvere')
    const starty = [
      { id: 'a', nazov: 'Všetky dvere', frazy: [] },
      { id: 'b', nazov: 'Celý byt', frazy: ['vsetky dvere'] },
    ]
    expect(rozpoznajPrikaz('všetky dvere', { ...k, starty })).toEqual({ druh: 'start', start: 'b' })
  })
  it('názov rovnaký ako dlaždica alebo konfigurátor = doterajšie správanie (štart sa názvom nespustí)', () => {
    const k = kontextKodu('klimatizacie')
    const starty = [
      { id: 'a', nazov: 'Klimatizácia', frazy: [] },
      { id: 'b', nazov: 'Svietidlá', frazy: [] },
      { id: 'c', nazov: 'Cestovné', frazy: [] },
    ]
    for (const t of ['klimatizácia', 'svietidlá', 'cestovné']) expect(rozpoznajPrikaz(t, { ...k, starty }).druh, t).not.toBe('start')
    expect(rozpoznajPrikaz('vypni svietidlá', { ...k, starty })).toMatchObject({ druh: 'konfiguratory', vypnut: ['svietidla'] })
  })
  it('dva štarty s rovnakým názvom – nič sa nehádá', () => {
    const k = kontextKodu('klimatizacie')
    const starty = [
      { id: 'a', nazov: 'Obývačka a spálňa', frazy: [] },
      { id: 'b', nazov: 'Obývačku a spálňu', frazy: [] },
    ]
    expect(rozpoznajPrikaz('obývačka a spálňa', { ...k, starty }).druh).not.toBe('start')
  })
  it('frázy štartov z definície (k17) platia ako doteraz', () => {
    expect(rozpoznajPrikaz('kúpeľňa so sprchou', kontextKodu('baterie-sanita-obklad-dlazba-radiatory'))).toEqual({ druh: 'start', start: 'sprcha' })
    expect(rozpoznajPrikaz('réžia podľa zákazky', kontextKodu('rezijne-naklady'))).toEqual({ druh: 'start', start: 'zakazka' })
    expect(rozpoznajPrikaz('doplň réžiu', kontextKodu('rezijne-naklady'))).toEqual({ druh: 'start', start: 'zakazka' })
    expect(rozpoznajPrikaz('vymeň všetky okná', kontextKodu('okna'))).toEqual({ druh: 'start', start: 'vsetky' })
  })
  it('štart 08 a 13 bez fráz: „Háčiky do chodby a kúpeľne“, „Kuchyňa, skrine a montáž“; „pridaj háčiky do chodby“ ostáva dlaždica', () => {
    const k08 = kontextKodu('kovovyroba')
    expect(rozpoznajPrikaz('háčiky do chodby a kúpeľne', k08)).toEqual({ druh: 'start', start: 'haciky' })
    expect(rozpoznajPrikaz('pridaj háčiky do chodby a kúpeľne', k08)).toMatchObject({ druh: 'dlazdice', kusy: [{ id: 'haciky' }] })
    const k13 = kontextKodu('vstavany-nabytok')
    expect(rozpoznajPrikaz('kuchyňa, skrine a montáž', k13)).toEqual({ druh: 'start', start: 'vsetko' })
    expect(rozpoznajPrikaz('pridaj kuchynskú linku 3,6 m', k13)).toMatchObject({ druh: 'dlazdice', kusy: [{ id: 'linka', volby: { dlzka: '3.6' } }] })
  })
})
