/**
 * Správa → Dlaždice a voľby pri veciach (konfigurátor 03 Zdravotechnika, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6):
 * čisté úpravy (`upravy`), polia formulára (`formular`), texty (`texty`), náhľady (`nahlad`) a ľudské hlášky (`chyby`)
 * nad definíciou 03 – a že definície 01 a 02 tvar vecí nemajú (editor im nové polia neukáže).
 */
import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, Odporucanie, PravidloSucasti, SablonaMiestnosti, VyskytStartu } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia01, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03, idKatalogu03, miestnostiBezWc, PRIRAZKA_03, snimka03 } from '@/lib/testy/zdravotechnika'
import { chybyDefinicie, textChyby, zdrojeOverenia } from './chyby'
import {
  dalsieMiesto,
  druhMiesta,
  duplicitneMiesta,
  kdeStartu,
  kusyStartu,
  miestoDruhu,
  nastavKrat,
  nastavKusyStartu,
  nastavTlacidlo,
  nastavVyskytOdporucania,
  nastavZKonfiguratora,
  novePravidloKusov,
  zmenDlazdicuOdporucania,
  zmenKdeStartu,
} from './formular'
import { cenaDlazdice, nahladStartu, nahladVyskytuStartu } from './nahlad'
import { jednoduchyStav, zJednoduchehoStavu } from './podmienky'
import { nahladNazvu, nazovPolozkySucasti } from './sablona'
import { MIESTA_KUSU, NAVRHY_MNOZSTVA, PRAVIDLA_SUCASTI, textInde, textKamIdePrvyKus, textMiestaKusu, textPravidla, textSucastiVeci, textZdroja, ZDROJE_MNOZSTVA } from './texty'
import {
  dlazdiceSoZnackou,
  jeVec,
  maVeci,
  miestoDlazdice,
  naKusyPoMiestnostiach,
  nahradDlazdicu,
  nastavBezHlavnehoRiadku,
  nastavPolozkuVariantu,
  novaDlazdica,
  novaSucastVeci,
  ratanieZPloch,
  riadkyVariantu,
  sucastiSCipom,
  znackyDlazdic,
} from './upravy'

const def = definicia03()
const dl = (id: string, d: DefiniciaKonfiguratora = def) => miestoDlazdice(d, id)?.dlazdica as Dlazdica
const sucast = (d: Dlazdica, id: string) => d.sucasti.find((s) => s.id === id)!
/** Šablóna miestností vzoru (WC so značkou wc). */
const sablona: SablonaMiestnosti[] = miestnostiVzoru().map((m) => ({ id: m.kod, kod: m.kod, nazov: m.nazov, poradie: m.poradie, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: m.znacky, vNovejZakazke: false }))
const vs = (dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x })
const ZDROJ_01 = { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }
const nb = (t: string) => t.replaceAll(' ', ' ')

