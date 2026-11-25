import { describe, expect, it } from 'vitest'

import { cielePrechodov, obrazovkaZCesty, prikladyObrazovky, zastupnyText } from './obrazovky'
import { cielPrechodu, miestnostiPrikazu, rozpoznajPrikaz, skriptyPrikazu, textPrikazu, type KontextPrikazu } from './prikaz'
import { klucPrikazu, normalizujText, zhodaSlova, zvysokTextu } from './slova'

const SKRIPTY = [
  { id: 's1', nazov: 'Kúpeľňa komplet', frazy: ['nová kúpeľňa'] },
  { id: 's2', nazov: 'Maľovanie bytu', frazy: [] },
  { id: 's3', nazov: 'Elektro', frazy: [] },
]

const KONFIGURATORY = [
  { kod: 'stavba-praca', nazov: 'Stavba – práca', zapnuty: true },
  { kod: 'stavba-material', nazov: 'Stavba – materiál', zapnuty: false },
  { kod: 'podlaha', nazov: 'Podlaha', zapnuty: false },
  { kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', zapnuty: false },
  { kod: 'elektrospotrebice', nazov: 'Elektrospotrebiče', zapnuty: false },
  { kod: 'svietidla', nazov: 'Svietidlá', zapnuty: false },
  { kod: 'baterie', nazov: 'Batérie / sanita / obklad / dlažba / radiátory', zapnuty: false },
  { kod: 'drez', nazov: 'Drez, batéria a vybavenie kuchyne', zapnuty: false },
]

const SABLONY = ['Obývačka', 'Kúpeľňa', 'Spálňa', 'Detská izba', 'WC', 'Kuchyňa']

function kontext(zmena: Partial<KontextPrikazu> = {}): KontextPrikazu {
  return {
    obrazovka: 'konfiguratory',
    vZakazke: true,
    skripty: SKRIPTY,
    konfiguratory: KONFIGURATORY,
    miestnosti: SABLONY,
    ciele: cielePrechodov('admin', { prvyKonfigurator: 'stavba-praca' }),
    ...zmena,
  }
}

describe('slová', () => {
  it('normalizácia bez diakritiky, interpunkcie a veľkosti', () => {
    expect(normalizujText('  „Kúpeľňa“  – ÚPLNÁ! ')).toBe('kupelna uplna')
    expect(klucPrikazu('Zaokrúhli predaj na 9 000 €.')).toBe('zaokruhli predaj na 9000 €')
    expect(klucPrikazu('zaokruhli predaj na 9000 €')).toBe('zaokruhli predaj na 9000 €')
  })
  it('zhoda slov – začiatok a koncovka', () => {
    expect(zhodaSlova('elektro', 'elektroinstalacia')).toBe(true)
    expect(zhodaSlova('podlahy', 'podlaha')).toBe(true)
    expect(zhodaSlova('kupelnu', 'kupelna')).toBe(true)
    expect(zhodaSlova('okna', 'okno')).toBe(false)
    expect(zhodaSlova('dlazba', 'dvere')).toBe(false)
  })
  it('zvyšok textu s diakritikou a bez úvodzoviek', () => {
    expect(zvysokTextu('nová zákazka „Byt Nováková“', 2)).toBe('Byt Nováková')
    expect(zvysokTextu('otvor', 1)).toBe('')
  })
})

describe('skripty', () => {
  it('presná zhoda názvu a frázy, bez diakritiky a veľkosti', () => {
    expect(skriptyPrikazu('kupelna KOMPLET', SKRIPTY)).toEqual(['s1'])
    expect(skriptyPrikazu('Nová kúpeľňa', SKRIPTY)).toEqual(['s1'])
    expect(skriptyPrikazu('spusti maľovanie bytu', SKRIPTY)).toEqual(['s2'])
  })
  it('fráza uložená z príkazu, ktorý začína „daj / sprav / spusti“, sa zhoduje sama so sebou', () => {
    const z = [{ id: 'z1', nazov: 'Obvyklá prirážka', frazy: ['daj svietidlám obvyklú prirážku'] }]
    expect(skriptyPrikazu('daj svietidlám obvyklú prirážku', z)).toEqual(['z1'])
    expect(skriptyPrikazu('Daj svietidlam obvyklu prirazku', z)).toEqual(['z1'])
  })
  it('všetky slová frázy v krátkom texte (iná koncovka)', () => {
    expect(skriptyPrikazu('maľovanie celého bytu', SKRIPTY)).toEqual(['s2'])
    expect(skriptyPrikazu('kúpeľňu komplet prosím', SKRIPTY)).toEqual(['s1'])
  })
  it('dlhý text alebo sloveso pravidla skript nespustí', () => {
    expect(skriptyPrikazu('pridaj obklad do kúpeľne a vypočítaj komplet cenu za materiál a prácu', SKRIPTY)).toEqual([])
    expect(skriptyPrikazu('zapni podlahy a elektro', SKRIPTY)).toEqual([])
    expect(skriptyPrikazu('Elektro', SKRIPTY)).toEqual(['s3'])
  })
  it('časť názvu → výber (aj jediný skript sa sám nespustí)', () => {
    expect(rozpoznajPrikaz('maľovanie', kontext())).toEqual({ druh: 'vyberSkriptu', skriptIds: ['s2'] })
    expect(rozpoznajPrikaz('ponuka', kontext({ skripty: [{ id: 'p', nazov: 'Ponuka rýchla', frazy: [] }] })).druh).toBe('prechod')
  })
  it('viac kandidátov → výber', () => {
    const r = rozpoznajPrikaz('kúpeľňa', kontext({ skripty: [...SKRIPTY, { id: 's4', nazov: 'Kúpeľňa malá', frazy: [] }] }))
    expect(r).toEqual({ druh: 'vyberSkriptu', skriptIds: ['s1', 's4'] })
  })
  it('skript má prednosť pred pravidlom pri presnej zhode', () => {
    expect(rozpoznajPrikaz('kupelna komplet', kontext())).toEqual({ druh: 'skript', skriptId: 's1' })
  })
})

describe('pravidlá', () => {
  it('prázdny a nezmysel', () => {
    expect(rozpoznajPrikaz('   ', kontext())).toEqual({ druh: 'prazdny' })
    expect(rozpoznajPrikaz('xyzzy blabla', kontext())).toEqual({ druh: 'nic' })
  })
  it('cieľový príkaz iba v Skladaní', () => {
    expect(rozpoznajPrikaz('zaokrúhli predaj na 9 000 €', kontext({ obrazovka: 'skladanie' }))).toEqual({ druh: 'ciel' })
    expect(rozpoznajPrikaz('zaokrúhli predaj na 9 000 €', kontext())).toEqual({ druh: 'nic' })
  })
  it('zapni a vypni konfigurátory (viac naraz, začiatky slov)', () => {
    expect(rozpoznajPrikaz('zapni podlahy a elektro', kontext())).toEqual({
      druh: 'konfiguratory',
      zapnut: ['podlaha'],
      vypnut: [],
      nenajdene: [],
      nejasne: [{ cast: 'elektro', kody: ['elektroinstalacia', 'elektrospotrebice'] }],
    })
    expect(rozpoznajPrikaz('zapni podlahy a elektroinštaláciu', kontext())).toMatchObject({ zapnut: ['podlaha', 'elektroinstalacia'], nejasne: [] })
    expect(rozpoznajPrikaz('Vypni konfigurátor svietidlá', kontext())).toEqual({ druh: 'konfiguratory', zapnut: [], vypnut: ['svietidla'], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('pridaj podlahu, okná', kontext())).toEqual({ druh: 'konfiguratory', zapnut: ['podlaha'], vypnut: [], nenajdene: ['okna'], nejasne: [] })
    expect(rozpoznajPrikaz('zapni stavbu', kontext())).toEqual({ druh: 'konfiguratory', zapnut: [], vypnut: [], nenajdene: [], nejasne: [{ cast: 'stavbu', kody: ['stavba-praca', 'stavba-material'] }] })
    expect(rozpoznajPrikaz('zapni stavba práca a batérie', kontext())).toEqual({ druh: 'konfiguratory', zapnut: ['stavba-praca', 'baterie'], vypnut: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('zapni drez', kontext())).toEqual({ druh: 'konfiguratory', zapnut: ['drez'], vypnut: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('zapni podlahy', kontext({ vZakazke: false }))).toEqual({ druh: 'mimoZakazky', co: 'konfiguratory' })
    // nič nesedí → nie je to príkaz konfigurátorov
    expect(rozpoznajPrikaz('pridaj kúpeľňu 2x2', kontext()).druh).toBe('miestnosti')
  })
  it('miestnosti s výškou', () => {
    expect(rozpoznajPrikaz('obývačka 4x5, kúpeľňa 2 × 2,5, výška 2,6', kontext({ obrazovka: 'vymery' }))).toEqual({
      druh: 'miestnosti',
      miestnosti: [
        { nazov: 'Obývačka', dlzka: '4', sirka: '5', vyska: '2.6' },
        { nazov: 'Kúpeľňa', dlzka: '2', sirka: '2.5', vyska: '2.6' },
      ],
    })
    expect(miestnostiPrikazu('detská izba 3,2x4 a WC 1x1,5x2,4', SABLONY)).toEqual([
      { nazov: 'Detská izba', dlzka: '3.2', sirka: '4', vyska: null },
      { nazov: 'WC', dlzka: '1', sirka: '1.5', vyska: '2.4' },
    ])
    expect(miestnostiPrikazu('miestnosť Sklad 2x3', SABLONY)).toEqual([{ nazov: 'Sklad', dlzka: '2', sirka: '3', vyska: null }])
  })
  it('nie miestnosti: dlažba, príliš veľký rozmer, iný text', () => {
    expect(miestnostiPrikazu('dlažba 30x30', SABLONY)).toBeNull()
    expect(miestnostiPrikazu('obývačka 60x60', SABLONY)).toBeNull()
    expect(miestnostiPrikazu('obývačka 4x5 s krbom', SABLONY)).toBeNull()
    expect(miestnostiPrikazu('obývačka', SABLONY)).toBeNull()
    expect(rozpoznajPrikaz('obývačka 4x5', kontext({ vZakazke: false }))).toEqual({ druh: 'mimoZakazky', co: 'miestnosti' })
  })
  it('nová zákazka – názov alebo popis pre sprievodcu', () => {
    expect(rozpoznajPrikaz('nová zákazka Byt Nováková', kontext({ obrazovka: 'zakazky' }))).toEqual({ druh: 'novaZakazka', nazov: 'Byt Nováková' })
    expect(rozpoznajPrikaz('Nová zákazka', kontext())).toEqual({ druh: 'novaZakazka', nazov: '' })
    expect(rozpoznajPrikaz('nová zákazka rekonštrukcia kúpeľne 6 m2 s vaňou a novou dlažbou', kontext())).toEqual({
      druh: 'sprievodca',
      popis: 'rekonštrukcia kúpeľne 6 m2 s vaňou a novou dlažbou',
    })
    expect(rozpoznajPrikaz('založ zákazku z popisu: byt 3+1', kontext())).toEqual({ druh: 'sprievodca', popis: 'byt 3+1' })
  })
  it('otvor zákazku a prechody', () => {
    expect(rozpoznajPrikaz('otvor 2026-004', kontext({ obrazovka: 'zakazky' }))).toEqual({ druh: 'otvor', hladanie: '2026-004' })
    expect(rozpoznajPrikaz('otvor zákazku Nováková', kontext())).toEqual({ druh: 'otvor', hladanie: 'Nováková' })
    expect(rozpoznajPrikaz('nájdi zákazku byt', kontext())).toEqual({ druh: 'otvor', hladanie: 'byt' })
    const p = rozpoznajPrikaz('choď na cenník', kontext())
    expect(p.druh === 'prechod' && p.ciel.href).toBe('/sprava/cennik')
    const o = rozpoznajPrikaz('otvor ponuku', kontext())
    expect(o.druh === 'prechod' && o.ciel.kluc).toBe('ponuka')
    expect(cielPrechodu('Skripty', cielePrechodov('rozpoctar', null))).toBeNull()
    expect(cielPrechodu('skripty', cielePrechodov('admin', null))?.href).toBe('/sprava/agent')
    expect(cielPrechodu('výmery', cielePrechodov('admin', null))).toBeNull()
  })
  it('ulož ako skript', () => {
    expect(rozpoznajPrikaz('ulož ako skript Kúpeľňa Novák', kontext())).toEqual({ druh: 'ulozitSkript', nazov: 'Kúpeľňa Novák' })
    expect(rozpoznajPrikaz('ulož zákazku ako skript', kontext())).toEqual({ druh: 'ulozitSkript', nazov: null })
    expect(rozpoznajPrikaz('ulož ako skript', kontext({ vZakazke: false }))).toEqual({ druh: 'mimoZakazky', co: 'ulozitSkript' })
  })
  it('texty v Ponuke', () => {
    expect(textPrikazu('text ponuky')).toBe('text_ponuky')
    expect(textPrikazu('Napíš e-mail klientovi.')).toBe('email')
    expect(textPrikazu('zhrnutie zmien')).toBe('zhrnutie_zmien')
    expect(textPrikazu('text')).toBeNull()
    expect(rozpoznajPrikaz('e-mail klientovi', kontext({ obrazovka: 'ponuka' }))).toEqual({ druh: 'text', typ: 'email' })
    expect(rozpoznajPrikaz('e-mail klientovi', kontext()).druh).toBe('nic')
  })
})

describe('obrazovky', () => {
  it('obrazovka podľa trasy', () => {
    expect(obrazovkaZCesty('/zakazky')).toBe('zakazky')
    expect(obrazovkaZCesty('/zakazky/123')).toBe('zakazka')
    expect(obrazovkaZCesty('/')).toBe('konfiguratory')
    expect(obrazovkaZCesty('/vymery')).toBe('vymery')
    expect(obrazovkaZCesty('/modul/podlaha')).toBe('skladanie')
    expect(obrazovkaZCesty('/ponuka')).toBe('ponuka')
    expect(obrazovkaZCesty('/sprava/cennik')).toBe('sprava')
    expect(obrazovkaZCesty('/ucet')).toBe('ucet')
    expect(obrazovkaZCesty('/novy')).toBe('ina')
  })
  it('príklady: skripty firmy, potom pravidlá obrazovky', () => {
    expect(prikladyObrazovky('konfiguratory', { skripty: SKRIPTY, rola: 'admin' })).toEqual(['Kúpeľňa komplet', 'Maľovanie bytu', 'zapni podlahy a elektro'])
    expect(prikladyObrazovky('sprava', { skripty: SKRIPTY, rola: 'admin' })).toEqual(['skripty', 'cenník', 'zákazky'])
    expect(prikladyObrazovky('sprava', { skripty: [], rola: 'rozpoctar' })).toEqual(['cenník', 'zákazky'])
    expect(prikladyObrazovky('skladanie', { skripty: [], rola: 'admin', ukazkaKonfiguratora: 'zisk 1 700 €' })[0]).toBe('zisk 1 700 €')
    expect(prikladyObrazovky('zakazky', { skripty: [], rola: 'rozpoctar', cisloZakazky: 'AB-2026-004' })).toEqual(['nová zákazka Byt Nováková', 'otvor AB-2026-004', 'cenník'])
    expect(prikladyObrazovky('zakazky', { skripty: [], rola: 'citatel' })).toEqual(['nová zákazka Byt Nováková'])
    expect(zastupnyText(['zapni podlahy'])).toBe('Napríklad „zapni podlahy“')
    expect(zastupnyText([])).toBe('Čo mám spraviť?')
  })
})
