/**
 * Kolo k24 – balík B3 (editor konfigurátora, rozhodnutie R7 a R8): nič predoznačené, texty idú za výberom, kým ich
 * Admin neprepíše. b-A1 návrh z iného konfigurátora, b-A2 názov riadku, b-B1 položka iného konfigurátora vo výbere,
 * b-B2 miesto prvého kusu, b-B3 zákazky na starej podobe, b-C1 názvy, b-C2 nula v číslach, b-C4 predpoklady štartov,
 * b-C5 nová veličina.
 */
import { describe, expect, it } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, Prepojenie, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaK17, snimkaK17 } from '@/lib/testy/jadro-k17'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia05 } from '@/lib/testy/podlaha'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import {
  CHYBA_KONFIGURATORA_NAVRHU,
  CHYBA_NAZVU_DLAZDICE,
  CHYBA_NAZVU_KROKU,
  CHYBA_NAZVU_RIADKU,
  CHYBA_OTAZKY_KROKU,
  CHYBA_SEKCIE_KROKU,
  CHYBA_VELICINY,
  CHYBA_VETY_NAVRHU,
  CHYBA_ZNACKY_MIESTA,
  chybaVeciNavrhu,
  chybyDefinicie,
  textChyby,
} from './chyby'
import { bezZnackyMiesta, dalsieMiesto, miestoDruhu, novePrepojenie } from './formular'
import { jeZInehoKonfiguratora, menoKonfiguratora, popisVysledku, zoradVysledky } from './hladanie'
import { prazdnePrepojenie, prepojenieNaVec, vetaIdeZaVyberom, vetaPrepojenia, zmenKonfiguratorPrepojenia } from './k17'
import { cenaDlazdice, predpokladyStartu, type PredpokladPrepojenia } from './nahlad'
import { maObsahZDlazdic, nazovZakazkyNaPodobe, vetaStarejPodoby } from './podoba'
import { nahladRiadkuSucasti } from './sablona'
import { nazovVeliciny, textMiestaKusu, textZnackyMiesta, vetaNazvuSucasti, vetaNuly } from './texty'
import {
  miestoDlazdice,
  nahradDlazdicu,
  nazovRiadkuIdeZaSucastou,
  novaDlazdica,
  novaSucast,
  novyKrok,
  premenujDlazdicu,
  premenujKrok,
  premenujSucast,
  pridajDlazdicu,
  pridajKrok,
} from './upravy'
import { BEZ_VELICINY, jeBezVeliciny, novyClen, rovnakeVeliciny, vetaRovnakejVeliciny } from './veliciny'
import type { ZdrojDefinicieSpravy } from './zdroje'

const def01 = definicia01()
const defK17 = definiciaK17()
const dl = (id: string, d: DefiniciaKonfiguratora = defK17): Dlazdica => miestoDlazdice(d, id)!.dlazdica
const ZDROJ_01: ZdrojDefinicieSpravy = { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: def01 }
const ZDROJ_03: ZdrojDefinicieSpravy = { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }
const texty = (h: readonly ReturnType<typeof chybyDefinicie>[number][]) => h.map(textChyby)
/** Pevné medzery formátu sk-SK na obyčajné. */
const nb = (t: string | null) => (t ?? '').replace(/[\u00a0\u202f]/g, ' ')