describe('upravy – tvar vecí', () => {
  it('03 má tvar vecí, 01 a 02 nie (editor im nové polia neukáže)', () => {
    expect(maVeci(def)).toBe(true)
    expect(maVeci(definicia01())).toBe(false)
    expect(maVeci(definicia02())).toBe(false)
    // samotná voľba prepisu podľa položky tiež
    expect(maVeci({ ...definicia01(), prepisPodlaPolozky: true })).toBe(true)
    expect([jeVec(dl('wc')), jeVec(dl('rozvody')), jeVec(dl('merace'))]).toEqual([true, true, false])
    // vlastná položka kroku: z plôch ráta iba 01 – v 02 a 03 zadáva rozpočtár množstvo (karta „…, množstvo a cena“)
    expect([ratanieZPloch(definicia01()), ratanieZPloch(definicia02()), ratanieZPloch(def)]).toEqual([true, false, false])
  })

  it('bez hlavného riadku: hlavný riadok sa stane prvou súčasťou (cena a názov sa nestratia); vypnutie pole odoberie', () => {
    const d01 = definicia01()
    const parapety = dl('parapety', d01)
    const bez = nastavBezHlavnehoRiadku({ ...parapety, sucasti: [] }, true)
    expect(bez).toMatchObject({ bezHlavnehoRiadku: true, cena: { druh: 'ziadna' } })
    expect(bez.sucasti).toEqual([expect.objectContaining({ nazov: parapety.nazovHlavnej, cena: parapety.cena, nazovRiadku: parapety.nazovRiadku, mnozstvo: { druh: 'hlavne' }, zapnuta: true })])
    expect('bezHlavnehoRiadku' in nastavBezHlavnehoRiadku(bez, false)).toBe(false)
    // so súčasťami sa súčasti nemenia
    expect(nastavBezHlavnehoRiadku(dl('wc'), true).sucasti).toEqual(dl('wc').sucasti)
  })

  it('prepnutie na kusy po miestnostiach: prvý kus kamkoľvek, bez odpočtov a skupiny, bez hlavného riadku – overenie prejde', () => {
    const d01 = definicia01()
    const parapety = { ...dl('parapety', d01), sucasti: [] }
    const vec = naKusyPoMiestnostiach({ ...parapety, odpocty: [], skupinaMiestnosti: 'x' })
    expect(vec).toMatchObject({ mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ kazda: true }] }, bezHlavnehoRiadku: true, skupinaMiestnosti: null, odpocty: [], cena: { druh: 'ziadna' } })
    // názov riadku dostane miestnosti („– Kúpeľňa“)
    expect(vec.sucasti[0]!.nazovRiadku.at(-1)).toEqual({ miestnosti: true })
    expect(overDefiniciu(nahradDlazdicu(d01, vec)).ok).toBe(true)
  })

  it('riadky variantu: teleso radiátora (cena podľa voľby vo veci bez hlavného riadku) aj spotreba 02', () => {
    expect(riadkyVariantu(dl('radiator'), 'typ').map((s) => s.id)).toEqual(['teleso'])
    expect(riadkyVariantu(dl('radiator'), 'co')).toEqual([])
    const radiator = nastavPolozkuVariantu(dl('radiator'), 'typ', 'korado', idKatalogu03('Montáž vane'))
    expect(sucast(radiator, 'teleso').cena).toMatchObject({ volby: { d21: idKatalogu03('Teleso vykurovacie doskové typ 21 600x1600'), korado: idKatalogu03('Montáž vane') } })
    // s hlavným riadkom cena podľa voľby nie je „voľba s cenou súčasti“
    expect(riadkyVariantu({ ...dl('radiator'), bezHlavnehoRiadku: false }, 'typ')).toEqual([])
    const obklad = miestoDlazdice(definicia02(), 'matObklad')!.dlazdica
    expect(riadkyVariantu(obklad, 'lepidlo').map((s) => s.id)).toEqual(['lepidlo'])
  })

  it('značky dlaždíc, dlaždice so značkou (bez seba) a súčasti s tým istým čipom', () => {
    expect(znackyDlazdic(def)).toEqual(['pripojenie'])
    expect(znackyDlazdic(definicia01())).toEqual([])
    expect(dlazdiceSoZnackou(def, 'pripojenie', 'rozvody').map((x) => x.nazov)).toEqual(['WC závesné', 'Umývadlo', 'Sprchový kút', 'Vaňa', 'Práčka', 'Drez', 'Umývačka riadu'])
    expect(dlazdiceSoZnackou(def, 'pripojenie', 'wc').map((x) => x.id)).not.toContain('wc')
    expect(sucastiSCipom(dl('pracka'), sucast(dl('pracka'), 'rvMont')).map((s) => s.id)).toEqual(['rv'])
    expect(sucastiSCipom(dl('wc'), sucast(dl('wc'), 'rv'))).toEqual([])
  })

  it('nová súčasť veci zo zákazky: vypnutá, čip s jej názvom, cena položka cenníka; definícia prejde overením', () => {
    const s = novaSucastVeci(dl('umyvadlo'), ' Zrkadlo ', 'ks', idKatalogu03('Montáž vane'))
    expect(s).toMatchObject({ nazov: 'Zrkadlo', mj: null, cena: { druh: 'katalog' }, mnozstvo: { druh: 'hlavne' }, zapnuta: false, cip: 'Zrkadlo', nazovRiadku: ['Zrkadlo', { miestnosti: true }] })
    expect(novaSucastVeci(dl('umyvadlo'), 'Silikón', 'bm', null)).toMatchObject({ mj: 'bm', cena: { druh: 'ziadna' } })
    const umyvadlo = dl('umyvadlo')
    expect(overDefiniciu(nahradDlazdicu(def, { ...umyvadlo, sucasti: [...umyvadlo.sucasti, s] })).ok).toBe(true)
  })
})

