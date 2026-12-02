import { describe, expect, it } from 'vitest'

import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia03, konfig03, prazdnyKonfig03, vec } from '@/lib/testy/zdravotechnika'
import { cielePrechodov, obrazovkaZCesty, prikladyObrazovky, textPrikladuPrace, zakazkaZCesty, zastupnyText } from './obrazovky'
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

/** Dlaždice prác dynamického konfigurátora 01 (výber) – pravidlo „pridaj <práca>“ (kolo k11). */
const DLAZDICE = [
  { id: 'priecky', nazov: 'Priečky', krok: 'Búranie', zapnuta: false },
  { id: 'zarubne', nazov: 'Oceľové zárubne', krok: 'Búranie', zapnuta: false },
  { id: 'vchodDem', nazov: 'Vchodové dvere so zárubňou', krok: 'Búranie', zapnuta: false },
  { id: 'novePriecky', nazov: 'Nové priečky', krok: 'Murovanie a omietky', zapnuta: false },
  { id: 'stierkovanie', nazov: 'Stierkovanie', krok: 'Murovanie a omietky', zapnuta: false },
  { id: 'nivelizacia', nazov: 'Nivelizácia', krok: 'Murovanie a omietky', zapnuta: false },
  { id: 'dlazba', nazov: 'Dlažba', krok: 'Podlahy', zapnuta: false },
  { id: 'malba', nazov: 'Maľba', krok: 'Maľovanie', zapnuta: true },
  { id: 'zakryvanie', nazov: 'Zakrývanie', krok: 'Na záver', zapnuta: false },
]

const ID = '0b6f2a8e-4c1d-4e5f-9a7b-3c2d1e0f9a8b'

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