describe('b-C1 – nový krok, dlaždica a riadok bez predvoleného názvu', () => {
  it('nový krok bez názvu: otázka prázdna, zloží sa z názvu, až keď ho Admin napíše; vlastná otázka ostáva', () => {
    const k = novyKrok(def01, '', '')
    expect(k).toMatchObject({ nazov: '', otazka: '', sekcia: '' })
    const b = premenujKrok(k, 'Bidet')
    expect(b.otazka).toBe('Bidet?')
    expect(premenujKrok(b, 'Bidety').otazka).toBe('Bidety?')
    // vymazaný názov = prázdna otázka (nie „?“) a znova ide za názvom
    expect(premenujKrok(b, '').otazka).toBe('')
    expect(premenujKrok(premenujKrok(b, ''), 'Sauna').otazka).toBe('Sauna?')
    const vlastna = { ...b, otazka: 'Aký bidet?' }
    expect(premenujKrok(vlastna, 'Bidety').otazka).toBe('Aký bidet?')
    // pôvodné správanie kroku s názvom (k22 R7)
    expect(novyKrok(def01, 'Elektrina', 'Ostatné práce').otazka).toBe('Elektrina?')
  })

  it('krok bez názvu: v pätke jedna ľudská veta (aj bez sekcie), nie „Text nesmie byť prázdny“', () => {
    const k = novyKrok(def01, '', '')
    const ch = texty(chybyDefinicie(pridajKrok(def01, k), def01))
    expect(ch).toEqual([`nový krok: ${CHYBA_NAZVU_KROKU}`, `nový krok: ${CHYBA_SEKCIE_KROKU}`])
    const sNazvom = premenujKrok({ ...k, sekcia: 'Ostatné práce' }, 'Bidet')
    expect(chybyDefinicie(pridajKrok(def01, sNazvom), def01)).toEqual([])
    // otázku Admin vymazal pri názve – veta o otázke
    expect(texty(chybyDefinicie(pridajKrok(def01, { ...sNazvom, otazka: ' ' }), def01))).toEqual([`Bidet: ${CHYBA_OTAZKY_KROKU}`])
  })

  it('nová dlaždica bez názvu: chyba názvu, po napísaní ide názov riadku za názvom', () => {
    const krok = def01.kroky[0]!
    const nova = novaDlazdica(def01, '')
    expect(nova).toMatchObject({ nazov: '', nazovRiadku: [''] })
    const ch = chybyDefinicie(pridajDlazdicu(def01, krok.id, 'dlazdice', nova), def01)
    expect(texty(ch)).toEqual([`${krok.nazov} › nová dlaždica: ${CHYBA_NAZVU_DLAZDICE}`])
    expect(ch[0]).toMatchObject({ dlazdica: nova.id, cast: 'zaklad' })
    const bidet = premenujDlazdicu(nova, 'Bidet')
    expect(bidet.nazovRiadku).toEqual(['Bidet'])
    expect(chybyDefinicie(pridajDlazdicu(def01, krok.id, 'dlazdice', bidet), def01)).toEqual([])
  })
})

describe('b-A2 – názov riadku súčasti ide za jej názvom', () => {
  const wc = dl('wc', definicia03())
  it('nový riadok: názov aj prvý text šablóny; premenovanie zmení oboje, kým Admin šablónu neprepíše', () => {
    const s = novaSucast(wc, 'Montáž bidetu')
    expect(s.nazovRiadku).toEqual(['Montáž bidetu', { miestnosti: true }])
    expect(nazovRiadkuIdeZaSucastou(s)).toBe(true)
    const b = premenujSucast(s, 'Batéria')
    expect(b).toMatchObject({ nazov: 'Batéria', nazovRiadku: ['Batéria', { miestnosti: true }] })
    // vymazaný a znova napísaný názov ide ďalej
    expect(premenujSucast(premenujSucast(b, ''), 'Ventil').nazovRiadku).toEqual(['Ventil', { miestnosti: true }])
    const vlastna: Sucast = { ...b, nazovRiadku: ['Batéria bidetová stojanková', { miestnosti: true }] }
    expect(nazovRiadkuIdeZaSucastou(vlastna)).toBe(false)
    expect(premenujSucast(vlastna, 'Batéria k bidetu').nazovRiadku).toEqual(vlastna.nazovRiadku)
  })

  it('nápoveda povie, čo bude v ponuke; riadok bez názvu sa neuloží', () => {
    const s = novaSucast(wc, 'Montáž bidetu')
    const vPonuke = nahladRiadkuSucasti(s, wc, definicia03().texty)
    expect(vPonuke.startsWith('Montáž bidetu')).toBe(true)
    expect(vetaNazvuSucasti(s, vPonuke)).toBe(`V ponuke bude riadok „${vPonuke}“ – ide za týmto názvom, kým ho nezmeníte v „Názov riadku v rozpočte“ nižšie.`)
    const vlastna: Sucast = { ...s, nazovRiadku: ['Montáž bidetu závesného'] }
    expect(vetaNazvuSucasti(vlastna, nahladRiadkuSucasti(vlastna, wc, definicia03().texty))).toBe('V ponuke bude riadok „Montáž bidetu závesného“ – podľa „Názov riadku v rozpočte“ nižšie, tento názov je iba pri prepínači.')
    // šablóna iba s príponou dostane pred seba názov súčasti; prázdna = názov súčasti
    expect(nahladRiadkuSucasti({ nazov: 'Ventil', nazovRiadku: [' – ', { miestnosti: true }] }, wc, definicia03().texty).startsWith('Ventil –')).toBe(true)
    expect(nahladRiadkuSucasti({ nazov: 'Ventil', nazovRiadku: [''] }, wc, definicia03().texty)).toBe('Ventil')
    expect(vetaNazvuSucasti({ nazov: '', nazovRiadku: [''] }, '')).toBe('Riadok v ponuke zatiaľ nemá názov – ide za týmto názvom, kým ho nezmeníte v „Názov riadku v rozpočte“ nižšie.')
    const d03 = definicia03()
    const bez = { ...wc, sucasti: [...wc.sucasti, { ...s, nazov: ' ', nazovRiadku: [' ', { miestnosti: true as const }] }] }
    const ch = chybyDefinicie(nahradDlazdicu(d03, bez), d03)
    expect(texty(ch)).toEqual([`${miestoDlazdice(d03, 'wc')!.krok.nazov} › ${wc.nazov} › riadok bez názvu: ${CHYBA_NAZVU_RIADKU}`])
    expect(ch[0]).toMatchObject({ cast: 'sucasti' })
  })
})