describe('formular – kam ide prvý kus, počet na kus, počet kusov dlaždíc, „Kde“, odporúčanie', () => {
  it('kritériá miesta: druh, zmena druhu (značka ostane), ďalšie miesto, duplicity', () => {
    expect([{ znacka: 'wc' }, { okno: true }, { kazda: true }].map((k) => druhMiesta(k as never))).toEqual(['znacka', 'okno', 'kazda'])
    expect(miestoDruhu('znacka', { znacka: 'wc' })).toEqual({ znacka: 'wc' })
    // k24 b-B2: nová značka bez predvoľby – Admin ju vyberie sám
    expect(miestoDruhu('znacka', { okno: true })).toEqual({ znacka: '' })
    expect(miestoDruhu('znacka', null)).toEqual({ znacka: '' })
    expect(miestoDruhu('okno', { znacka: 'wc' })).toEqual({ okno: true })
    expect(miestoDruhu('kazda', null)).toEqual({ kazda: true })
    expect(dalsieMiesto([{ znacka: 'wc' }], ['wc', 'kupelna'])).toEqual({ znacka: '' })
    expect(dalsieMiesto([{ znacka: 'wc' }, { znacka: '' }], ['wc', 'kupelna'])).toEqual({ okno: true })
    expect(dalsieMiesto([{ znacka: 'wc' }], ['wc'])).toEqual({ okno: true })
    expect(dalsieMiesto([{ okno: true }], [])).toEqual({ kazda: true })
    expect(dalsieMiesto([{ okno: true }, { kazda: true }], [])).toBeNull()
    expect([...duplicitneMiesta([{ znacka: 'wc' }, { okno: true }, { znacka: 'wc' }, { okno: true }])]).toEqual([2, 3])
    expect(MIESTA_KUSU.map((x) => x.druh)).toEqual(['znacka', 'okno', 'kazda'])
  })

  it('počet na kus: 1 = bez poľa (výstup ako doteraz), inak `krat`', () => {
    expect(nastavKrat({ druh: 'hlavne', krat: '2' }, '1')).toEqual({ druh: 'hlavne' })
    expect(nastavKrat({ druh: 'hlavne' }, '2')).toEqual({ druh: 'hlavne', krat: '2' })
  })

  it('nové pravidlo „Počet kusov dlaždíc so značkou“: najčastejšia značka iných dlaždíc, nie vlastná', () => {
    expect(novePravidloKusov(def, dl('rozvody'))).toEqual({ druh: 'kusyDlazdic', znacka: 'pripojenie', tvary: ['kus', 'kusy', 'kusov'] })
    expect(novePravidloKusov(def, dl('wc')).znacka).toBe('pripojenie')
    expect(novePravidloKusov(def, { id: 'x', znacky: ['pripojenie'] }).znacka).toBe('pripojenie')
    expect(novePravidloKusov(definicia01(), dl('parapety', definicia01())).znacka).toBe('pripojenie')
    // dlaždica so značkou pripojenie dostane inú značku, ak nejaká je
    const sIne = nahradDlazdicu(def, { ...dl('rebrik'), znacky: ['elektro'] })
    expect(novePravidloKusov(sIne, dl('wc')).znacka).toBe('elektro')
  })

  it('„Kde“ výskytu: ako pri dlaždici (počet kusov), podľa návrhu, vybrané miestnosti s počtom v každej', () => {
    expect(kdeStartu(vs('wc'))).toBe('predvolene')
    expect(kdeStartu(vs('radiator', { mnozstvo: { druh: 'navrh' } }))).toBe('navrh')
    expect(kdeStartu(vs('wc', { miestnosti: { druh: 'vsetky' } }))).toBe('vybrane')
    expect(kusyStartu(vs('wc'))).toBe('1')
    const dva = nastavKusyStartu(vs('wc'), '2')
    expect(dva.mnozstvo).toEqual({ druh: 'pevne', hodnota: '2' })
    expect(nastavKusyStartu(dva, '1').mnozstvo).toBeNull()
    expect(nastavKusyStartu(vs('radiator', { mnozstvo: { druh: 'navrh' } }), '3').mnozstvo).toEqual({ druh: 'navrh' })
    expect(zmenKdeStartu(dva, 'vybrane', ['kupelna'])).toEqual(vs('wc', { miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, mnozstvo: { druh: 'pevne', hodnota: '2' } }))
    expect(zmenKdeStartu(vs('wc'), 'vybrane', [])).toMatchObject({ miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, mnozstvo: null })
    expect(zmenKdeStartu(dva, 'navrh', [])).toEqual(vs('wc', { mnozstvo: { druh: 'navrh' } }))
    expect(zmenKdeStartu(vs('wc', { miestnosti: { druh: 'vsetky' }, mnozstvo: { druh: 'pevne', hodnota: '3' } }), 'predvolene', [])).toEqual(vs('wc', { mnozstvo: { druh: 'pevne', hodnota: '3' } }))
  })

  it('odporúčanie: iný konfigurátor (prvá jeho dlaždica), výskyt za odporúčanou dlaždicou, text tlačidla', () => {
    const o: Odporucanie = { podmienka: { krok: 'kurenie' }, text: 'Rada', dlazdica: 'radiator' }
    const z = nastavZKonfiguratora(o, ZDROJ_01)
    expect(z.zKonfiguratora).toEqual({ modul: 'stavba-praca', podmienka: { dlazdica: definicia01().kroky[0]!.dlazdice[0]!.id } })
    expect('zKonfiguratora' in nastavZKonfiguratora(z, null)).toBe(false)
    expect(nastavZKonfiguratora(o, { kod: 'x', definicia: { ...definicia01(), kroky: [{ ...definicia01().kroky[0]!, dlazdice: [], detaily: null }] } }).zKonfiguratora?.podmienka).toEqual({ krok: definicia01().kroky[0]!.id })
    const s = nastavVyskytOdporucania(o, true)
    expect(s.vyskyt).toEqual(vs('radiator'))
    expect(nastavVyskytOdporucania({ ...s, vyskyt: vs('radiator', { parametre: { co: 'zlozit' } }) }, true).vyskyt?.parametre).toEqual({ co: 'zlozit' })
    expect('vyskyt' in nastavVyskytOdporucania(s, false)).toBe(false)
    expect(zmenDlazdicuOdporucania({ ...s, vyskyt: vs('radiator', { parametre: { co: 'zlozit' } }) }, 'rebrik')).toMatchObject({ dlazdica: 'rebrik', vyskyt: vs('rebrik') })
    expect('vyskyt' in zmenDlazdicuOdporucania(o, 'rebrik')).toBe(false)
    expect(nastavTlacidlo(o, 'Zložiť a vrátiť').tlacidlo).toBe('Zložiť a vrátiť')
    expect('tlacidlo' in nastavTlacidlo({ ...o, tlacidlo: 'x' }, '  ')).toBe(false)
  })
})