describe('pridaj / zapni <práca> – dynamický konfigurátor (kolo k11)', () => {
  const sk = (zmena: Partial<KontextPrikazu> = {}) => kontext({ obrazovka: 'skladanie', dlazdice: DLAZDICE, ...zmena })
  it('zapne dlaždicu ako klik; viac naraz; iný tvar slova; už zapnutá sa povie', () => {
    expect(rozpoznajPrikaz('pridaj nivelizáciu', sk())).toEqual({ druh: 'dlazdice', zapnut: ['nivelizacia'], uzZapnute: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('zapni stierkovanie a zakrývanie', sk())).toMatchObject({ druh: 'dlazdice', zapnut: ['stierkovanie', 'zakryvanie'] })
    expect(rozpoznajPrikaz('pridaj maľbu', sk())).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: ['malba'], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('pridaj prácu „Stierkovanie“', sk())).toMatchObject({ druh: 'dlazdice', zapnut: ['stierkovanie'] })
    // „priečky“ = Priečky (prvé slovo), nie Nové priečky; celý názov rozlíši
    expect(rozpoznajPrikaz('pridaj priečky', sk())).toMatchObject({ zapnut: ['priecky'] })
    expect(rozpoznajPrikaz('pridaj nové priečky', sk())).toMatchObject({ zapnut: ['novePriecky'] })
    expect(rozpoznajPrikaz('pridaj nivelizáciu a Xyž', sk())).toMatchObject({ zapnut: ['nivelizacia'], nenajdene: ['Xyž'] })
    // úvodzovky okolo názvu (príklad pod poľom) – časť ako ju používateľ napísal
    expect(rozpoznajPrikaz('Pridaj „Zárubňu“', sk())).toMatchObject({ nejasne: [{ cast: 'Zárubňu' }] })
  })

  it('práca aj konfigurátor s rovnakým názvom: otázka čipmi, slovo „prácu“ / „konfigurátor“ rozhodne, nič sa nehádá', () => {
    // „dlažbu“ sedí na prácu Dlažba aj na konfigurátor Batérie / sanita / obklad / dlažba → panel sa opýta
    expect(rozpoznajPrikaz('Pridaj dlažbu', sk())).toEqual({ druh: 'pracaCiKonfigurator', zvysok: 'dlažbu', dlazdice: ['dlazba'], konfiguratory: ['baterie'] })
    expect(rozpoznajPrikaz('zapni dlažbu', sk())).toMatchObject({ druh: 'pracaCiKonfigurator', dlazdice: ['dlazba'], konfiguratory: ['baterie'] })
    // čipy príkaz zopakujú so slovom, ktoré povie, čo používateľ myslí
    expect(rozpoznajPrikaz('pridaj prácu dlažbu', sk())).toEqual({ druh: 'dlazdice', zapnut: ['dlazba'], uzZapnute: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('zapni konfigurátor dlažbu', sk())).toEqual({ druh: 'konfiguratory', zapnut: ['baterie'], vypnut: [], nenajdene: [], nejasne: [] })
    // iba jedno z pravidiel vysvetlí celý príkaz → to (dve práce; dva konfigurátory)
    expect(rozpoznajPrikaz('pridaj dlažbu a maľbu', sk())).toEqual({ druh: 'dlazdice', zapnut: ['dlazba'], uzZapnute: ['malba'], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('zapni dlažbu a svietidlá', sk())).toEqual({ druh: 'konfiguratory', zapnut: ['baterie', 'svietidla'], vypnut: [], nenajdene: [], nejasne: [] })
    // obe iba časť → konfigurátory ako doteraz (veta povie, čo sa nenašlo)
    expect(rozpoznajPrikaz('pridaj dlažbu a xyz', sk())).toMatchObject({ druh: 'konfiguratory', zapnut: ['baterie'], nenajdene: ['xyz'] })
    // vypnutie a odobratie prác pravidlo nerobí – ostáva konfigurátor; mimo dynamického Skladania sa nič nemení
    expect(rozpoznajPrikaz('vypni dlažbu', sk())).toMatchObject({ druh: 'konfiguratory', vypnut: ['baterie'] })
    expect(rozpoznajPrikaz('pridaj dlažbu', sk({ dlazdice: [] }))).toMatchObject({ druh: 'konfiguratory', zapnut: ['baterie'] })
    expect(rozpoznajPrikaz('pridaj dlažbu', sk({ obrazovka: 'konfiguratory' }))).toMatchObject({ druh: 'konfiguratory', zapnut: ['baterie'] })
    // príklad, na ktorý by sa panel musel spýtať, sa pod poľom neukáže
    const nejednoznacny = (t: string) => rozpoznajPrikaz(t, sk({ dlazdice: [...DLAZDICE, { id: 'plavajuca', nazov: 'Plávajúca podlaha', krok: 'Podlahy', zapnuta: false }] })).druh === 'pracaCiKonfigurator'
    expect(prikladyObrazovky('skladanie', { rola: 'rozpoctar', vZakazke: true, ukazkaKonfiguratora: 'zisk 1 700 €', pracaKonfiguratora: 'pridaj stierkovanie', nejednoznacny })).toEqual(['zisk 1 700 €', 'pridaj stierkovanie', 'ponuka'])
  })

  it('rovnako silná zhoda na viac dlaždíc = nejasné (čipy); mimo Skladania nie', () => {
    expect(rozpoznajPrikaz('pridaj zárubňu', sk())).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [{ cast: 'zárubňu', ids: ['zarubne', 'vchodDem'] }] })
    // s miestnosťou to pravidlo nie je (všetky slová musia sedieť) → AI
    expect(rozpoznajPrikaz('pridaj nivelizáciu do kúpeľne', sk())).toEqual({ druh: 'nic' })
    expect(rozpoznajPrikaz('pridaj nivelizáciu', sk({ obrazovka: 'vymery' }))).toEqual({ druh: 'nic' })
    expect(rozpoznajPrikaz('pridaj nivelizáciu', sk({ dlazdice: [] }))).toEqual({ druh: 'nic' })
    expect(rozpoznajPrikaz('pridaj nivelizáciu', sk({ vZakazke: false }))).toEqual({ druh: 'nic' })
    // kolo k18 (R1): odobratie je pravidlo – práca, ktorá v rozpočte nie je, sa povie vetou (`mimo`); mimo Skladania nie
    expect(rozpoznajPrikaz('odober nivelizáciu', sk())).toMatchObject({ druh: 'odobrat', casti: [], mimo: ['nivelizacia'] })
    expect(rozpoznajPrikaz('odober nivelizáciu', sk({ obrazovka: 'vymery' }))).toEqual({ druh: 'nic' })
    expect(rozpoznajPrikaz('pridaj xyz', sk())).toEqual({ druh: 'nic' })
  })

  it('príklad pod poľom so skutočnou dlaždicou: názov bez skloňovania (úvodzovky, kde by sa koncovka menila)', () => {
    expect(textPrikladuPrace('Stierkovanie')).toBe('pridaj stierkovanie')
    expect(textPrikladuPrace('Priečky')).toBe('pridaj priečky')
    expect(textPrikladuPrace('Maľba')).toBe('pridaj „Maľba“')
    expect(textPrikladuPrace('Doprava a odvoz odpadu')).toBe('pridaj „Doprava a odvoz odpadu“')
    expect(rozpoznajPrikaz(textPrikladuPrace('Nivelizácia'), sk())).toMatchObject({ zapnut: ['nivelizacia'] })
    expect(prikladyObrazovky('skladanie', { rola: 'rozpoctar', vZakazke: true, ukazkaKonfiguratora: 'zisk 1 700 €', pracaKonfiguratora: 'pridaj stierkovanie' })).toEqual(['zisk 1 700 €', 'pridaj stierkovanie', 'zapni podlahy'])
    expect(prikladyObrazovky('skladanie', { rola: 'rozpoctar', vZakazke: true, pracaKonfiguratora: null })).toEqual(['zaokrúhli predaj na 9 000 €', 'zapni podlahy', 'ponuka'])
    // Čitateľ a odoslaná verzia príklad nedostanú
    expect(prikladyObrazovky('skladanie', { rola: 'citatel', vZakazke: true, pracaKonfiguratora: 'pridaj stierkovanie' })).toEqual(['ponuka'])
    expect(prikladyObrazovky('skladanie', { rola: 'rozpoctar', vZakazke: true, lenCitanie: true, pracaKonfiguratora: 'pridaj stierkovanie' })).toEqual(['ponuka'])
  })
})

