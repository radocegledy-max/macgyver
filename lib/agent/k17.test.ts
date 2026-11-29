/**
 * Agent bez AI nad novými tvarmi definície kola k17 (docs/KOLO-K17.md U18, U27; testovacia definícia jadra
 * `definiciaK17`): frázy rýchlych štartov („kúpeľňa so sprchou“), ďalšie mená dlaždice (`Dlazdica.frazy`), slová
 * návrhu („do každej izby“), karta veci („pridaj 3 nástenné do kuchyne“), voľba veci v príkaze („závesné umývadlo“),
 * číslo s jednotkou MJ dlaždice („3 hodiny“) a číselného parametra („8 m“), prepojenie veci za krok a otvorený
 * konfigurátor, ktorý nesúperí so svojimi dlaždicami. Správanie 01 – 05 overujú `prikaz.test.ts`, `podlaha.test.ts` …
 */
import { describe, expect, it } from 'vitest'

import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu, pridajKartyZPrikazu, pridajZPrikazu } from '@/lib/konfigurator/dynamicky/prace'
import type { Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaK17, konfigK17, vecK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'
import { vetyKariet, vetyPrepojeniaVeci, vetyStartu, vetyVeci } from './texty'

const M = miestnostiVzoru()
const MIESTNOSTI = M.map((m) => ({ kod: m.kod, nazov: m.nazov }))
const KOD = 'baterie-sanita-obklad-dlazba-radiatory'
const bezMedzier = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')

/** Definícia k17 s frázami štartu „Podľa zákazky“ a prepojenia umývadla (pás kroku). */
function definicia(): DefiniciaKonfiguratora {
  const d = definiciaK17()
  return {
    ...d,
    rychleStarty: d.rychleStarty.map((s) => (s.id === 'zakazka' ? { ...s, frazy: ['rezia podla zakazky', 'reziu podla zakazky', 'dopln reziu'] } : s)),
    kroky: d.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((dl) => (dl.id === 'umyvadlo' && dl.prepojenie ? { ...dl, prepojenie: { ...dl.prepojenie, frazy: ['predmety podla zdravotechniky'] } } : dl)) })),
  }
}
const DEF = definicia()

/** Kontext panela v Skladaní 09 (testovacia definícia) – ako `kontextPrikazu` v `AgentKontext`. */
function sk(konfig: KonfigModulu = konfigK17(), zmena: Partial<KontextPrikazu> = {}): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: [
      { kod: 'stavba-praca', nazov: 'Stavba – práca', zapnuty: true },
      { kod: KOD, nazov: 'Batérie / sanita / obklad / dlažba / radiátory', zapnuty: true },
      { kod: 'okna', nazov: 'Okná', zapnuty: true },
    ],
    miestnosti: ['Obývačka', 'Kuchyňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(DEF, konfig, null, M),
    miestnostiZakazky: MIESTNOSTI,
    otvoreny: KOD,
    starty: DEF.rychleStarty.flatMap((s) => (s.frazy ? [{ id: s.id, nazov: s.nazov, frazy: s.frazy }] : [])),
    ...zmena,
  }
}

const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const dl = (x: object) => ({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [], ...x })

describe('k17 – dlaždice príkazu z tvaru definície', () => {
  it('slová návrhu, číselné parametre, voľby v príkaze, karta veci, MJ a frázy – iba pri dlaždici, ktorá ich má', () => {
    const d = dlazdicePrikazu(DEF, konfigK17(), null, M)
    expect(d.find((x) => x.id === 'klima')).toMatchObject({ frazy: ['klimatizacia', 'klimosku'], vec: { navrh: 'Do každej izby', slova: ['do kazdej izby'], cisla: [{ id: 'trasa', nazov: 'Dĺžka trasy', jednotka: 'm' }] } })
    expect(d.find((x) => x.id === 'umyvadlo')?.vec?.volby).toEqual([
      { parameter: 'typ', id: 'doska', nazov: 'Na dosku', kratko: null },
      { parameter: 'typ', id: 'zavesne', nazov: 'Závesné', kratko: null },
    ])
    expect(d.find((x) => x.id === 'umyvadlo')?.prepojenie).toEqual({ frazy: ['predmety podla zdravotechniky'], krok: 'veci' })
    expect(d.find((x) => x.id === 'svietidlo')?.vec?.parameterKariet).toBe('typ')
    expect(d.find((x) => x.id === 'dohlad')).toMatchObject({ kusy: true, mj: 'hod', frazy: ['dohlad pri oknach'] })
    // vešiak nemá nič z toho – tvar ako v k14
    expect(d.find((x) => x.id === 'vesiak')).toEqual({ id: 'vesiak', nazov: 'Vešiak', krok: 'veci', zapnuta: false, vec: { navrh: null } })
  })
})