describe('texty – zdroj, kam ide prvý kus, pravidlá a riadky veci', () => {
  it('nový zdroj, pravidlo a návrh v zoznamoch', () => {
    expect(ZDROJE_MNOZSTVA.find((z) => z.druh === 'kusyVMiestnostiach')).toMatchObject({ nazov: 'Kusy po miestnostiach', popis: 'Veci v miestnostiach – WC, radiátor. Rozpočtár ťuká miestnosti, kus po kuse.' })
    expect(PRAVIDLA_SUCASTI.find((p) => p.druh === 'kusyDlazdic')?.nazov).toBe('Počet kusov dlaždíc so značkou')
    expect(NAVRHY_MNOZSTVA.find((n) => n.velicina === 'miestnostiSOknom')?.nazov).toBe('Miestnosti s oknom')
  })

  it('kam ide prvý kus: značka jedinej miestnosti šablóny jej názvom, inak značkou; „inak Inde“', () => {
    expect(textMiestaKusu({ znacka: 'wc' }, sablona)).toBe('WC')
    expect(textMiestaKusu({ znacka: 'kupelna' }, sablona)).toBe('kúpeľňa')
    expect(textMiestaKusu({ znacka: 'mokra' }, sablona)).toBe('miestnosť so značkou mokra')
    expect(textMiestaKusu({ znacka: 'wc' })).toBe('miestnosť so značkou wc')
    expect(textMiestaKusu({ okno: true })).toBe('miestnosť s oknom')
    expect(textMiestaKusu({ kazda: true })).toBe('ktorákoľvek miestnosť')
    expect(textKamIdePrvyKus([{ znacka: 'wc' }, { znacka: 'kupelna' }], 'Inde', sablona)).toBe('najprv WC, potom kúpeľňa, inak Inde')
    expect(textKamIdePrvyKus([], 'Mimo')).toBe('vždy Mimo')
    expect(textZdroja(dl('radiator').mnozstvo, def)).toBe('kusy po miestnostiach – najprv miestnosť s oknom, potom ktorákoľvek miestnosť, inak Inde')
    expect(textZdroja(dl('wc').mnozstvo)).toBe('kusy po miestnostiach – najprv miestnosť so značkou wc, potom miestnosť so značkou kupelna, inak Inde')
    expect(textInde({})).toBe('Inde')
    expect(textInde({ inde: '  Mimo ' })).toBe('Mimo')
  })

  it('pravidlá: „2 na kus“, počet kusov dlaždíc so značkou; 01 bez zmeny', () => {
    expect(textPravidla(sucast(dl('wc'), 'misa').mnozstvo, dl('wc'))).toBe('1 na kus')
    expect(textPravidla(sucast(dl('umyvadlo'), 'rv').mnozstvo, dl('umyvadlo'))).toBe('2 na kus')
    expect(textPravidla(sucast(dl('rozvody'), 'pripojenia').mnozstvo, dl('rozvody'))).toBe('počet kusov dlaždíc so značkou pripojenie')
    const d01 = definicia01()
    const hlavne: PravidloSucasti = { druh: 'hlavne' }
    expect(textPravidla(hlavne, dl('dlazba', d01))).toBe('rovnaké ako hlavné množstvo')
    expect(textPravidla({ druh: 'hlavne', krat: '1.5' }, dl('dlazba', d01))).toBe('1,5 × hlavné množstvo')
    expect(textPravidla({ druh: 'hlavne', krat: '2' }, dl('parapety', d01))).toBe('2 na kus')
    expect(textPravidla({ druh: 'hlavne', krat: '1' }, dl('dlazba', d01))).toBe('rovnaké ako hlavné množstvo')
  })

  it('riadok veci do zoznamu: pravidlo · iba keď … · cena · ešte sa hodí', () => {
    expect(textSucastiVeci(sucast(dl('umyvadlo'), 'rv'), dl('umyvadlo'))).toBe('2 na kus · iba keď Batéria je Stojanková · položka cenníka')
    expect(textSucastiVeci(sucast(dl('umyvadlo'), 'batMont'), dl('umyvadlo'))).toBe('1 na kus · iba keď Batéria nie je Bez batérie · položka cenníka')
    expect(textSucastiVeci(sucast(dl('pracka'), 'rv'), dl('pracka'))).toBe('1 na kus · položka cenníka · ešte sa hodí: Rohový ventil s montážou')
    expect(textSucastiVeci(sucast(dl('radiator'), 'pripojka'), dl('radiator'))).toBe('1 na kus · položka cenníka · ešte sa hodí: Prerobenie prípojky')
    expect(textSucastiVeci(sucast(dl('radiator'), 'teleso'), dl('radiator'))).toMatch(/^1 na kus · iba keď .+ · podľa parametra Radiátor$/)
  })
})