describe('pridaj <vec> – počet a miestnosť (kolo k14, 03 Zdravotechnika)', () => {
  const MIESTNOSTI = miestnostiVzoru().map((m) => ({ kod: m.kod, nazov: m.nazov }))
  const sk03 = (zmena: Partial<KontextPrikazu> = {}, konfig = prazdnyKonfig03()) =>
    kontext({ obrazovka: 'skladanie', dlazdice: dlazdicePrikazu(definicia03(), konfig), miestnostiZakazky: MIESTNOSTI, ...zmena })
  const veci = (kusy: unknown[], x: object = {}) => ({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [], kusy, ...x })

  it('„pridaj 4 radiátory“, „pridaj dve umývadlá“: počet na začiatku (číslom aj slovom); bez miestnosti = rozhodne návrh', () => {
    expect(rozpoznajPrikaz('pridaj 4 radiátory', sk03())).toEqual(veci([{ id: 'radiator', pocet: 4, miestnosti: null }]))
    expect(rozpoznajPrikaz('Pridaj dve umývadlá', sk03())).toEqual(veci([{ id: 'umyvadlo', pocet: 2, miestnosti: null }]))
    expect(rozpoznajPrikaz('pridaj 2 ks radiátorov', sk03())).toEqual(veci([{ id: 'radiator', pocet: 2, miestnosti: null }]))
    // vec aj zapnutá ide do kusov (pridá kus), nie medzi „už je“
    expect(rozpoznajPrikaz('pridaj wc', sk03({}, konfig03({ wc: [vec('w1', { m6: 1 })] })))).toEqual(veci([{ id: 'wc', pocet: null, miestnosti: null }]))
  })

  it('„pridaj umývadlo do kúpeľne“: koncovka s miestnosťami zákazky (pády, viac miestností, predložky), návrh, všetky', () => {
    expect(rozpoznajPrikaz('pridaj umývadlo do kúpeľne', sk03())).toEqual(veci([{ id: 'umyvadlo', pocet: null, miestnosti: ['m5'] }]))
    expect(rozpoznajPrikaz('pridaj wc a umývadlo do kúpeľne', sk03())).toEqual(
      veci([
        { id: 'wc', pocet: null, miestnosti: ['m5'] },
        { id: 'umyvadlo', pocet: null, miestnosti: ['m5'] },
      ]),
    )
    expect(rozpoznajPrikaz('pridaj 2 radiátory do obývačky a spálne', sk03())).toEqual(veci([{ id: 'radiator', pocet: 2, miestnosti: ['m1', 'm3'] }]))
    expect(rozpoznajPrikaz('pridaj radiátor do detskej izby', sk03())).toEqual(veci([{ id: 'radiator', pocet: null, miestnosti: ['m4'] }]))
    expect(rozpoznajPrikaz('pridaj umývadlo v kúpeľni a vo WC', sk03())).toEqual(veci([{ id: 'umyvadlo', pocet: null, miestnosti: ['m5', 'm6'] }]))
    expect(rozpoznajPrikaz('pridaj radiátory do každej miestnosti s oknom', sk03())).toEqual(veci([{ id: 'radiator', pocet: null, miestnosti: 'navrh' }]))
    expect(rozpoznajPrikaz('pridaj radiátor do všetkých miestností', sk03())).toEqual(veci([{ id: 'radiator', pocet: null, miestnosti: 'vsetky' }]))
    // „Kúpeľňa 2“: „do kúpeľne 2“ ju nájde, „do kúpeľne“ ostane Kúpeľňa
    const dve = [...MIESTNOSTI, { kod: 'm8', nazov: 'Kúpeľňa 2' }]
    expect(rozpoznajPrikaz('pridaj vaňu do kúpeľne 2', sk03({ miestnostiZakazky: dve }))).toEqual(veci([{ id: 'vana', pocet: null, miestnosti: ['m8'] }]))
    expect(rozpoznajPrikaz('pridaj vaňu do kúpeľne', sk03({ miestnostiZakazky: dve }))).toEqual(veci([{ id: 'vana', pocet: null, miestnosti: ['m5'] }]))
  })

  it('nič nehádať: miestnosť, ktorú zákazka nemá, a koncovka pri práci, ktorá nie je vec = ako doteraz (AI)', () => {
    expect(rozpoznajPrikaz('pridaj umývadlo do kúpeľne 2', sk03())).toEqual({ druh: 'nic' })
    expect(rozpoznajPrikaz('pridaj umývadlo do kúpeľne', sk03({ miestnostiZakazky: [] }))).toEqual({ druh: 'nic' })
    // Rozvody nie sú vec – „do kúpeľne“ sa nečíta, príkaz ide AI
    expect(rozpoznajPrikaz('pridaj rozvody do kúpeľne', sk03())).toEqual({ druh: 'nic' })
    // 01 s miestnosťami zákazky v kontexte: bez zmeny
    expect(rozpoznajPrikaz('pridaj nivelizáciu do kúpeľne', kontext({ obrazovka: 'skladanie', dlazdice: DLAZDICE, miestnostiZakazky: MIESTNOSTI }))).toEqual({ druh: 'nic' })
    expect(rozpoznajPrikaz('pridaj 4 radiátory', sk03({ obrazovka: 'vymery' }))).toEqual({ druh: 'nic' })
  })

  it('kusová dlaždica s počtom (vypnutá) do kusov; zapnutá a dlaždica bez kusov: počet sa nepoužije a povie', () => {
    expect(rozpoznajPrikaz('pridaj 2 presuny meračov', sk03())).toEqual(veci([{ id: 'merace', pocet: 2, miestnosti: null }]))
    expect(rozpoznajPrikaz('pridaj 2 pomocné materiály', sk03())).toEqual({ druh: 'dlazdice', zapnut: ['pomocny'], uzZapnute: [], nenajdene: [], nejasne: [], pocetNepouzity: [{ id: 'pomocny', dovod: 'nieKusy' }] })
    const zap = sk03({ dlazdice: dlazdicePrikazu(definicia03(), konfig03({ merace: [{ ...vec('p1', {}), rozmiestnenie: undefined, kusy: '1' }] })) })
    expect(rozpoznajPrikaz('pridaj 3 presuny meračov', zap)).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: ['merace'], nenajdene: [], nejasne: [], pocetNepouzity: [{ id: 'merace', dovod: 'zapnuta' }] })
    // 01: „pridaj 2 maľby“ = Maľba (zapnutá) + veta o počte; bez čísla presne ako kolo k11
    expect(rozpoznajPrikaz('pridaj 2 maľby', kontext({ obrazovka: 'skladanie', dlazdice: DLAZDICE }))).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: ['malba'], nenajdene: [], nejasne: [], pocetNepouzity: [{ id: 'malba', dovod: 'nieKusy' }] })
  })

  it('vec aj konfigurátor (Batérie / … / radiátory): otázka čipmi; čip „pridaj prácu …“ ide do kusov', () => {
    expect(rozpoznajPrikaz('pridaj radiátor', sk03())).toEqual({ druh: 'pracaCiKonfigurator', zvysok: 'radiátor', dlazdice: ['radiator'], konfiguratory: ['baterie'] })
    expect(rozpoznajPrikaz('pridaj prácu radiátor', sk03())).toEqual(veci([{ id: 'radiator', pocet: null, miestnosti: null }]))
    // s počtom alebo miestnosťou konfigurátor nesedí – rozhodne vec
    expect(rozpoznajPrikaz('pridaj 4 radiátory', sk03())).toMatchObject({ druh: 'dlazdice' })
  })
})