describe('k17 – rozpoznanie bez AI', () => {
  it('fráza rýchleho štartu = klik na štart; iná veta nie; mimo Skladania nie', () => {
    expect(rozpoznajPrikaz('kúpeľňa so sprchou', sk())).toEqual({ druh: 'start', start: 'kupelna' })
    expect(rozpoznajPrikaz('Pridaj kúpeľňu so sprchou.', sk())).toEqual({ druh: 'start', start: 'kupelna' })
    expect(rozpoznajPrikaz('pridaj réžiu podľa zákazky', sk())).toEqual({ druh: 'start', start: 'zakazka' })
    expect(rozpoznajPrikaz('doplň réžiu', sk())).toEqual({ druh: 'start', start: 'zakazka' })
    expect(rozpoznajPrikaz('kúpeľňa so sprchou a vaňou', sk()).druh).not.toBe('start')
    expect(rozpoznajPrikaz('kúpeľňa so sprchou', sk(konfigK17(), { obrazovka: 'vymery' })).druh).not.toBe('start')
  })

  it('ďalšie mená dlaždice (`Dlazdica.frazy`) a slová návrhu („do každej izby“)', () => {
    expect(rozpoznajPrikaz('pridaj klimošku do spálne', sk())).toEqual(dl({ kusy: [{ id: 'klima', pocet: null, miestnosti: ['m3'] }] }))
    expect(rozpoznajPrikaz('pridaj dohľad pri oknách', sk())).toEqual(dl({ zapnut: ['dohlad'] }))
    expect(rozpoznajPrikaz('pridaj klimatizáciu do každej izby', sk())).toEqual(dl({ kusy: [{ id: 'klima', pocet: null, miestnosti: 'navrh' }] }))
  })

  it('karta veci: kusy s voľbou karty, počet, miestnosti; bez miestnosti otázka kam', () => {
    expect(rozpoznajPrikaz('pridaj plafoniéru do spálne', sk())).toEqual(dl({ kusy: [{ id: 'svietidlo', pocet: null, miestnosti: ['m3'], volby: { typ: 'plafon' } }] }))
    expect(rozpoznajPrikaz('pridaj 3 nástenné do kuchyne', sk())).toEqual(dl({ kusy: [{ id: 'svietidlo', pocet: 3, miestnosti: ['m2'], volby: { typ: 'nastenne' } }] }))
    expect(rozpoznajPrikaz('pridaj nástenné do kúpeľne a WC', sk())).toEqual(dl({ kusy: [{ id: 'svietidlo', pocet: null, miestnosti: ['m5', 'm6'], volby: { typ: 'nastenne' } }] }))
    // karta veci nemá predvolené miesto – nehádá sa
    expect(rozpoznajPrikaz('pridaj plafoniéru', sk())).toEqual(dl({ bezMiesta: [{ id: 'svietidlo', pocet: null, cast: 'plafoniéru' }] }))
  })

  it('voľba veci v príkaze (`vPrikaze`): s názvom veci aj bez neho; bez príznaku sa voľba nehádá', () => {
    expect(rozpoznajPrikaz('pridaj závesné umývadlo do kúpeľne', sk())).toEqual(dl({ kusy: [{ id: 'umyvadlo', pocet: null, miestnosti: ['m5'], volby: { typ: 'zavesne' } }] }))
    expect(rozpoznajPrikaz('pridaj 2 umývadlá na dosku do kúpeľne', sk())).toEqual(dl({ kusy: [{ id: 'umyvadlo', pocet: 2, miestnosti: ['m5'], volby: { typ: 'doska' } }] }))
    // voľba výkonu klimatizácie nemá `vPrikaze` – časť nesedí, nič sa nehádá
    expect(rozpoznajPrikaz('pridaj klimatizáciu 2,5 kW do spálne', sk()).druh).not.toBe('dlazdice')
  })

  it('číslo s jednotkou: MJ dlaždice („3 hodiny“, „3 h“) a číselný parameter veci („8 m“)', () => {
    expect(rozpoznajPrikaz('pridaj dohľad pri osádzaní okien 3 hodiny', sk())).toEqual(dl({ nastavit: [{ id: 'dohlad', hodnota: '3' }] }))
    expect(rozpoznajPrikaz('pridaj 3 h koordinácie', sk())).toEqual(dl({ nastavit: [{ id: 'koordinacia', hodnota: '3' }] }))
    expect(rozpoznajPrikaz('pridaj 2 hodiny koordinácie a dohľad pri oknách 1 hod', sk())).toEqual(dl({ nastavit: [{ id: 'koordinacia', hodnota: '2' }, { id: 'dohlad', hodnota: '1' }] }))
    expect(rozpoznajPrikaz('pridaj klimatizáciu 8 m do spálne', sk())).toEqual(dl({ kusy: [{ id: 'klima', pocet: null, miestnosti: ['m3'], volby: { trasa: '8' } }] }))
    expect(rozpoznajPrikaz('pridaj klimatizáciu 7,5 m do spálne', sk())).toEqual(dl({ kusy: [{ id: 'klima', pocet: null, miestnosti: ['m3'], volby: { trasa: '7.5' } }] }))
    // jednotka, ktorú dlaždica nemá, a desatinné hodiny pri dlaždici na kusy – nič sa nehádá (príkaz ide ďalej – AI)
    expect(rozpoznajPrikaz('pridaj koordináciu 3 km', sk()).druh).toBe('nic')
    expect(rozpoznajPrikaz('pridaj koordináciu 2,5 hodiny', sk()).druh).toBe('nic')
    expect(rozpoznajPrikaz('pridaj koordináciu 3 km a vešiak', sk())).toEqual(dl({ nenajdene: ['koordináciu 3 km'], kusy: [{ id: 'vesiak', pocet: null, miestnosti: null }] }))
  })

  it('prepojenie veci: fráza = pás za krok', () => {
    expect(rozpoznajPrikaz('predmety podľa zdravotechniky', sk())).toEqual({ druh: 'prepojenie', dlazdica: 'umyvadlo', krok: 'veci' })
  })

  it('otvorený konfigurátor nesúperí so svojimi dlaždicami; iný konfigurátor áno (otázka ako k11)', () => {
    // „dlažbu“ sedí na dlaždicu Dlažba aj na názov otvoreného konfigurátora
    expect(rozpoznajPrikaz('pridaj dlažbu', sk()).druh).toBe('dlazdice')
    expect(rozpoznajPrikaz('pridaj dlažbu', sk(konfigK17(), { otvoreny: undefined })).druh).toBe('pracaCiKonfigurator')
    // výslovne konfigurátor
    expect(rozpoznajPrikaz('zapni konfigurátor dlažba', sk()).druh).toBe('konfiguratory')
    // dohľad pri oknách 18 vs konfigurátor Okná: Okná nie je otvorený – otázka ostáva
    expect(rozpoznajPrikaz('pridaj okná', sk({ ...konfigK17() }, { dlazdice: [...dlazdicePrikazu(DEF, konfigK17(), null, M), { id: 'okna', nazov: 'Okná', krok: 'rezia', zapnuta: false }] })).druh).toBe('pracaCiKonfigurator')
  })
})