describe('nahlad – karta veci, názov riadku, výskyt štartu a rýchly štart nad šablónou', () => {
  const k = { ceny: snimka03(), prirazka: PRIRAZKA_03, texty: def.texty }
  const m = { miestnosti: miestnostiVzoru(), vypocet: VYCHODZI_VYPOCET_MIESTNOSTI }

  it('karta: vec „od 141,57 € za kus · 5 riadkov“, „Áno / nie · 2 riadky“, príklad pri cene príklad; s hlavným riadkom cena', () => {
    const c = (id: string) => {
      const x = cenaDlazdice(dl(id), k)
      return { ...x, text: nb(x.text) }
    }
    // vec: to isté „od … za kus“ ako vypnutá vec v zákazke (zlatá sada: WC 141,57 · radiátor od 93,50 · vaňa 133,50)
    expect(c('wc')).toEqual({ text: 'od 141,57 € za kus · 5 riadkov', priklad: false, bezCeny: false })
    expect(c('radiator').text).toBe('od 93,50 € za kus · 9 riadkov')
    expect(c('rozvody')).toEqual({ text: 'Áno / nie · 2 riadky', priklad: true, bezCeny: false })
    expect(c('vana')).toMatchObject({ text: 'od 133,50 € za kus · 2 riadky', priklad: true })
    // súčasť bez ceny → „bez ceny“
    const bezCeny = { ...dl('wc'), sucasti: dl('wc').sucasti.map((x) => ({ ...x, cena: { druh: 'ziadna' as const } })) }
    expect(cenaDlazdice(bezCeny, k)).toMatchObject({ text: expect.stringMatching(/^bez ceny · 5\sriadkov$/) as unknown as string, bezCeny: true })
    expect(nb(cenaDlazdice(dl('merace'), k).text)).toBe('55,00 € / ks')
  })

  it('názov riadku súčasti veci v náhľade: „… – Kúpeľňa“; položka pre vlastný radiátor menom riadku s voľbou', () => {
    expect(nahladNazvu(sucast(dl('wc'), 'misa').nazovRiadku, dl('wc'), def.texty)).toBe('Montáž záchodovej misy keramickej zavesenej s rovným odpadom – Kúpeľňa')
    expect(nazovPolozkySucasti(dl('radiator'), sucast(dl('radiator'), 'teleso'), def.texty, 'typ', { id: 'x-korado', nazov: 'Korado 22 600 × 1000' })).toBe('Radiátor Korado 22 600 × 1000')
    expect(nazovPolozkySucasti(dl('radiator'), { nazov: 'Teleso', nazovRiadku: [{ text: 'Iba', ak: { parameter: 'typ', je: ['d21'] } }] }, def.texty, 'typ', { id: 'x', nazov: 'Iný' })).toBe('Teleso – Iný')
  })

  it('výskyt štartu veci na šablóne: predvolené miesto, návrh, vybrané miestnosti, nič; iná dlaždica bez náhľadu', () => {
    expect(nahladVyskytuStartu(def, vs('wc'), m)).toEqual({ kusy: '1', kde: 'WC' })
    expect(nahladVyskytuStartu(def, vs('wc'), { ...m, miestnosti: miestnostiBezWc() })).toEqual({ kusy: '1', kde: 'Kúpeľňa' })
    expect(nahladVyskytuStartu(def, vs('radiator', { mnozstvo: { druh: 'navrh' } }), m)).toEqual({ kusy: '4', kde: 'Obývačka, Kuchyňa a 2 ďalšie' })
    expect(nahladVyskytuStartu(def, vs('umyvadlo', { miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, mnozstvo: { druh: 'pevne', hodnota: '2' } }), m)).toEqual({ kusy: '4', kde: 'Kúpeľňa 2×, WC 2×' })
    expect(nahladVyskytuStartu(def, vs('radiator', { mnozstvo: { druh: 'navrh' } }), { ...m, miestnosti: miestnostiVzoru().filter((x) => x.okna === 0) })).toEqual({ kusy: null, kde: null })
    expect(nahladVyskytuStartu(def, vs('wc'), { ...m, miestnosti: [] })).toEqual({ kusy: '1', kde: 'Inde' })
    expect(nahladVyskytuStartu(def, vs('wc', { miestnosti: { druh: 'soZnackou', znacky: ['nie'] } }), m)).toEqual({ kusy: null, kde: null })
    expect(nahladVyskytuStartu(def, vs('merace'), m)).toBeNull()
    expect(nahladVyskytuStartu(def, vs('nieje'), m)).toBeNull()
  })

  it('rýchle štarty 03 na 7 miestnostiach vzoru: Kompletná 28 položiek · 3 008,17 €; bez miestností 1 596,65 €', () => {
    const [kompletna, kupelna, radiatory] = def.rychleStarty
    const n = (r: typeof kompletna, miestnosti = miestnostiVzoru()) => nahladStartu(def, r!, { ceny: snimka03(), prirazka: PRIRAZKA_03, miestnosti, vypocet: VYCHODZI_VYPOCET_MIESTNOSTI })
    expect(n(kompletna)).toMatchObject({ pocetRiadkov: 28, bezCeny: 0, predaj: { zaokruhlene: '3008.17' } })
    expect(n(kupelna).predaj.zaokruhlene).toBe('454.41')
    expect(n(radiatory).predaj.zaokruhlene).toBe('1411.52')
    expect(n(kompletna, []).predaj.zaokruhlene).toBe('1596.65')
  })
})