describe('b-A1 – návrh z iného konfigurátora bez predvoľby, veta za výberom', () => {
  const u: Dlazdica = { ...dl('umyvadlo') }
  delete u.prepojenie
  const ine = [ZDROJ_03, ZDROJ_01]
  const s = (pr: Prepojenie) => nahradDlazdicu(defK17, { ...u, prepojenie: pr })
  const krok = miestoDlazdice(defK17, 'umyvadlo')!.krok.nazov

  it('nový návrh: konfigurátor ani vec nie sú vybrané, veta prázdna – pätka ľudsky, nie technicky', () => {
    const p = prazdnePrepojenie(u)
    expect(p).toEqual({ modul: '', dlazdica: '', volby: {}, inak: null, veta: '', tlacidlo: 'Pridať do tých istých miestností' })
    expect(prazdnePrepojenie(dl('podlaha', definicia05())).tlacidlo).toBe('{volby} do tých istých miestností')
    const ch = chybyDefinicie(s(p), defK17, ine)
    expect(texty(ch)).toEqual([`${krok} › Umývadlo › návrh z iného konfigurátora: ${CHYBA_KONFIGURATORA_NAVRHU}`])
    expect(ch[0]).toMatchObject({ cast: 'navrhy' })
    const k = zmenKonfiguratorPrepojenia(p, 'zdravotechnika', ine)
    expect(k).toMatchObject({ modul: 'zdravotechnika', dlazdica: '', veta: '' })
    expect(texty(chybyDefinicie(s(k), defK17, ine))).toEqual([`${krok} › Umývadlo › návrh z iného konfigurátora: ${chybaVeciNavrhu(true)}`])
    expect(chybaVeciNavrhu(false)).toContain('prácu')
  })

  it('vec vybraná: návrh ako doteraz a veta zo zvoleného konfigurátora a veci; iný konfigurátor vetu vyprázdni', () => {
    const k = zmenKonfiguratorPrepojenia(prazdnePrepojenie(u), 'zdravotechnika', ine)
    const v = prepojenieNaVec(u, k, ZDROJ_03, 'umyvadlo', ine)!
    expect(v).toMatchObject({ modul: 'zdravotechnika', dlazdica: 'umyvadlo', parameter: 'typ', veta: vetaPrepojenia('Zdravotechnika', 'Umývadlo', false) })
    expect(v.veta).toBe('V konfigurátore Zdravotechnika je umývadlo')
    // (bez zdrojov – vzorová definícia má aj prepojenie na 04, ktorý tu nie je)
    expect(chybyDefinicie(s(v), defK17)).toEqual([])
    expect(vetaIdeZaVyberom(v, ine)).toBe(true)
    // veta za výberom: iný konfigurátor ju vyprázdni (nová sa zloží pri veci)
    expect(zmenKonfiguratorPrepojenia(v, 'stavba-praca', ine)).toMatchObject({ modul: 'stavba-praca', dlazdica: '', veta: '', volby: {} })
    // vec, z ktorej sa navrhovať nedá = null
    expect(prepojenieNaVec(u, k, ZDROJ_03, 'nie-je', ine)).toBeNull()
  })

  it('vetu, ktorú Admin prepísal, výber nezmení; prázdnu vetu pri vybranej veci povie pätka', () => {
    const k = zmenKonfiguratorPrepojenia(prazdnePrepojenie(u), 'zdravotechnika', ine)
    const vlastna = { ...prepojenieNaVec(u, k, ZDROJ_03, 'umyvadlo', ine)!, veta: 'Umývadlo je v Zdravotechnike', tlacidlo: '{volby} sem', frazy: ['umyvadla'] }
    expect(vetaIdeZaVyberom(vlastna, ine)).toBe(false)
    const iny = zmenKonfiguratorPrepojenia(vlastna, 'stavba-praca', ine)
    expect(iny).toMatchObject({ veta: 'Umývadlo je v Zdravotechnike', tlacidlo: '{volby} sem', frazy: ['umyvadla'] })
    const znova = prepojenieNaVec(u, zmenKonfiguratorPrepojenia(vlastna, 'zdravotechnika', ine), ZDROJ_03, 'umyvadlo', ine)!
    expect(znova).toMatchObject({ veta: 'Umývadlo je v Zdravotechnike', tlacidlo: '{volby} sem', frazy: ['umyvadla'] })
    expect(texty(chybyDefinicie(s({ ...znova, veta: ' ' }), defK17, ine))).toEqual([`${krok} › Umývadlo › návrh z iného konfigurátora: ${CHYBA_VETY_NAVRHU}`])
    expect(vetaIdeZaVyberom({ veta: 'x', modul: 'neznamy', dlazdica: 'y' }, ine)).toBe(false)
  })

  it('dlaždica z miestností (05): práca tam vybraná ako pri novom prepojení, veta „sa robí …“', () => {
    const d05 = definicia05()
    const podlaha: Dlazdica = { ...dl('podlaha', d05) }
    delete podlaha.prepojenie
    const k = zmenKonfiguratorPrepojenia(prazdnePrepojenie(podlaha), 'stavba-praca', [ZDROJ_01])
    const v = prepojenieNaVec(podlaha, k, ZDROJ_01, 'plavajuca', [ZDROJ_01])!
    expect(v).toEqual({ ...novePrepojenie(podlaha, ZDROJ_01)!, tlacidlo: '{volby} do tých istých miestností' })
    expect(v.veta).toBe('V konfigurátore Stavba – práca sa robí plávajúca podlaha')
    expect(vetaIdeZaVyberom(v, [ZDROJ_01])).toBe(true)
  })
})