describe('k17 – vykonanie pravidla a vety', () => {
  it('„3 hodiny“: vypnutá sa zapne s číslom, zapnutá s jedným výskytom ho pripočíta (kolo k22 A3 – „pridaj“ vždy pridáva)', () => {
    const r = pridajZPrikazu(k(), konfigK17(), { zapnut: [], kusy: [], nastavit: [{ id: 'dohlad', hodnota: '3' }] })
    expect(r.konfig.dlazdice.dohlad?.vyskyty.map((v) => v.kusy)).toEqual(['3'])
    expect(r.nastavene).toEqual([{ id: 'dohlad', nazov: 'Dohľad pri osádzaní okien', krok: 'rezia', vyskyt: 'n01', pred: null, po: '3', mj: 'hod' }])
    const vv = (x: typeof r) => bezMedzier(vetyVeci(x, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, konfigK17()), MIESTNOSTI, 'Inde').hlavna)
    expect(vv(r)).toBe('Pridaná práca: Dohľad pri osádzaní okien (rezia) · 3 hod.')
    const zap = konfigK17({ koordinacia: [vyskytK17('k1', { kusy: '4' })] })
    const z = pridajZPrikazu(k(), zap, { zapnut: [], kusy: [], nastavit: [{ id: 'koordinacia', hodnota: '6' }] })
    expect(z.konfig.dlazdice.koordinacia?.vyskyty[0]?.kusy).toBe('10')
    expect(vv(z)).toBe('Koordinácia: 4 → 10 hod.')
    // rovnaké číslo ako v zákazke sa tiež pripočíta (prepisuje iba „nastav / zmeň … na N“ – `zmenZPrikazu`)
    const rovnako = pridajZPrikazu(k(), zap, { zapnut: [], kusy: [], nastavit: [{ id: 'koordinacia', hodnota: '4' }] })
    expect(rovnako.konfig.dlazdice.koordinacia?.vyskyty[0]?.kusy).toBe('8')
    expect(vv(rovnako)).toBe('Koordinácia: 4 → 8 hod.')
    // viac výskytov – číslo sa nemení, veta povie prečo
    const dva = konfigK17({ koordinacia: [vyskytK17('k1', { kusy: '4' }), vyskytK17('k2', { kusy: '2' })] })
    const x = pridajZPrikazu(k(), dva, { zapnut: [], kusy: [], nastavit: [{ id: 'koordinacia', hodnota: '6' }] })
    expect(x.konfig).toBe(dva)
    expect(vv(x)).toBe('„Koordinácia“ je v zákazke viackrát – číslo zmeníte v konfigurátore.')
  })

  it('karta veci: kusy do karty s tou voľbou (nová karta / existujúca), názov karty a kusy karty vo vete', () => {
    const r = pridajZPrikazu(k(), konfigK17(), { zapnut: [], kusy: [{ id: 'svietidlo', pocet: 3, miestnosti: ['m2'], volby: { typ: 'nastenne' } }] })
    expect(r.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie?.miestnosti])).toEqual([['nastenne', { m2: '3' }]])
    const vv = (x: typeof r) => bezMedzier(vetyVeci(x, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, konfigK17()), MIESTNOSTI, 'Inde').hlavna)
    expect(vv(r)).toBe('Pridané: Nástenné – Kuchyňa 3×.')
    // existujúca karta s inou voľbou ostane, nová voľba = nová karta; tá istá voľba dostane kusy (spolu za kartu)
    const c = konfigK17({ svietidlo: [vecK17('s1', { m1: 1 }, 0, { parametre: { typ: 'plafon' } }), vecK17('s2', { m5: 2 }, 0, { parametre: { typ: 'nastenne' } })] })
    const y = pridajZPrikazu(k(), c, { zapnut: [], kusy: [{ id: 'svietidlo', pocet: null, miestnosti: ['m6'], volby: { typ: 'nastenne' } }] })
    expect(y.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.id, v.rozmiestnenie?.miestnosti])).toEqual([
      ['s1', { m1: '1' }],
      ['s2', { m5: '2', m6: '1' }],
    ])
    expect(vv(y)).toBe('Pridané: Nástenné – WC (spolu 3 ks).')
  })

  it('číselný parameter veci z príkazu a voľba podľa plochy vo vete', () => {
    const r = pridajZPrikazu(k(), konfigK17(), { zapnut: [], kusy: [{ id: 'klima', pocet: null, miestnosti: ['m3'], volby: { trasa: '8' } }] })
    expect(r.konfig.dlazdice.klima?.vyskyty[0]?.parametre).toMatchObject({ trasa: '8' })
    const v = vetyVeci(r, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, konfigK17()), MIESTNOSTI, 'Inde')
    // Spálňa 13,6 m² → pásmo do 25 m² = 2,5 kW
    expect(bezMedzier(v.hlavna)).toBe('Pridané: Klimatizácia – Spálňa · dĺžka trasy 8 m, 2,5 kW.')
    // izby z jedného pásma (do 25 m²) – jeden výskyt, voľba vo vete
    const izby = pridajZPrikazu(k(), konfigK17(), { zapnut: [], kusy: [{ id: 'klima', pocet: null, miestnosti: ['m1', 'm3'] }] })
    expect(bezMedzier(vetyVeci(izby, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, konfigK17()), MIESTNOSTI, 'Inde').hlavna)).toBe('Pridané: Klimatizácia – Obývačka, Spálňa · 2,5 kW.')
    // väčšia obývačka (30 m²) – iné pásmo = ďalší výskyt, každý so svojou voľbou
    const velka = M.map((m) => (m.kod === 'm1' ? { ...m, dlzka: '6', sirka: '5' } : m))
    const dve = pridajZPrikazu(k({ miestnosti: velka }), konfigK17(), { zapnut: [], kusy: [{ id: 'klima', pocet: null, miestnosti: ['m1', 'm3'] }] })
    expect(dve.konfig.dlazdice.klima?.vyskyty.map((v) => v.parametre.vykon)).toEqual(['k35', 'k25'])
    expect(bezMedzier(vetyVeci(dve, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, konfigK17()), MIESTNOSTI, 'Inde').hlavna)).toBe('Pridané: Klimatizácia – Obývačka · 3,5 kW; Klimatizácia – Spálňa · 2,5 kW.')
  })

  it('iná voľba pri veci bez opakovania: veta povie, kde to zmeniť', () => {
    const c = konfigK17({ vesiak: [vecK17('v1', { m5: 1 })] })
    const def = { ...DEF, kroky: DEF.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'zarubna' ? d : d)) })) }
    const r = pridajZPrikazu(k({ definicia: def }), c, { zapnut: [], kusy: [{ id: 'vesiak', pocet: null, miestnosti: ['m5'], volby: { x: 'y' } }] })
    expect(r.chyby).toEqual([{ id: 'vesiak', dovod: 'inaVolba' }])
    expect(vetyVeci(r, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, c), MIESTNOSTI, 'Inde').hlavna).toBe('„Vešiak“ už v zákazke je s inou voľbou – zmeníte ju v konfigurátore.')
  })

  it('vety štartu: pridané s hodinami, podľa zákazky, už je, nemalo kam; nič pri „Podľa zákazky“', () => {
    const v = vetyStartu({ pridane: [{ nazov: 'Dohľad pri osádzaní okien', mnozstvo: '2 hod' }, { nazov: 'Koordinácia', mnozstvo: null }], uz: ['Murovanie'], bezMiesta: [{ nazov: 'Radiátor', miesto: 'sOknom' }], zdroje: ['okná', 'stavebné práce'] }, true)
    expect(v).toEqual({
      hlavna: 'Pridané: Dohľad pri osádzaní okien (2 hod) a Koordinácia.',
      dalsie: ['Podľa zákazky: okná a stavebné práce.', 'Nepridané: Radiátor – zákazka nemá miestnosť s oknom.', 'Už je v zákazke: Murovanie.'],
      preskocene: [],
    })
    expect(vetyStartu({ pridane: [], uz: ['Murovanie'], bezMiesta: [], zdroje: [] }, true).hlavna).toBe('Už je tu všetko, čo sa k zákazke hodí.')
    expect(vetyStartu({ pridane: [], uz: ['Umývadlo'], bezMiesta: [], zdroje: [] }, false).hlavna).toBe('Už je v zákazke: Umývadlo.')
    expect(vetyStartu({ pridane: [], uz: [], bezMiesta: [], zdroje: [] }, false).hlavna).toBe('Nič sa nezmenilo.')
    // kolo k18 R3: veta karty štartu namiesto viet o veciach bez miesta (panel povie to isté, čo karta)
    const r3 = vetyStartu({ pridane: [{ nazov: 'Klimatizácia', mnozstvo: null }], uz: [], bezMiesta: [{ nazov: 'Radiátor', miesto: 'sOknom' }], zdroje: [], nepridane: 'Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa.' }, false)
    expect(r3).toEqual({ hlavna: 'Pridané: Klimatizácia.', dalsie: ['Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa.'], preskocene: [] })
    expect(vetyStartu({ pridane: [], uz: [], bezMiesta: [{ nazov: 'Kuchynská linka', miesto: 'vhodna' }], zdroje: [], nepridane: 'V zákazke nie je miestnosť označená ako kuchyňa.' }, false).hlavna).toBe('V zákazke nie je miestnosť označená ako kuchyňa.')
    expect(vetyStartu({ pridane: [], uz: [], bezMiesta: [{ nazov: 'Radiátor', miesto: 'sOknom' }], zdroje: [], nepridane: null }, false).hlavna).toBe('Nepridané: Radiátor – zákazka nemá miestnosť s oknom.')
  })

  it('vety pásu prepojenia pri veciach: kusy po miestnostiach a „Inde“; nič – prečo', () => {
    const v = vetyPrepojeniaVeci(
      [
        { nazov: 'Umývadlo', pridane: [{ volba: 'stoj', vyskyt: 'u1', kody: ['m5'], rozmiestnenie: { miestnosti: { m5: '2' }, inde: '0' } }] },
        { nazov: 'Vešiak', pridane: [{ volba: '', vyskyt: 'v1', kody: [], rozmiestnenie: { miestnosti: {}, inde: '1' } }] },
      ],
      MIESTNOSTI,
      { bezPrepojenia: 'V Zdravotechnike zatiaľ nič nie je.', inde: 'Inde' },
      null,
    )
    expect(v.hlavna).toBe('Pridané: Umývadlo – Kúpeľňa 2×; Vešiak – Inde.')
    expect(vetyPrepojeniaVeci([], MIESTNOSTI, { bezPrepojenia: 'V Zdravotechnike zatiaľ nič nie je.', inde: 'Inde' }, 'bezPrepojenia').hlavna).toBe('V Zdravotechnike zatiaľ nič nie je.')
    expect(vetyPrepojeniaVeci([], MIESTNOSTI, { bezPrepojenia: '', inde: 'Inde' }, 'vsetkyMaju').hlavna).toBe('Čo je v druhom konfigurátore, tu už všetko je.')
  })
})