describe('chyby – pravidlá vecí ľudskou vetou (§2.4)', () => {
  const zdroje = [ZDROJ_01]
  const chyby = (d: DefiniciaKonfiguratora, z = zdroje) => chybyDefinicie(d, def, z).map(textChyby)
  const sDlazdicou = (x: Dlazdica) => nahradDlazdicu(def, x)

  it('definícia 03 je platná aj so zdrojmi (odporúčanie zo Stavby – práca)', () => {
    expect(chyby(def)).toEqual([])
  })

  it('kam ide prvý kus dvakrát, odpočty a skupina pri kusoch po miestnostiach', () => {
    const wc = dl('wc')
    expect(chyby(sDlazdicou({ ...wc, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'wc' }, { znacka: 'wc' }] } }))).toEqual(['Kúpeľňa a WC › WC závesné › množstvo: V „Kam ide prvý kus“ je „miestnosť so značkou wc“ dvakrát – jedno odoberte.'])
    expect(chyby(sDlazdicou({ ...wc, skupinaMiestnosti: 'podlaha' }))).toEqual(['Kúpeľňa a WC › WC závesné › skupina miestností: Kusy po miestnostiach nemajú skupinu miestností – vymažte ju v Základe.'])
  })

  it('bez hlavného riadku: cena hlavného riadku, bez súčastí', () => {
    const wc = dl('wc')
    expect(chyby(sDlazdicou({ ...wc, cena: { druh: 'katalog', katalog: idKatalogu03('Ventil rohový') } }))).toEqual(['Kúpeľňa a WC › WC závesné › cena: Dlaždica bez hlavného riadku nemá cenu hlavného riadku – ceny majú súčasti.'])
    expect(chyby(sDlazdicou({ ...wc, sucasti: [] }))).toEqual(['Kúpeľňa a WC › WC závesné › súčasti: Dlaždica bez hlavného riadku potrebuje aspoň jeden riadok v „Z čoho sa skladá“ – pridajte ho, alebo hlavný riadok zapnite.'])
  })

  it('súčasť: iba pri voľbe neznámeho parametra, počet kusov dlaždíc bez značky, vlastná značka, cena podľa voľby s položkou pri voľbe', () => {
    const umyvadlo = dl('umyvadlo')
    const zla = { ...umyvadlo, sucasti: umyvadlo.sucasti.map((s) => (s.id === 'modul' ? { ...s, podmienka: { parameter: 'nie', je: ['x'] } } : s)) }
    expect(chyby(sDlazdicou(zla))).toEqual(['Kúpeľňa a WC › Umývadlo › súčasť Podomietkový modul: Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Umývadlo“.'])
    const rozvody = dl('rozvody')
    const bezZnacky = { ...rozvody, sucasti: rozvody.sucasti.map((s) => (s.id === 'pripojenia' ? { ...s, mnozstvo: { druh: 'kusyDlazdic' as const, znacka: 'elektro', tvary: ['a', 'b', 'c'] as [string, string, string] } } : s)) }
    expect(chyby(sDlazdicou(bezZnacky))).toEqual(['Rozvody › Nové rozvody vody a kanalizácie › súčasť Pripojenia: Značku „elektro“ nemá žiadna dlaždica – nie je čo rátať.'])
    expect(chyby(sDlazdicou({ ...rozvody, znacky: ['pripojenie'] }))[0]).toBe(
      'Rozvody › Nové rozvody vody a kanalizácie › súčasť Pripojenia: Dlaždica „Nové rozvody vody a kanalizácie“ nesmie rátať kusy dlaždíc so svojou vlastnou značkou „pripojenie“.',
    )
    const radiator = dl('radiator')
    const sPolozkou = { ...radiator, parametre: radiator.parametre.map((p) => (p.typ === 'cena' ? { ...p, volby: p.volby.map((v) => ({ ...v, katalog: idKatalogu03('Ventil rohový') })) } : p)) }
    expect(chyby(sDlazdicou(sPolozkou))).toEqual(['Kúrenie › Radiátor › súčasť Radiátor: Voľby parametra „Radiátor“ nemajú mať položku cenníka – cenu nesie súčasť „Radiátor“.'])
  })

  it('odporúčanie z iného konfigurátora: neznámy konfigurátor, neznáma dlaždica, „Čo pridá“ inej dlaždice', () => {
    const krok = def.kroky.find((x) => x.id === 'kurenie')!
    const o = krok.odporucania[0]!
    const sOdp = (x: Odporucanie) => ({ ...def, kroky: def.kroky.map((k) => (k.id === 'kurenie' ? { ...k, odporucania: [x] } : k)) })
    expect(chyby(sOdp(o), [])).toEqual(['Kúrenie › odporúčanie 1 › iba keď v inom konfigurátore: Konfigurátor „Stavba – práca“ nemá dlaždice – odporúčanie by sa neukázalo.'])
    expect(chyby(sOdp({ ...o, zKonfiguratora: { modul: 'stavba-praca', podmienka: { dlazdica: 'nieje' } } }))).toEqual([
      'Kúrenie › odporúčanie 1 › iba keď v inom konfigurátore: Podmienka odkazuje na neznámu dlaždicu „nieje“ v konfigurátore „Stavba – práca“.',
    ])
    expect(chyby(sOdp({ ...o, vyskyt: { ...o.vyskyt!, dlazdica: 'rebrik' } }))).toContain('Kúrenie › odporúčanie 1 › čo pridá: „Čo pridá“ musí pridávať tú istú dlaždicu, ktorú odporúčanie ponúka.')
    // bez zdrojov sa iný konfigurátor neoveruje (editor ich vždy podá – zdrojeOverenia)
    expect(chybyDefinicie(sOdp(o), def).map(textChyby)).toEqual([])
  })

  it('zdroje overenia: všetky ostatné konfigurátory, doplnené o zdroje materiálu', () => {
    const z03 = { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: def }
    expect(zdrojeOverenia({ zdroje: [ZDROJ_01], ine: [ZDROJ_01, z03] }).map((x) => x.kod)).toEqual(['stavba-praca', 'zdravotechnika'])
    expect(zdrojeOverenia({ zdroje: [ZDROJ_01] }).map((x) => x.kod)).toEqual(['stavba-praca'])
    expect(zdrojeOverenia({ zdroje: [ZDROJ_01], ine: [z03] }).map((x) => x.kod)).toEqual(['zdravotechnika', 'stavba-praca'])
  })
})