describe('b-B1 – položka iného konfigurátora vo výbere', () => {
  const vlastna = { modulKod: 'zdravotechnika', sekcia: 'Montáž', mj: 'ks', predajMj: '18.7' }
  const ina = { ...vlastna, modulKod: 'stavba-praca', sekcia: 'Práce búracie', predajMj: '60' }
  it('meno konfigurátora číslom a cena „tu“ (zo servera); vlastná položka ako doteraz', () => {
    expect(menoKonfiguratora('zdravotechnika')).toBe('03 Zdravotechnika')
    expect(menoKonfiguratora(null)).toBe('mimo konfigurátorov')
    expect(nb(popisVysledku(vlastna, 'zdravotechnika'))).toBe('Montáž · 18,70 € / ks')
    expect(popisVysledku({ ...vlastna, predajMj: null }, 'zdravotechnika')).toBe('Montáž · bez ceny')
    const tam = popisVysledku(vlastna, 'baterie-sanita-obklad-dlazba-radiatory', '20.4')
    expect(tam.replace(/ /g, ' ')).toBe('03 Zdravotechnika · Montáž · tu 20,40 € / ks')
    // cena sa ešte načítava – bez ceny; bez ceny tu
    expect(popisVysledku(vlastna, 'baterie-sanita-obklad-dlazba-radiatory')).toBe('03 Zdravotechnika · Montáž')
    expect(popisVysledku(vlastna, 'baterie-sanita-obklad-dlazba-radiatory', null)).toBe('03 Zdravotechnika · Montáž · tu bez ceny')
    expect(popisVysledku({ ...vlastna, modulKod: null, sekcia: '' }, 'zdravotechnika', '1')).toContain('mimo konfigurátorov · nezaradené · tu')
  })
  it('položky tohto konfigurátora navrchu, inak poradie ostáva', () => {
    const z = zoradVysledky([ina, vlastna, { ...ina, sekcia: 'B' }, { ...vlastna, sekcia: 'C' }], 'zdravotechnika')
    expect(z.map((x) => x.sekcia)).toEqual(['Montáž', 'C', 'Práce búracie', 'B'])
    expect(jeZInehoKonfiguratora({ modulKod: '' }, 'zdravotechnika')).toBe(true)
  })
})