describe('obrazovky', () => {
  it('obrazovka podľa trasy', () => {
    expect(obrazovkaZCesty('/')).toBe('zakazky')
    expect(obrazovkaZCesty('/zakazky')).toBe('zakazky')
    expect(obrazovkaZCesty('/zakazky/123')).toBe('zakazka')
    expect(obrazovkaZCesty('/konfiguratory')).toBe('konfiguratory')
    expect(obrazovkaZCesty('/vymery')).toBe('vymery')
    expect(obrazovkaZCesty('/modul/podlaha')).toBe('skladanie')
    expect(obrazovkaZCesty('/ponuka')).toBe('ponuka')
    expect(obrazovkaZCesty('/sprava/cennik')).toBe('sprava')
    expect(obrazovkaZCesty('/ucet')).toBe('ucet')
    expect(obrazovkaZCesty('/novy')).toBe('ina')
  })
  it('príklady: skripty firmy, potom pravidlá obrazovky', () => {
    expect(prikladyObrazovky('konfiguratory', { skripty: SKRIPTY, rola: 'admin', vZakazke: true })).toEqual(['Kúpeľňa komplet', 'Maľovanie bytu', 'zapni podlahy a elektro'])
    expect(prikladyObrazovky('sprava', { skripty: SKRIPTY, rola: 'admin', vZakazke: false })).toEqual(['skripty', 'cenník', 'zákazky'])
    expect(prikladyObrazovky('sprava', { skripty: [], rola: 'rozpoctar', vZakazke: false })).toEqual(['cenník', 'zákazky'])
    expect(prikladyObrazovky('skladanie', { skripty: [], rola: 'admin', vZakazke: true, ukazkaKonfiguratora: 'zisk 1 700 €' })[0]).toBe('zisk 1 700 €')
    expect(prikladyObrazovky('zakazky', { skripty: [], rola: 'rozpoctar', vZakazke: false, cisloZakazky: 'AB-2026-004' })).toEqual(['nová zákazka Byt Nováková', 'otvor AB-2026-004', 'cenník'])
    // Čitateľ nedostane príklad, ktorý mení dáta (nová zákazka), ani cenník
    expect(prikladyObrazovky('zakazky', { skripty: [], rola: 'citatel', vZakazke: false })).toEqual([])
    expect(prikladyObrazovky('zakazky', { skripty: [], rola: 'citatel', vZakazke: false, cisloZakazky: 'AB-2026-004' })).toEqual(['otvor AB-2026-004'])
    expect(prikladyObrazovky('konfiguratory', { skripty: [], rola: 'citatel', vZakazke: true })).toEqual(['výmery', 'ponuka'])
    // odoslaná verzia ako Čitateľ: bez skriptov a úprav
    expect(prikladyObrazovky('konfiguratory', { skripty: SKRIPTY, rola: 'rozpoctar', vZakazke: true, lenCitanie: true })).toEqual(['výmery', 'ponuka'])
    // bez aktívnej zákazky nie sú príklady kroku zákazky
    expect(prikladyObrazovky('vymery', { skripty: SKRIPTY, rola: 'admin', vZakazke: false })).toEqual([])
    // detail zákazky: „ponuka“ a „výmery“ iba s jej id (otvoria ju)
    expect(prikladyObrazovky('zakazka', { rola: 'rozpoctar', vZakazke: false })).toEqual(['zákazky'])
    expect(prikladyObrazovky('zakazka', { rola: 'citatel', vZakazke: false, detailZakazky: ID })).toEqual(['ponuka', 'výmery', 'zákazky'])
    // Ponuka v paneli: texty pre klienta majú vlastnú časť
    expect(prikladyObrazovky('ponuka', { rola: 'admin', vZakazke: true })).toEqual(['text ponuky', 'e-mail klientovi', 'výmery'])
    expect(prikladyObrazovky('ponuka', { rola: 'admin', vZakazke: true, bezTextovPonuky: true })).toEqual(['výmery', 'zapni podlahy'])
    expect(prikladyObrazovky('ponuka', { rola: 'citatel', vZakazke: true, bezTextovPonuky: true })).toEqual(['výmery'])
    expect(zastupnyText(['zapni podlahy'])).toBe('Napríklad „zapni podlahy“')
    expect(zastupnyText([])).toBe('Čo mám spraviť?')
  })
  it('detail zákazky: id z adresy, „ponuka“ a „výmery“ zákazku otvoria', () => {
    expect(zakazkaZCesty(`/zakazky/${ID}`)).toBe(ID)
    expect(zakazkaZCesty('/zakazky')).toBeNull()
    expect(zakazkaZCesty('/zakazky/123')).toBeNull()
    const ciele = cielePrechodov('citatel', null, ID)
    expect(cielPrechodu('ponuka', ciele)?.href).toBe(`/zakazky/${ID}/otvorit?ciel=ponuka`)
    expect(cielPrechodu('výmery', ciele)?.href).toBe(`/zakazky/${ID}/otvorit?ciel=vymery`)
    expect(cielPrechodu('konfigurátory', ciele)?.href).toBe(`/zakazky/${ID}/otvorit`)
    // s aktívnou zákazkou v kroku platia jej kroky
    expect(cielPrechodu('ponuka', cielePrechodov('admin', { prvyKonfigurator: null }, ID))?.href).toBe('/ponuka')
  })
})