describe('podmienky – „všetky z“ pri odporúčaní z iného konfigurátora', () => {
  it('stierkovanie a maľba: bez voľby zložitá (ako doteraz), s voľbou „všetky z“; späť ten istý tvar', () => {
    const p = { vsetky: [{ dlazdica: 'stierkovanie' }, { dlazdica: 'malba' }] }
    expect(jednoduchyStav(p)).toBeNull()
    const s = jednoduchyStav(p, { vsetky: true })
    expect(s).toEqual({ je: [{ druh: 'dlazdica', id: 'stierkovanie' }, { druh: 'dlazdica', id: 'malba' }], nieJe: [], vsetky: true })
    expect(zJednoduchehoStavu(s!)).toEqual(p)
    expect(zJednoduchehoStavu({ ...s!, vsetky: false })).toEqual({ niektora: [{ dlazdica: 'stierkovanie' }, { dlazdica: 'malba' }] })
    expect(zJednoduchehoStavu({ je: [{ druh: 'krok', id: 'k' }], nieJe: [{ druh: 'dlazdica', id: 'a' }], vsetky: true })).toEqual({ vsetky: [{ krok: 'k' }, { nie: { dlazdica: 'a' } }] })
    expect(zJednoduchehoStavu({ je: [{ druh: 'krok', id: 'k' }, { druh: 'krok', id: 'l' }], nieJe: [{ druh: 'dlazdica', id: 'a' }], vsetky: true })).toEqual({ vsetky: [{ krok: 'k' }, { krok: 'l' }, { nie: { dlazdica: 'a' } }] })
    // „ktorákoľvek z“ spolu s ďalším kladným členom ani s voľbou nie
    expect(jednoduchyStav({ vsetky: [{ niektora: [{ dlazdica: 'a' }, { dlazdica: 'b' }] }, { dlazdica: 'c' }] }, { vsetky: true })).toBeNull()
  })
})

describe('nová dlaždica a prepnutie zdroja (01 bez zmeny tvaru)', () => {
  it('nová dlaždica nemá polia vecí', () => {
    const n = novaDlazdica(def, 'Nová vec')
    expect(n).not.toHaveProperty('bezHlavnehoRiadku')
    expect(n).not.toHaveProperty('znacky')
    expect(jeVec(n)).toBe(false)
  })
})