describe('b-B2 – miesto prvého kusu bez predvolenej značky, značky ľudsky', () => {
  const sablona = [
    { nazov: 'Kúpeľňa', znacky: ['kupelna', 'mokra'] },
    { nazov: 'WC', znacky: ['wc', 'mokra'] },
  ]
  const meno = (z: string) => ({ kupelna: 'kúpeľňa', mokra: 'mokrá miestnosť', wc: 'WC', chodba: 'chodba' })[z] ?? z
  it('„Miestnosť so značkou“ bez značky; ďalšie miesto čaká na výber; pätka ľudsky', () => {
    expect(miestoDruhu('znacka', null)).toEqual({ znacka: '' })
    expect(bezZnackyMiesta({ znacka: '' })).toBe(true)
    expect(bezZnackyMiesta({ znacka: 'wc' })).toBe(false)
    expect(bezZnackyMiesta({ okno: true })).toBe(false)
    expect(dalsieMiesto([], ['wc'])).toEqual({ znacka: '' })
    expect(dalsieMiesto([{ znacka: '' }], ['wc'])).toEqual({ okno: true })
    const d03 = definicia03()
    const wc = dl('wc', d03)
    const m = wc.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'kusyVMiestnostiach' }>
    const bez = { ...wc, mnozstvo: { ...m, predvolene: [...m.predvolene, { znacka: '' }, { znacka: '' }] } }
    const ch = chybyDefinicie(nahradDlazdicu(d03, bez), d03)
    expect(texty(ch)).toEqual([`${miestoDlazdice(d03, 'wc')!.krok.nazov} › ${wc.nazov} › kam ide prvý kus: ${CHYBA_ZNACKY_MIESTA}`])
    expect(textMiestaKusu({ znacka: '' })).toBe('miestnosť so značkou, ktorá ešte nie je vybraná')
  })
  it('značka vo výbere ľudsky s miestnosťami šablóny', () => {
    expect(textZnackyMiesta('kupelna', sablona, meno)).toBe('Kúpeľňa')
    expect(textZnackyMiesta('mokra', sablona, meno)).toBe('Mokrá miestnosť – Kúpeľňa, WC')
    expect(textZnackyMiesta('chodba', sablona, meno)).toBe('Chodba – v šablóne ju nemá žiadna miestnosť')
    const vela = ['A', 'B', 'C', 'D'].map((nazov) => ({ nazov, znacky: ['izba'] }))
    expect(textZnackyMiesta('izba', vela)).toBe('Izba – A, B, C …')
    expect(textZnackyMiesta('', [], () => '')).toBe(' – v šablóne ju nemá žiadna miestnosť')
  })
})