describe('k17 – karty z plôch práce v príkaze (U1)', () => {
  const pl = (id: string, miestnosti: string[]): Vyskyt => ({ id, parametre: {}, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
  const ZDROJE: Record<string, ZdrojPrac> = {
    'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: prazdnyKonfig({ dlazdice: { obklad: { zapnuta: true, vyskyty: [pl('o1', ['m5']), pl('o2', ['m2'])] } } }) },
  }
  it('„pridaj obklad do kúpeľne“ = predvolená karta s plochou kúpeľne; bez miestnosti všetky voľné plochy; bez plochy veta', () => {
    expect(rozpoznajPrikaz('pridaj obklad do kúpeľne', sk())).toEqual(dl({ karty: [{ id: 'obklad', volba: 'o120', predvolena: true, miestnosti: ['m5'], cast: 'obklad' }] }))
    expect(dlazdicePrikazu(DEF, konfigK17(), null, M).find((x) => x.id === 'obklad')?.plochy).toBe(true)
    const r = pridajKartyZPrikazu(k({ zdroje: ZDROJE }), konfigK17(), [{ id: 'obklad', volba: 'o120', predvolena: true, miestnosti: ['m5'], cast: 'obklad' }])
    expect(r.konfig.dlazdice.obklad?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([['o120', ['o1']]])
    expect(vetyKariet(r, MIESTNOSTI, null).hlavna).toBe('Pridané: Obklad 60 × 120 – Kúpeľňa.')
    const vsetky = pridajKartyZPrikazu(k({ zdroje: ZDROJE, noveId: idVyskytov('p') }), r.konfig, [{ id: 'obklad', volba: 'o120', predvolena: false, miestnosti: null, cast: 'obklad' }])
    expect(vsetky.konfig.dlazdice.obklad?.vyskyty.map((v) => v.plochy)).toEqual([['o1', 'o2']])
    // mozaika: v 01 nie je obklad formátu mozaiky – veta, nič sa nepridá
    const moz = pridajKartyZPrikazu(k({ zdroje: ZDROJE }), konfigK17(), [{ id: 'obklad', volba: 'moz', predvolena: false, miestnosti: null, cast: 'mozaiku' }])
    expect(moz.konfig.dlazdice).toEqual({})
    expect(vetyKariet(moz, MIESTNOSTI, null).hlavna).toBe('Pri „Mozaika“ nie je voľná plocha – v konfigurátore, z ktorého sa m² berú, sa tam nekladie.')
  })
})
