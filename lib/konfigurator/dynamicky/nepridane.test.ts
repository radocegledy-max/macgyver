/**
 * Čo rýchly štart v zákazke nepridá a prečo (kolo k18 R3 – `nepridaneZoStartu`, `vetyNepridania`) nad definíciami
 * 01 – 18 z testovacích dát: zákazka so šablónami firmy (miestnosti vzoru so značkami šablón `chodba`, `spalna`, `wc`)
 * je bez novej vety, staršia zákazka (tie isté miestnosti bez týchto značiek) povie, kam štart nepridá pre chýbajúce
 * označenie, zákazka bez miestností povie, čo sa neráta, štart s výskytom podľa iného konfigurátora povie, keď tam
 * nie je z čoho.
 */
import { describe, expect, it } from 'vitest'
import { konfigZRychlehoStartu, modulyOdporucani, VYCHODZI_VYPOCET_MIESTNOSTI, zdrojeDefinicie } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { definicia01, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia03, prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import { definicia04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { definiciaVyrobkov, prazdnyKonfigVyrobkov } from '@/lib/testy/vyrobky'
import { definicia09, prazdnyKonfig09 } from '@/lib/testy/sanita'
import { definicia17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { malym, miestnostiSoZnackamiSablon, nepridaneZoStartu, sablonaMiestnosti, textDovodu, vetaPrepojeniaPriPovodnych, vetyNepridania } from './nepridane'
import { rychleStarty, type ZakladPohladu } from './pohlad'

const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
/** značky, ktoré šablóny dostali po naplnení 03, 04, 17 (staršia zákazka ich nemá) */
const NAVYSE: Readonly<Record<string, readonly string[]>> = { Chodba: ['chodba'], Spálňa: ['spalna'], WC: ['wc'] }
const SABLONY = SABLONY_MIESTNOSTI_01.map((s) => ({ nazov: s.nazov, znacky: [...new Set([...(ZNACKY_MIESTNOSTI[s.nazov] ?? []), ...(NAVYSE[s.nazov] ?? [])])] }))
/** zákazka so šablónami firmy */
const SO_SABLONAMI: Miestnost[] = miestnostiVzoru().map((m) => ({ ...m, znacky: [...new Set([...m.znacky, ...(NAVYSE[m.nazov] ?? [])])] }))
/** staršia zákazka – tie isté miestnosti bez `chodba`, `spalna`, `wc` */
const STARSIA: Miestnost[] = miestnostiVzoru().map((m) => ({ ...m, znacky: m.znacky.filter((x) => !['chodba', 'spalna', 'wc'].includes(x)) }))

let n = 0
const id = () => `t${++n}`

/** Stav iného konfigurátora po jeho rýchlom štarte nad miestnosťami zákazky. */
function zdroj(d: DefiniciaKonfiguratora, k: KonfigModulu, start: string, miestnosti: readonly Miestnost[]): ZdrojPrac {
  return { zapnuty: true, definicia: d, konfig: konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === start)!, k, miestnosti, V, id) }
}

function zaklad(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[], x: Partial<ZakladPohladu> = {}): ZakladPohladu {
  return { definicia, konfig, miestnosti, vypocet: V, prirazka: '0.2', cenyDefinicie: null, sablony: SABLONY, ...x }
}

/** [id štartu, nepridane, nedostupny] všetkých štartov. */
const vety = (z: ZakladPohladu) => rychleStarty(z).map((s) => [s.id, s.nepridane, s.nedostupny])

describe('šablóna miestnosti a značky šablón', () => {
  it('miestnosť zo šablóny: rovnaký názov (bez ohľadu na veľkosť písmen) alebo „Názov N“; iný názov nie', () => {
    const s = [{ nazov: 'Spálňa' }, { nazov: 'Detská izba' }, { nazov: ' ' }]
    expect(sablonaMiestnosti({ nazov: 'Spálňa' }, s)?.nazov).toBe('Spálňa')
    expect(sablonaMiestnosti({ nazov: ' spálňa 2' }, s)?.nazov).toBe('Spálňa')
    expect(sablonaMiestnosti({ nazov: 'Detská izba 12' }, s)?.nazov).toBe('Detská izba')
    expect(sablonaMiestnosti({ nazov: 'Spálňa Janko' }, s)).toBeNull()
    expect(sablonaMiestnosti({ nazov: 'Spálňa2' }, s)).toBeNull()
    expect(sablonaMiestnosti({ nazov: 'Komora' }, s)).toBeNull()
  })

  it('staršia zákazka dostane značky šablón iba tam, kde chýbajú; zákazka so šablónami ostane, ako je', () => {
    const h = miestnostiSoZnackamiSablon(STARSIA, SABLONY)
    expect([...h.zmenene].map(([kod, s]) => [kod, s.nazov])).toEqual([
      ['m3', 'Spálňa'],
      ['m6', 'WC'],
      ['m7', 'Chodba'],
    ])
    expect(h.miestnosti.find((m) => m.kod === 'm3')?.znacky).toEqual(['izba', 'spalna'])
    expect(miestnostiSoZnackamiSablon(SO_SABLONAMI, SABLONY).zmenene.size).toBe(0)
    expect(miestnostiSoZnackamiSablon(STARSIA, []).zmenene.size).toBe(0)
  })

  it('názov uprostred vety: malé prvé písmeno, skratka ostane', () => {
    expect([malym('Spálňa'), malym('Detská izba'), malym('WC'), malym('A'), malym('')]).toEqual(['spálňa', 'detská izba', 'WC', 'A', ''])
  })
})

describe('staršia zákazka – miestnosti bez označenia šablóny', () => {
  it('17 „Obývačka a spálňa“: do Spálne sa nepridá; so šablónami ani bez šablón firmy (test) nič nové', () => {
    const d = definicia17()
    const veta = 'Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa'
    expect(vety(zaklad(d, prazdnyKonfig17(), STARSIA))).toEqual([
      ['obyvackaSpalna', veta, null],
      ['izby', null, null],
      ['obyvacka', null, null],
    ])
    expect(vety(zaklad(d, prazdnyKonfig17(), SO_SABLONAMI)).every(([, a, b]) => a === null && b === null)).toBe(true)
    expect(vety(zaklad(d, prazdnyKonfig17(), STARSIA, { sablony: undefined })).every(([, a, b]) => a === null && b === null)).toBe(true)
    const p = nepridaneZoStartu({ definicia: d, konfig: prazdnyKonfig17(), miestnosti: STARSIA, vypocet: V, sablony: SABLONY }, d.rychleStarty[0]!)
    expect(p).toEqual({ nic: false, casti: [{ druh: 'miestnost', miestnost: { kod: 'm3', nazov: 'Spálňa' }, nic: true, sablona: 'Spálňa' }], uz: [] })
  })

  it('08 Háčiky do chodby a kúpeľne: do Chodby sa nepridajú; 13 „Nepridané: Chodbová skriňa“ (namiesto „vhodnú miestnosť“)', () => {
    expect(vety(zaklad(definiciaVyrobkov('kovovyroba'), prazdnyKonfigVyrobkov('kovovyroba'), STARSIA))[0]).toEqual([
      'haciky',
      'Do miestnosti Chodba sa nepridá – nie je označená ako chodba',
      null,
    ])
    const d13 = definiciaVyrobkov('vstavany-nabytok')
    const chodbova = 'Nepridané: Chodbová skriňa – v zákazke nie je miestnosť označená ako chodba'
    expect(vety(zaklad(d13, prazdnyKonfigVyrobkov('vstavany-nabytok'), STARSIA))).toEqual([
      ['linka', null, null],
      ['skrine', chodbova, null],
      ['vsetko', chodbova, null],
    ])
    // bez šablón firmy ostáva veta jadra
    expect(vety(zaklad(d13, prazdnyKonfigVyrobkov('vstavany-nabytok'), STARSIA, { sablony: [] }))[1]).toEqual(['skrine', 'Nepridané: Chodbová skriňa – zákazka nemá vhodnú miestnosť', null])
  })

  it('13 linka v kuchyni bez označenia: stíšená karta povie označenie, nie vetu definície „Zákazka nemá kuchyňu.“', () => {
    const bezKuchyne = STARSIA.map((m) => (m.nazov === 'Kuchyňa' ? { ...m, znacky: [] } : m))
    const d13 = definiciaVyrobkov('vstavany-nabytok')
    expect(vety(zaklad(d13, prazdnyKonfigVyrobkov('vstavany-nabytok'), bezKuchyne))[0]).toEqual(['linka', null, 'V zákazke nie je miestnosť označená ako kuchyňa.'])
    // zákazka naozaj bez kuchyne – veta definície
    const bezMiestnostiKuchyne = SO_SABLONAMI.filter((m) => m.nazov !== 'Kuchyňa')
    expect(vety(zaklad(d13, prazdnyKonfigVyrobkov('vstavany-nabytok'), bezMiestnostiKuchyne))[0]).toEqual(['linka', null, 'Zákazka nemá kuchyňu.'])
  })

  it('04 zvyčajné počty: do Chodby bez označenia pribudne menej; WC bez `wc` má tie isté počty ako mokrá miestnosť', () => {
    expect(vety(zaklad(definicia04(), prazdnyKonfig04(), STARSIA))).toEqual([
      ['kompletna', 'Do miestnosti Chodba sa pridá menej – nie je označená ako chodba', null],
      ['vymena', 'Do miestnosti Chodba sa pridá menej – nie je označená ako chodba', null],
      ['kuchyna', null, null],
    ])
  })

  it('03 Kompletná: WC závesné bez `wc` ide do kúpeľne – rovnako veľa, nič sa nehovorí', () => {
    expect(vety(zaklad(definicia03(), prazdnyKonfig03(), STARSIA)).every(([, a, b]) => a === null && b === null)).toBe(true)
  })
})

describe('zákazka bez miestností', () => {
  it('01: plochy z miestností sa nerátajú (najviac tri názvy); 03 radiátor ako doteraz', () => {
    expect(vety(zaklad(definicia01(), prazdnyKonfig(), []))).toEqual([
      ['kompletna', 'Bez výmery: Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4 – zákazka nemá miestnosti', null],
      ['kupelna', 'Bez výmery: Dlažba a Obklad stien – zákazka nemá miestnosti', null],
      ['malpod', 'Bez výmery: Plávajúca podlaha a Maľba – zákazka nemá miestnosti', null],
    ])
    expect(vety(zaklad(definicia03(), prazdnyKonfig03(), []))[0]).toEqual(['kompletna', 'Nepridané: Radiátor – zákazka nemá miestnosť s oknom', null])
  })

  it('vec s výberom miestností: „zákazka nemá miestnosti“; štart bez vety definície „Najprv pridajte miestnosti.“', () => {
    expect(vety(zaklad(definiciaVyrobkov('kamenarstvo'), prazdnyKonfigVyrobkov('kamenarstvo'), []))[1]).toEqual(['kuchynaKupelna', 'Nepridané: Pracovná doska – zákazka nemá miestnosti', null])
    expect(vety(zaklad(definiciaVyrobkov('vstavany-nabytok'), prazdnyKonfigVyrobkov('vstavany-nabytok'), []))[2]).toEqual(['vsetko', null, 'Najprv pridajte miestnosti.'])
    expect(vety(zaklad(definicia04(), prazdnyKonfig04(), []))[0]).toEqual(['kompletna', 'Nepridané: Zásuvky, Vypínače, Svetlá a Internet – zákazka nemá miestnosti', null])
  })

  it('09 plochy práce: bez miestností sa nerátajú, plocha s vlastným množstvom v Stavbe – práca sa ráta', () => {
    const d = definicia09()
    const d01 = definicia01()
    const s01 = zdroj(d01, prazdnyKonfig(), 'kupelna', [])
    const z = (x: ZdrojPrac) => zaklad(d, prazdnyKonfig09(), [], { zdroje: { 'stavba-praca': x }, ine: { 'stavba-praca': x, zdravotechnika: { zapnuty: false, definicia: null, konfig: null } } })
    expect(vety(z(s01))[0]).toEqual(['sprcha', 'Bez výmery: Dlažba a Obklad – zákazka nemá miestnosti', null])
    // dlažba tam s vlastným množstvom – plocha má m² aj bez miestností
    const k = s01.konfig as KonfigModulu
    const vlastne: ZdrojPrac = { ...s01, konfig: { ...k, dlazdice: { ...k.dlazdice, dlazba: { zapnuta: true, vyskyty: k.dlazdice.dlazba!.vyskyty.map((v) => ({ ...v, vlastne: '8' })) } } } }
    expect(vety(z(vlastne))[0]).toEqual(['sprcha', 'Bez výmery: Obklad – zákazka nemá miestnosti', null])
  })
})

describe('výskyt podľa iného konfigurátora (iba v štarte, ktorý pridáva aj iné veci)', () => {
  const d = definicia09()
  const d01 = definicia01()
  const d03 = definicia03()
  const z = (s01: ZdrojPrac, s03: ZdrojPrac = { zapnuty: false, definicia: null, konfig: null }) =>
    zaklad(d, prazdnyKonfig09(), SO_SABLONAMI, { zdroje: { 'stavba-praca': s01 }, ine: { 'stavba-praca': s01, zdravotechnika: s03 } })

  it('09 Kúpeľňa so sprchou: Stavba – práca vypnutá, bez volieb, bez dlažby a obkladu; s nimi nič', () => {
    expect(modulyOdporucani(d)).toEqual(expect.arrayContaining(['stavba-praca', 'zdravotechnika']))
    expect(zdrojeDefinicie(d)).toEqual(['stavba-praca'])
    expect(vety(z({ zapnuty: false, definicia: null, konfig: null }))[0]).toEqual(['sprcha', 'Nepridané: Dlažba a Obklad – konfigurátor „Stavba – práca“ je v tejto zákazke vypnutý', null])
    expect(vety(z({ zapnuty: true, definicia: null, konfig: null }))[0]).toEqual(['sprcha', 'Nepridané: Dlažba a Obklad – v konfigurátore „Stavba – práca“ zatiaľ nie je nič', null])
    const malpod = zdroj(d01, prazdnyKonfig(), 'malpod', SO_SABLONAMI)
    expect(vety(z(malpod))[0]).toEqual(['sprcha', 'Nepridané: Dlažba a Obklad – v konfigurátore „Stavba – práca“ zatiaľ nie je dlažba ani obklad stien', null])
    expect(vety(z(zdroj(d01, prazdnyKonfig(), 'kupelna', SO_SABLONAMI)))[0]).toEqual(['sprcha', null, null])
  })

  it('09 Ako zdravotechnika zrkadlí Zdravotechniku: čo tam nie je, nepripomína; prázdna = veta definície', () => {
    const kupelna = zdroj(d03, prazdnyKonfig03(), 'kupelna', SO_SABLONAMI)
    const s01 = zdroj(d01, prazdnyKonfig(), 'kupelna', SO_SABLONAMI)
    expect(vety(z(s01, kupelna))[2]).toEqual(['zdravotechnika', null, null])
    expect(vety(z(s01))[2]).toEqual(['zdravotechnika', null, 'V Zdravotechnike zatiaľ nie je nič, k čomu by patril predmet.'])
  })

  it('fáza C k19 – staršia zákazka: zdroj bez tej veci, ale s pôvodnými položkami – nie „zatiaľ nie je nič“', () => {
    const povodneIne = new Set(['stavba-praca', 'zdravotechnika'])
    const s01 = { zapnuty: true, definicia: null, konfig: null }
    const s03 = { zapnuty: true, definicia: null, konfig: null }
    const v = vety({ ...z(s01, s03), povodneIne })
    const veta = (m: string) => `v konfigurátore „${m}“ nie je zvolené nič, z čoho by sa to navrhlo – pôvodné položky sa nerátajú`
    expect(v[0]).toEqual(['sprcha', `Nepridané: Dlažba a Obklad – ${veta('Stavba – práca')}`, null])
    expect(v[2]).toEqual(['zdravotechnika', null, `V${veta('Zdravotechnika').slice(1)}.`])
    // zdroj s voľbami, ale bez dlažby a obkladu – tiež (pôvodné položky ich môžu mať)
    expect(vety({ ...z(zdroj(d01, prazdnyKonfig(), 'malpod', SO_SABLONAMI)), povodneIne })[0]).toEqual(['sprcha', `Nepridané: Dlažba a Obklad – ${veta('Stavba – práca')}`, null])
    // zdroj s dlažbou a obkladom: nič; vypnutý zdroj: veta k18
    expect(vety({ ...z(zdroj(d01, prazdnyKonfig(), 'kupelna', SO_SABLONAMI)), povodneIne })[0]).toEqual(['sprcha', null, null])
    expect(vety({ ...z({ zapnuty: false, definicia: null, konfig: null }), povodneIne })[0]).toEqual(['sprcha', 'Nepridané: Dlažba a Obklad – konfigurátor „Stavba – práca“ je v tejto zákazke vypnutý', null])
    // Zdravotechnika s vecami (zrkadlí ju): veta definície ani pôvodné nie sú treba
    expect(vety({ ...z(s01, zdroj(d03, prazdnyKonfig03(), 'kupelna', SO_SABLONAMI)), povodneIne })[2]).toEqual(['zdravotechnika', null, null])
  })

  it('fáza C k19 – fráza / pás prepojenia bez výsledku: zdroj s pôvodnými položkami dostane tú istú vetu, inak null', () => {
    const dlazba = d.kroky.flatMap((k) => k.dlazdice).find((x) => x.prepojenie?.modul === 'stavba-praca') as Dlazdica
    const prazdny = { 'stavba-praca': { zapnuty: true, definicia: null, konfig: null } }
    expect(vetaPrepojeniaPriPovodnych(dlazba, prazdny, new Set(['stavba-praca']))).toBe('V konfigurátore „Stavba – práca“ nie je zvolené nič, z čoho by sa to navrhlo – pôvodné položky sa nerátajú.')
    expect(vetaPrepojeniaPriPovodnych(dlazba, prazdny, new Set())).toBeNull()
    expect(vetaPrepojeniaPriPovodnych(dlazba, { 'stavba-praca': zdroj(d01, prazdnyKonfig(), 'kupelna', SO_SABLONAMI) }, new Set(['stavba-praca']))).toBeNull()
    expect(vetaPrepojeniaPriPovodnych({ ...dlazba, prepojenie: undefined } as unknown as Dlazdica, prazdny, new Set(['stavba-praca']))).toBeNull()
  })
})

describe('vety', () => {
  it('dôvod iného konfigurátora bez návrhu; prázdne časti = bez viet', () => {
    expect(textDovodu({ druh: 'zdroj', modul: 'stavba-praca', stav: 'bezNavrhu', veci: [] })).toBe('v konfigurátore „Stavba – práca“ zatiaľ nie je nič, podľa čoho by sa to dalo navrhnúť')
    expect(textDovodu({ druh: 'zdroj', modul: 'neznamy', stav: 'vypnuty', veci: [] })).toBe('konfigurátor „neznamy“ je v tejto zákazke vypnutý')
    expect(textDovodu({ druh: 'oznacenie', sablony: ['Spálňa', 'Chodba'] })).toBe('v zákazke nie je miestnosť označená ako spálňa ani chodba')
    expect(vetyNepridania({ nic: false, casti: [] }, {})).toEqual({ nepridane: null, nedostupny: null })
    expect(vetyNepridania({ nic: false, casti: [{ druh: 'miestnost', miestnost: { kod: 'm1', nazov: 'Obývačka' }, nic: false, sablona: 'Obývačka' }] }, {}).nepridane).toBe(
      'Do miestnosti Obývačka sa pridá menej – nie je označená ako obývačka',
    )
  })

  it('bez zhody slovesa s názvom (fáza C): názov v množnom čísle za dvojbodkou, viac dôvodov jednou vetou, druhy oddelí bodka', () => {
    const dl = (nazov: string) => ({ ...definicia03().kroky[0]!.dlazdice[0]!, nazov })
    const n = {
      nic: false,
      casti: [
        { druh: 'dlazdice' as const, dlazdice: [dl('Otočné dvere')], dovod: { druh: 'miesto' as const, miesto: 'sDverami' as const } },
        { druh: 'dlazdice' as const, dlazdice: [dl('Radiátor'), dl('Parapety')], dovod: { druh: 'miesto' as const, miesto: 'sOknom' as const } },
        { druh: 'miestnost' as const, miestnost: { kod: 'm3', nazov: 'Spálňa' }, nic: true, sablona: 'Spálňa' },
        { druh: 'nulove' as const, dlazdice: [dl('Dlažba')] },
      ],
    }
    expect(vetyNepridania(n, {}).nepridane).toBe(
      'Nepridané: Otočné dvere – zákazka nemá miestnosť s dverami; Radiátor a Parapety – zákazka nemá miestnosť s oknom. Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa. Bez výmery: Dlažba – zákazka nemá miestnosti',
    )
  })
})