describe('b-B3 – zákazky na starej podobe', () => {
  it('obsah z dlaždíc: zapnutá dlaždica alebo vlastná dlaždica; vypnuté a prázdne nie', () => {
    expect(maObsahZDlazdic({ dlazdice: { wc: { zapnuta: true, vyskyty: [] } }, vlastneDlazdice: [] })).toBe(true)
    expect(maObsahZDlazdic({ dlazdice: { wc: { zapnuta: false, vyskyty: [{}] } }, vlastneDlazdice: [{ id: 'x' }] })).toBe(true)
    expect(maObsahZDlazdic({ dlazdice: { wc: { zapnuta: false, vyskyty: [{}] } }, vlastneDlazdice: [] })).toBe(false)
    expect(maObsahZDlazdic({ dlazdice: {}, vlastneDlazdice: [] })).toBe(false)
    expect(maObsahZDlazdic({ dlazdice: { x: null } })).toBe(false)
    expect(maObsahZDlazdic({})).toBe(false)
    expect(maObsahZDlazdic(null)).toBe(false)
    expect(maObsahZDlazdic('x')).toBe(false)
  })
  it('veta menuje zákazky, ktoré si nechajú starú podobu, a povie, že prázdne dostanú novú', () => {
    expect(nazovZakazkyNaPodobe({ nazov: 'P6b R', verzia: 1 })).toBe('P6b R')
    expect(nazovZakazkyNaPodobe({ nazov: 'P6b O', verzia: 2 })).toBe('P6b O v2')
    expect(vetaStarejPodoby([{ nazov: 'P6b R', verzia: 1 }], true)).toBe('Starú podobu si nechá zákazka P6b R – v konfigurátore už niečo má. Zákazky s prázdnym konfigurátorom dostanú novú podobu.')
    expect(vetaStarejPodoby([{ nazov: 'P6b R', verzia: 1 }, { nazov: 'Dom', verzia: 2 }], false)).toBe('Starú podobu si nechajú zákazky P6b R a Dom v2 – v konfigurátore už niečo majú. Zákazky s prázdnym konfigurátorom dostanú novú podobu.')
    const sest = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((nazov) => ({ nazov, verzia: 1 }))
    expect(nb(vetaStarejPodoby(sest, true))).toContain('zákazky A, B, C, D, E a 2 ďalšie – ')
    expect(vetaStarejPodoby([], true)).toBe('Zákazky s prázdnym konfigurátorom dostanú novú podobu, odoslané ponuky sa nemenia.')
    expect(vetaStarejPodoby([], false)).toBeNull()
  })
})

describe('b-C2 – nula v číslach pri poli aj v pätke ľudsky', () => {
  it('veta pri poli: názov poľa bez „(nepovinné)“ a jednotka', () => {
    expect(vetaNuly('V balení (nepovinné)', 'm²')).toBe('V balení musí byť viac ako 0 m².')
    expect(vetaNuly('Počet na kus')).toBe('Počet na kus musí byť viac ako 0.')
    expect(vetaNuly(' ', ' ')).toBe('Číslo musí byť viac ako 0.')
  })
  it('pätka: „karta Dlažba 60 × 60: v balení 0“, súčasť menom; iná chyba ostáva', () => {
    const dlazba = dl('dlazba')
    const p = dlazba.parametre[0] as ParameterCeny
    const s = nahradDlazdicu(defK17, { ...dlazba, parametre: [{ ...p, volby: p.volby.map((v) => ({ ...v, balenie: '0' })) }, ...dlazba.parametre.slice(1)] })
    const krok = miestoDlazdice(defK17, 'dlazba')!.krok.nazov
    expect(texty(chybyDefinicie(s, defK17))).toEqual([`${krok} › Dlažba › karta Dlažba 60 × 60: v balení 0 – musí byť viac ako 0.`])
    const d03 = definicia03()
    const wc = dl('wc', d03)
    const s0 = wc.sucasti[0]!
    const sKrat = nahradDlazdicu(d03, { ...wc, sucasti: [{ ...s0, mnozstvo: { druh: 'hlavne', krat: '0' } }, ...wc.sucasti.slice(1)] })
    expect(texty(chybyDefinicie(sKrat, d03))).toEqual([`${miestoDlazdice(d03, 'wc')!.krok.nazov} › ${wc.nazov} › súčasť ${s0.nazov}: počet na kus 0 – musí byť viac ako 0.`])
    // voľba mimo kariet: parameter a voľba menom
    const bezKariet = nahradDlazdicu(defK17, { ...dlazba, kartyVolieb: undefined, parametre: [{ ...p, volby: p.volby.map((v) => ({ ...v, balenie: '0.0' })) }, ...dlazba.parametre.slice(1)] } as Dlazdica)
    expect(texty(chybyDefinicie(bezKariet, defK17)).some((t) => t.includes(`parameter ${p.nazov} › voľba Dlažba 60 × 60: v balení 0 – musí byť viac ako 0.`))).toBe(true)
  })
})