/** Rozpoznanie, ktoré mení zákazku alebo dáta (Čitateľ ho v príkladoch dostať nesmie). */
const MENI_DATA = new Set(['skript', 'vyberSkriptu', 'ciel', 'ulozitSkript', 'novaZakazka', 'sprievodca', 'konfiguratory', 'dlazdice', 'zvycajne', 'pracaCiKonfigurator', 'miestnosti', 'text'])
const OBRAZOVKY = ['zakazky', 'zakazka', 'konfiguratory', 'vymery', 'skladanie', 'ponuka', 'sprava', 'ucet', 'ina'] as const
const ROLY = ['admin', 'rozpoctar', 'citatel'] as const

describe('príklady pod poľom vždy niečo spravia', () => {
  for (const obrazovka of OBRAZOVKY)
    for (const rola of ROLY)
      for (const vZakazke of [true, false])
        for (const lenCitanie of [false, true]) {
          // panel: aktívna zákazka iba v kroku zákazky; detail zákazky má id z adresy
          const vKroku = vZakazke && (obrazovka === 'konfiguratory' || obrazovka === 'vymery' || obrazovka === 'skladanie' || obrazovka === 'ponuka')
          const detailZakazky = obrazovka === 'zakazka' && vZakazke ? ID : null
          const skripty = rola === 'citatel' ? [] : SKRIPTY
          it(`${obrazovka} · ${rola} · ${vKroku ? 's aktívnou zákazkou' : 'bez zákazky'}${detailZakazky ? ' (detail)' : ''}${lenCitanie ? ' · len na čítanie' : ''}`, () => {
            const k = { rola, vZakazke: vKroku, cisloZakazky: 'AB-2026-004', detailZakazky, lenCitanie: vKroku && lenCitanie }
            const priklady = [
              ...prikladyObrazovky(obrazovka, { ...k, skripty }),
              ...prikladyObrazovky(obrazovka, { ...k, skripty: [], bezTextovPonuky: true }),
              ...(obrazovka === 'skladanie' ? prikladyObrazovky(obrazovka, { ...k, skripty: [], ukazkaKonfiguratora: 'zisk 1 700 €' }) : []),
              ...(obrazovka === 'skladanie' ? prikladyObrazovky(obrazovka, { ...k, skripty: [], pracaKonfiguratora: textPrikladuPrace('Stierkovanie') }) : []),
            ]
            const kontextPanela = kontext({
              obrazovka,
              vZakazke: vKroku,
              skripty,
              konfiguratory: vKroku ? KONFIGURATORY : [],
              ciele: cielePrechodov(rola, vKroku ? { prvyKonfigurator: 'stavba-praca' } : null, detailZakazky),
              ...(obrazovka === 'skladanie' && vKroku ? { dlazdice: DLAZDICE } : {}),
            })
            for (const p of priklady) {
              const r = rozpoznajPrikaz(p, kontextPanela)
              expect(['nic', 'mimoZakazky', 'prazdny'], `„${p}“ → ${r.druh}`).not.toContain(r.druh)
              if (rola === 'citatel' || k.lenCitanie) expect(MENI_DATA.has(r.druh), `„${p}“ mení dáta (${r.druh})`).toBe(false)
            }
          })
        }
})