describe('b-C4 – predpoklady rýchleho štartu pod ním', () => {
  it('iba výskyty „podľa prepojenia“, raz, v poradí', () => {
    const start = { vyskyty: [{ dlazdica: 'umyvadlo', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true as const }, { dlazdica: 'umyvadlo', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true as const }, { dlazdica: 'vesiak', miestnosti: null, parametre: {}, mnozstvo: null }] }
    const p: PredpokladPrepojenia[] = [
      { modul: 'zdravotechnika', nazovModulu: 'Zdravotechnika', dlazdica: 'Umývadlo', dlazdicaId: 'umyvadlo', volba: null, miestnosti: ['Kúpeľňa'] },
      { modul: 'zdravotechnika', nazovModulu: 'Zdravotechnika', dlazdica: 'WC', dlazdicaId: 'wc', volba: null, miestnosti: ['WC'] },
    ]
    expect(predpokladyStartu(defK17, start, p)).toEqual([p[0]])
    expect(predpokladyStartu(defK17, { vyskyty: [] }, p)).toEqual([])
  })
})

describe('b-C5 – nová veličina bez predvoľby, veta pri dvoch rovnakých', () => {
  it('nový člen bez veličiny; pätka ľudsky; náhľad ceny sa nezlomí', () => {
    const c = novyClen([{ id: 'plocha' }, { id: 'velicina' }])
    expect(c).toEqual({ id: 'velicina2', velicina: BEZ_VELICINY, parameter: null, podmienka: null })
    expect(jeBezVeliciny(c)).toBe(true)
    expect(nazovVeliciny(c.velicina)).toBe('nevybraná veličina')
    const malba = dl('malba', def01)
    const m = malba.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'miestnosti' }>
    const s = { ...malba, mnozstvo: { ...m, cleny: [...m.cleny, c] } }
    const ch = chybyDefinicie(nahradDlazdicu(def01, s), def01)
    expect(texty(ch)).toEqual([`${miestoDlazdice(def01, 'malba')!.krok.nazov} › ${malba.nazov} › ${m.cleny.length + 1}. veličina: ${CHYBA_VELICINY}`])
    expect(() => cenaDlazdice(s, { ceny: snimkaK17(), prirazka: '0.2', texty: def01.texty })).not.toThrow()
  })
  it('tá istá veličina dvakrát (s tým istým parametrom) = veta pri neskoršej', () => {
    const r = rovnakeVeliciny([
      { velicina: 'steny', parameter: null },
      { velicina: 'strop', parameter: null },
      { velicina: 'strop', parameter: null },
      { velicina: BEZ_VELICINY, parameter: null },
      { velicina: BEZ_VELICINY, parameter: null },
      { velicina: 'obkladStien', parameter: 'v1' },
      { velicina: 'obkladStien', parameter: 'v2' },
    ])
    expect([...r]).toEqual([[2, 1]])
    expect(vetaRovnakejVeliciny({ velicina: 'strop' }, 1)).toBe('Strop je už v 2. veličine – keď platia obe, v zákazke sa ráta dvakrát.')
  })
})

describe('šablóna miestností z 01 (sanity – texty b-B2 nad skutočnou šablónou)', () => {
  it('značka mokra ľudsky s miestnosťami šablóny 01', () => {
    const sablona = SABLONY_MIESTNOSTI_01.map((m) => ({ nazov: m.nazov, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])] }))
    expect(textZnackyMiesta('mokra', sablona, (z) => (z === 'mokra' ? 'mokrá miestnosť' : z))).toMatch(/^Mokrá miestnosť – /)
  })
})
