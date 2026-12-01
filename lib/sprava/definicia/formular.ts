/**
 * Formulár spotreby riadku materiálu k práci (Správa → Dlaždice a voľby → materiál k práci → Riadky materiálu,
 * docs/KONFIGURATOR-MATERIAL.md §7 bod 2): čisté úpravy pravidla `spotreba` podľa polí formulára – na čom sa meria,
 * spotreba alebo „vystačí na“, jednotka a balenie (MJ riadku), variant, násobky. Komponent iba volá tieto funkcie;
 * platnosť celku overí `overDefiniciu`, číslo výsledku jadro (`vypocetSpotreby`).
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  Id,
  Krok,
  MiestoKusu,
  NasobokSpotreby,
  NavrhMiestnosti,
  Odporucanie,
  ParameterCeny,
  ParameterCislo,
  ParameterSVolbami,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PoznamkaVyskytu,
  PravidloSpotreby,
  PravidloSucasti,
  Prepojenie,
  RychlyStart,
  Sucast,
  VyberMiestnosti,
  VyskytStartu,
  ZakladSpotreby,
  ZdrojMnozstva,
} from '@/lib/kalkulacia/konfigurator/typy'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { norm } from '@/lib/kalkulacia/format'
import { ZAKLADY_SPOTREBY } from './texty'
import { bezPoli, idZNazvu, posunVZozname } from './upravy'

/** Riadok so spotrebou z práce (pravidlo `spotreba`). */
export type RiadokSpotreby = Sucast & { mnozstvo: PravidloSpotreby }

/** Jednotky potreby, ktoré formulár navrhne pri písaní (k nim značky z číselníka). */
export const JEDNOTKY_POTREBY = ['kg', 'l', 'm', 'm²', 'ks', 'set'] as const

/** Kód základu pre výber „Počíta sa z“ (`mnozstvo`, `dlzka`, `m:podlaha` …, raster `r:dlzka` / `r:rady` / `r:body`). */
export function kodZakladu(z: ZakladSpotreby): string {
  if (z.druh === 'raster') return `r:${z.meria}`
  return z.druh === 'miestnosti' ? `m:${z.velicina}` : z.druh
}

type ZakladRaster = Extract<ZakladSpotreby, { druh: 'raster' }>

/**
 * Predvolený raster (kolo k25 R6 – SDK strop podľa zadávateľa): rady pozdĺž dlhšej strany, rozostup 500 mm, prvý
 * a posledný rad 100 mm od steny, závesy po 800 mm. V dokumente sú rozmery v m.
 */
export const RASTER_PREDVOLENY = { smer: 'dlhsia', rozostup: '0.5', odSteny: '0.1', rozostupBodov: '0.8' } as const

/**
 * Základ z kódu výberu; pri miestnostiach sa zachová výber miestností (značky) predošlého základu, pri rastri smer,
 * rozostup a odstup predošlého rastra (inak predvolené); rozostup bodov iba pri bodoch (závesy).
 */
export function zakladZKodu(kod: string, predosly: ZakladSpotreby): ZakladSpotreby {
  if (kod === 'mnozstvo' || kod === 'dlzka') return { druh: kod }
  if (kod.startsWith('r:')) {
    const meria = kod.slice(2) as ZakladRaster['meria']
    const p = predosly.druh === 'raster' ? predosly : null
    const zaklad: ZakladRaster = { druh: 'raster', smer: p?.smer ?? RASTER_PREDVOLENY.smer, rozostup: p?.rozostup ?? RASTER_PREDVOLENY.rozostup, odSteny: p?.odSteny ?? RASTER_PREDVOLENY.odSteny, meria }
    return meria === 'body' ? { ...zaklad, rozostupBodov: p?.rozostupBodov ?? RASTER_PREDVOLENY.rozostupBodov } : zaklad
  }
  const velicina = kod.slice(2) as Extract<ZakladSpotreby, { druh: 'miestnosti' }>['velicina']
  return { druh: 'miestnosti', velicina, vyber: predosly.druh === 'miestnosti' ? predosly.vyber : null }
}

/** Zmena rastra (smer, rozostup radov, odstup od steny, rozostup bodov) – rozmery v m; iný základ sa nemení. */
export function zmenRaster(s: RiadokSpotreby, zmena: Partial<Pick<ZakladRaster, 'smer' | 'rozostup' | 'odSteny' | 'rozostupBodov'>>): RiadokSpotreby {
  const z = s.mnozstvo.zaklad
  if (z.druh !== 'raster') return s
  const novy: ZakladRaster = { ...z, ...zmena }
  return sPravidlom(s, { zaklad: novy.meria === 'body' ? novy : bezPoli(novy, 'rozostupBodov') })
}

/** Milimetre do poľa editora z metrov dokumentu („0.5“ → „500“). */
export function mmZM(m: Cislo): Cislo {
  return cislo(d(m).times(1000))
}

/** Metre do dokumentu z milimetrov poľa („500“ → „0.5“). */
export function mZMm(mm: Cislo): Cislo {
  return cislo(d(mm).div(1000))
}

/**
 * Základy, ktoré práca ponúka: množstvo vždy, dĺžka pri práci „dĺžka × výška“, veličiny miestností a raster (rady
 * profilov, body závesov – kolo k25) pri práci z miestností; aktuálny základ ostane v zozname, aj keď ho práca už nemá
 * (overenie povie prečo).
 */
export function zakladyPrePracu(praca: Pick<Dlazdica, 'mnozstvo'> | null, aktualny: ZakladSpotreby): typeof ZAKLADY_SPOTREBY {
  const kod = kodZakladu(aktualny)
  return ZAKLADY_SPOTREBY.filter((z) => {
    if (z.kod === kod || z.kod === 'mnozstvo') return true
    if (z.kod === 'dlzka') return praca?.mnozstvo.druh === 'rozmer'
    return praca?.mnozstvo.druh === 'miestnosti'
  })
}

const sPravidlom = (s: RiadokSpotreby, p: Partial<PravidloSpotreby>): RiadokSpotreby => ({ ...s, mnozstvo: { ...s.mnozstvo, ...p } })

/** Zmena základu („Počíta sa z“). */
export function zmenZaklad(s: RiadokSpotreby, kod: string): RiadokSpotreby {
  return sPravidlom(s, { zaklad: zakladZKodu(kod, s.mnozstvo.zaklad) })
}

/** Výber miestností základu: všetky miestnosti práce, iba so značkou, iba bez značiek. */
export function zmenVyberMiestnosti(s: RiadokSpotreby, druh: 'vsetky' | 'soZnackou' | 'bezZnaciek', znacky: readonly string[]): RiadokSpotreby {
  const z = s.mnozstvo.zaklad
  if (z.druh !== 'miestnosti') return s
  const zoznam = znacky.length > 0 ? [...znacky] : ['mokra']
  return sPravidlom(s, { zaklad: { ...z, vyber: druh === 'vsetky' ? null : { druh, znacky: zoznam } } })
}

/** Jednotka potreby („kg“); bez balenia je to aj MJ riadku. */
export function zmenJednotku(s: RiadokSpotreby, jednotka: string): RiadokSpotreby {
  const r = sPravidlom(s, { jednotka })
  return s.mnozstvo.balenie === null ? { ...r, mj: jednotka } : r
}

/**
 * Balenie: veľkosť v jednotke potreby a MJ riadku („vrece 25 kg“); null = bez balenia – riadok je v jednotke potreby
 * (MJ = jednotka) a „v rozpočte v jednotke spotreby“ (`riadokV`, kolo k25) zmizne – bez balenia nemá zmysel. Prvé
 * zapnutie balenia vezme `mj` (inak ponechá MJ riadku, ak sa líši od jednotky, alebo „bal“).
 */
export function zmenBalenie(s: RiadokSpotreby, balenie: Cislo | null, mj?: string): RiadokSpotreby {
  if (balenie === null) {
    const bez = s.mnozstvo.riadokV === undefined ? s : { ...s, mnozstvo: bezPoli(s.mnozstvo, 'riadokV') }
    return { ...sPravidlom(bez, { balenie: null }), mj: s.mnozstvo.jednotka }
  }
  const novaMj = mj ?? (s.mj !== null && s.mj !== s.mnozstvo.jednotka ? s.mj : 'bal')
  return { ...sPravidlom(s, { balenie }), mj: novaMj }
}

/**
 * „V rozpočte: v baleniach / v jednotke spotreby“ (kolo k25 R4, `riadokV`): v jednotke spotreby = riadok v bm alebo kg
 * z celých balení; `mj` = MJ riadku, ktorú riadok dostane (jednotka spotreby z číselníka – „bm“, „kg“), inak ostane.
 * V baleniach = pole preč (dnešné správanie). Bez balenia sa nič nemení.
 */
export function zmenRiadokV(s: RiadokSpotreby, vJednotke: boolean, mj?: string): RiadokSpotreby {
  if (s.mnozstvo.balenie === null) return s
  if (!vJednotke) {
    if (s.mnozstvo.riadokV === undefined) return s
    // MJ riadku v jednotke spotreby („kg“) by pri baleniach znamenala počet balení v kg – späť na „bal“
    const bez = { ...s, mnozstvo: bezPoli(s.mnozstvo, 'riadokV') }
    return s.mj === s.mnozstvo.jednotka ? { ...bez, mj: 'bal' } : bez
  }
  return { ...sPravidlom(s, { riadokV: 'jednotke' }), ...(mj !== undefined ? { mj } : {}) }
}

/**
 * Spotreba podľa variantu (cenový parameter skupiny) alebo rovnaká pre všetky (null). S variantom sa cena riadku
 * prepne na „podľa voľby“ toho parametra (ak nemá pevnú položku cenníka), bez variantu odporúčania zmiznú.
 */
export function zmenVariant(s: RiadokSpotreby, variant: Id | null): RiadokSpotreby {
  if (variant === null) return sPravidlom(s, { variant: null, odporucane: [] })
  const r = sPravidlom(s, { variant, odporucane: s.mnozstvo.variant === variant ? s.mnozstvo.odporucane : [] })
  const cena = s.cena.druh === 'katalog' || (s.cena.druh === 'podlaParametra' && s.cena.parameter === variant) ? s.cena : { druh: 'podlaParametra' as const, parameter: variant, volby: {}, pravidlo: null, inak: null }
  return { ...r, cena }
}

/** Varianty, podľa ktorých sa môže spotreba riadiť: cenové parametre skupiny. */
export function variantySkupiny(dl: Pick<Dlazdica, 'parametre'>): ParameterCeny[] {
  return dl.parametre.filter((p): p is ParameterCeny => p.typ === 'cena')
}

/** Parametre práce s voľbami (násobok „podľa voľby práce“). */
export function parametrePrace(praca: Pick<Dlazdica, 'parametre'> | null): ParameterSVolbami[] {
  return (praca?.parametre ?? []).filter((p): p is ParameterSVolbami => 'volby' in p)
}

/** Číselné parametre práce (násobok „podľa čísla pri práci“ – hrúbka poteru, kolo k25 R5). */
export function cislaPrace(praca: Pick<Dlazdica, 'parametre'> | null): ParameterCislo[] {
  return (praca?.parametre ?? []).filter((p): p is ParameterCislo => p.typ === 'cislo')
}

/**
 * Nový násobok: pevné číslo („2 strany“), podľa voľby práce (prvý parameter s voľbami, zatiaľ bez čísel) alebo podľa
 * čísla pri práci (prvý číselný parameter, jednotka z parametra); práca bez takého parametra = null.
 */
export function novyNasobok(druh: NasobokSpotreby['druh'], praca: Pick<Dlazdica, 'parametre'> | null): NasobokSpotreby | null {
  if (druh === 'cislo') return { druh, hodnota: '2', popis: 'strany' }
  if (druh === 'cisloPrace') {
    const c = cislaPrace(praca)[0]
    return c ? { druh, parameter: c.id, jednotka: c.jednotka } : null
  }
  const p = parametrePrace(praca)[0]
  return p ? { druh, parameter: p.id, hodnoty: {}, inak: null, jednotka: '' } : null
}

/** Násobok „podľa čísla pri práci“ s iným parametrom – jednotka sa doplní z parametra (pri neznámom ostane). */
export function zmenParameterCisla(n: Extract<NasobokSpotreby, { druh: 'cisloPrace' }>, parameter: Id, praca: Pick<Dlazdica, 'parametre'> | null): Extract<NasobokSpotreby, { druh: 'cisloPrace' }> {
  const c = cislaPrace(praca).find((x) => x.id === parameter)
  return { ...n, parameter, jednotka: c ? c.jednotka : n.jednotka }
}

/** Číslo voľby práce v násobku (null = voľba bez čísla – pri nej sa použije „pri inej voľbe“). */
export function nastavHodnotuNasobku(n: Extract<NasobokSpotreby, { druh: 'volbaPrace' }>, volba: Id, hodnota: Cislo | null): Extract<NasobokSpotreby, { druh: 'volbaPrace' }> {
  const hodnoty = { ...n.hodnoty }
  if (hodnota === null) delete hodnoty[volba]
  else hodnoty[volba] = hodnota
  return { ...n, hodnoty }
}

export function zmenNasobok(s: RiadokSpotreby, i: number, n: NasobokSpotreby): RiadokSpotreby {
  return sPravidlom(s, { nasobky: s.mnozstvo.nasobky.map((x, j) => (j === i ? n : x)) })
}

export function pridajNasobok(s: RiadokSpotreby, n: NasobokSpotreby): RiadokSpotreby {
  return sPravidlom(s, { nasobky: [...s.mnozstvo.nasobky, n] })
}

export function odoberNasobok(s: RiadokSpotreby, i: number): RiadokSpotreby {
  return sPravidlom(s, { nasobky: s.mnozstvo.nasobky.filter((_, j) => j !== i) })
}

/** Odporúčanie variantu pri práci („odporúčané pre veľký formát“) – text pri čipe a počiatočný variant pri pridaní. */
export type OdporucanieVariantu = PravidloSpotreby['odporucane'][number]

/**
 * Nové odporúčanie: voľba variantu (prvá, ktorú ešte žiadne odporúčanie nemá), podmienka nad prvou voľbou práce
 * (prípadne súčasťou) a text; práca bez volieb a súčastí ho nedovolí (null).
 */
export function noveOdporucanie(s: RiadokSpotreby, variant: Pick<ParameterCeny, 'volby'>, praca: Pick<Dlazdica, 'parametre' | 'sucasti'> | null): OdporucanieVariantu | null {
  const p = parametrePrace(praca)[0]
  const ak = p ? { parameter: p.id, je: [p.volby[0]?.id ?? ''] } : praca?.sucasti[0] ? { sucast: praca.sucasti[0].id, zapnuta: true } : null
  const volba = variant.volby.find((v) => !s.mnozstvo.odporucane.some((o) => o.volba === v.id)) ?? variant.volby[0]
  return ak && volba ? { volba: volba.id, ak, text: 'odporúčané' } : null
}

export function zmenOdporucanie(s: RiadokSpotreby, i: number, o: OdporucanieVariantu): RiadokSpotreby {
  return sPravidlom(s, { odporucane: s.mnozstvo.odporucane.map((x, j) => (j === i ? o : x)) })
}

export function pridajOdporucanie(s: RiadokSpotreby, o: OdporucanieVariantu): RiadokSpotreby {
  return sPravidlom(s, { odporucane: [...s.mnozstvo.odporucane, o] })
}

export function odoberOdporucanie(s: RiadokSpotreby, i: number): RiadokSpotreby {
  return sPravidlom(s, { odporucane: s.mnozstvo.odporucane.filter((_, j) => j !== i) })
}

/** Ostatné polia pravidla (spôsob, spotreba, navyše, celé za prácu, rezerva). */
export function zmenPravidlo(s: RiadokSpotreby, p: Partial<Pick<PravidloSpotreby, 'delit' | 'spotreba' | 'navyse' | 'zaVyskyt' | 'rezerva'>>): RiadokSpotreby {
  return sPravidlom(s, p)
}

/** Riadok patrí medzi lepidlá, hmoty a farby (značka `hmota` – rýchly štart „Iba lepidlá, hmoty a farby“). */
export function prepniHmotu(s: Sucast, hmota: boolean): Sucast {
  const ine = (s.znacky ?? []).filter((z) => z !== 'hmota')
  const znacky = hmota ? [...ine, 'hmota'] : ine
  const zvysok = bezPoli(s, 'znacky')
  return znacky.length > 0 ? { ...zvysok, znacky } : zvysok
}

/** Pravidlo súčasti v skupine pri zmene druhu (spotreba, pevný počet, ako práca). */
export function pravidloRiadku(druh: 'spotreba' | 'pevne' | 'hlavne', s: Sucast, spotreba: PravidloSpotreby): Sucast {
  if (druh === 'spotreba') return { ...s, mnozstvo: spotreba, mj: spotreba.balenie === null ? spotreba.jednotka : (s.mj ?? 'bal') }
  return { ...s, mnozstvo: druh === 'pevne' ? { druh, mnozstvo: '1' } : { druh } }
}

// ---------------------------------------------------------------------------------------------------------------
// Veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6): „Kam ide prvý kus“, počet na kus, počet kusov dlaždíc so značkou,
// „Kde“ výskytu rýchleho štartu a odporúčania, odporúčanie z iného konfigurátora
// ---------------------------------------------------------------------------------------------------------------

/** Druh kritéria miesta prvého kusu (výber vo formulári). */
export type DruhMiesta = 'znacka' | 'okno' | 'kazda'

export function druhMiesta(k: MiestoKusu): DruhMiesta {
  return 'znacka' in k ? 'znacka' : 'okno' in k ? 'okno' : 'kazda'
}

/**
 * Kritérium daného druhu: značka zostane z predošlého kritéria, inak je prázdna – Admin ju vyberie sám (kolo k24
 * b-B2, R7 – nič predoznačené; kým ju nevyberie, `chybyDefinicie` dlaždicu neuloží).
 */
export function miestoDruhu(druh: DruhMiesta, predosle: MiestoKusu | null): MiestoKusu {
  if (druh === 'okno') return { okno: true }
  if (druh === 'kazda') return { kazda: true }
  return { znacka: predosle && 'znacka' in predosle ? predosle.znacka : '' }
}

/** Miesto „Miestnosť so značkou“ ešte bez vybranej značky (k24 b-B2). */
export const bezZnackyMiesta = (k: MiestoKusu) => 'znacka' in k && k.znacka === ''

const klucMiesta = (k: MiestoKusu) => ('znacka' in k ? `z:${k.znacka}` : druhMiesta(k))

/**
 * Ďalšie kritérium „Kam ide prvý kus“: miestnosť so značkou bez vybranej značky (kolo k24 b-B2 – Admin ju vyberie
 * sám), keď je ešte nejaká značka, ktorú zoznam nemá, a žiadne kritérium nečaká na značku; inak miestnosť s oknom,
 * inak ktorákoľvek miestnosť; všetko už je = null (tlačidlo sa neponúkne).
 */
export function dalsieMiesto(predvolene: readonly MiestoKusu[], navrhy: readonly string[]): MiestoKusu | null {
  const ma = new Set(predvolene.map(klucMiesta))
  if (!ma.has('z:') && navrhy.some((z) => !ma.has(`z:${z}`))) return { znacka: '' }
  if (!ma.has('okno')) return { okno: true }
  if (!ma.has('kazda')) return { kazda: true }
  return null
}

/** Kritériá, ktoré sú v zozname viackrát (overenie ich odmietne – formulár ich označí). */
export function duplicitneMiesta(predvolene: readonly MiestoKusu[]): Set<number> {
  const videne = new Map<string, number>()
  const out = new Set<number>()
  predvolene.forEach((k, i) => {
    const kl = klucMiesta(k)
    if (videne.has(kl)) out.add(i)
    else videne.set(kl, i)
  })
  return out
}

/** Počet na kus pravidla „Rovnaké ako množstvo“ (1 = pole sa nezapíše – výstup ostáva bez `krat`). */
export function nastavKrat(p: Extract<PravidloSucasti, { druh: 'hlavne' }>, krat: Cislo): Extract<PravidloSucasti, { druh: 'hlavne' }> {
  // rezerva a dĺžka kusu (05) ostávajú; 03 / 04 ich nemajú – výstup ako doteraz
  const zvysok = bezPoli(p, 'krat')
  return krat === '1' ? zvysok : { ...zvysok, krat }
}

/** Nové pravidlo „Počet kusov dlaždíc so značkou“: značka inej dlaždice (prvá známa), tvary „kus / kusy / kusov“. */
export function novePravidloKusov(def: DefiniciaKonfiguratora, dl: Pick<Dlazdica, 'id' | 'znacky'>): Extract<PravidloSucasti, { druh: 'kusyDlazdic' }> {
  const vlastne = new Set(dl.znacky ?? [])
  const ine = new Map<string, number>()
  for (const k of def.kroky)
    for (const x of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      if (x.id === dl.id) continue
      for (const z of x.znacky ?? []) if (!vlastne.has(z)) ine.set(z, (ine.get(z) ?? 0) + 1)
    }
  const znacka = [...ine.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? 'pripojenie'
  return { druh: 'kusyDlazdic', znacka, tvary: ['kus', 'kusy', 'kusov'] }
}

/**
 * „Kde“ výskytu veci v rýchlom štarte alebo odporúčaní: ako pri dlaždici, podľa návrhu, vybrané miestnosti, podľa
 * zvyčajných počtov (vo všetkých miestnostiach zákazky alebo vo výbere – docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 6).
 */
export type KdeStartu = 'predvolene' | 'navrh' | 'vybrane' | 'zvycajne'

export function kdeStartu(vs: Pick<VyskytStartu, 'miestnosti' | 'mnozstvo'>): KdeStartu {
  if (vs.mnozstvo?.druh === 'zvycajne') return 'zvycajne'
  if (vs.miestnosti !== null) return 'vybrane'
  return vs.mnozstvo?.druh === 'navrh' ? 'navrh' : 'predvolene'
}

/** Počet kusov výskytu (v predvolenom mieste alebo v každej vybranej miestnosti); bez čísla 1. */
export function kusyStartu(vs: Pick<VyskytStartu, 'mnozstvo'>): Cislo {
  return vs.mnozstvo?.druh === 'pevne' ? vs.mnozstvo.hodnota : '1'
}

/**
 * Zmena „Kde“: ako pri dlaždici (počet kusov ostane), podľa návrhu (bez počtu – rozdelí návrh), vybrané miestnosti
 * (predvolene miestnosti s prvou známou značkou, počet kusov v každej ostane).
 */
export function zmenKdeStartu(vs: VyskytStartu, kde: KdeStartu, navrhy: readonly string[]): VyskytStartu {
  const kusy = kusyStartu(vs)
  const mnozstvo = kusy === '1' ? null : { druh: 'pevne' as const, hodnota: kusy }
  // zvyčajné počty: výber miestností ostáva (null = všetky miestnosti zákazky)
  if (kde === 'zvycajne') return { ...vs, mnozstvo: { druh: 'zvycajne' } }
  if (kde === 'navrh') return { ...vs, miestnosti: null, mnozstvo: { druh: 'navrh' } }
  if (kde === 'predvolene') return { ...vs, miestnosti: null, mnozstvo }
  const miestnosti: VyberMiestnosti = vs.miestnosti ?? { druh: 'soZnackou', znacky: [navrhy[0] ?? 'kupelna'] }
  return { ...vs, miestnosti, mnozstvo }
}

/** Počet kusov výskytu (1 = bez čísla – predvolené). */
export function nastavKusyStartu(vs: VyskytStartu, kusy: Cislo): VyskytStartu {
  if (vs.mnozstvo?.druh === 'navrh' || vs.mnozstvo?.druh === 'zvycajne') return vs
  return { ...vs, mnozstvo: kusy === '1' ? null : { druh: 'pevne', hodnota: kusy } }
}

/** Odporúčanie „Iba keď v inom konfigurátore“ – zapnúť (prvý iný konfigurátor, jeho prvá dlaždica) alebo vypnúť. */
export function nastavZKonfiguratora(o: Odporucanie, ina: { kod: string; definicia: DefiniciaKonfiguratora } | null): Odporucanie {
  if (!ina) return bezPoli(o, 'zKonfiguratora')
  const prva = ina.definicia.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])])[0]
  const podmienka: PodmienkaStavu = prva ? { dlazdica: prva.id } : { krok: ina.definicia.kroky[0]?.id ?? 'krok' }
  return { ...o, zKonfiguratora: { modul: ina.kod, podmienka } }
}

/** Odporúčanie „Čo pridá“: iba zapne dlaždicu (bez výskytu), alebo výskyt s voľbami a miestom (dlaždica = odporúčaná). */
export function nastavVyskytOdporucania(o: Odporucanie, sVyskytom: boolean): Odporucanie {
  if (!sVyskytom) return bezPoli(o, 'vyskyt')
  return { ...o, vyskyt: o.vyskyt?.dlazdica === o.dlazdica ? o.vyskyt : { dlazdica: o.dlazdica, miestnosti: null, parametre: {}, mnozstvo: null } }
}

/** Odporúčaná dlaždica sa zmenila – výskyt (ak je) ide za ňou s predvolenými voľbami. */
export function zmenDlazdicuOdporucania(o: Odporucanie, dlazdica: Id): Odporucanie {
  return { ...o, dlazdica, ...(o.vyskyt ? { vyskyt: { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null } } : {}) }
}

/** Text tlačidla odporúčania (prázdne = „Pridať“ – pole sa nezapíše). */
export function nastavTlacidlo(o: Odporucanie, text: string): Odporucanie {
  return text.trim() === '' ? bezPoli(o, 'tlacidlo') : { ...o, tlacidlo: text.slice(0, 40) }
}

// ---------------------------------------------------------------------------------------------------------------
// Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6): mriežka a zvyčajné počty kroku, deliteľ a „riadky,
// ktoré vzniknú“ pri pravidle kusov so značkou, značky riadku, „Pridá aj“ pri odporúčaní, výskyt štartu „podľa
// zvyčajných počtov“ a „Pridať iba keď …“
// ---------------------------------------------------------------------------------------------------------------

/** Veci kroku (zdroj „Kusy po miestnostiach“) – stĺpce mriežky aj matice zvyčajných počtov (v poradí kroku). */
export function veciMriezky(krok: Pick<Krok, 'dlazdice'>): Dlazdica[] {
  return krok.dlazdice.filter((dl) => dl.mnozstvo.druh === 'kusyVMiestnostiach')
}

/** Krok s novými dlaždicami (veci sa menia v mieste, ostatné dlaždice ostávajú). */
function sVecami(krok: Krok, f: (dl: Dlazdica) => Dlazdica): Krok {
  return { ...krok, dlazdice: krok.dlazdice.map((dl) => (dl.mnozstvo.druh === 'kusyVMiestnostiach' ? f(dl) : dl)) }
}

/** Zobrazenie vecí kroku: dlaždice (pole sa nezapíše) alebo mriežka miestnosti × veci. */
export function nastavZobrazenie(krok: Krok, mriezka: boolean): Krok {
  return mriezka ? { ...krok, zobrazenie: 'mriezka' } : bezPoli(krok, 'zobrazenie')
}

/**
 * Typy miestností matice zvyčajných počtov v poradí riadkov: najprv `poradie` (riadky, ktoré editor ukazuje – aj typ,
 * ktorý zatiaľ nemá číslo v žiadnej veci), potom značky pravidiel vecí kroku, ktoré v ňom nie sú, v poradí prvého
 * výskytu (pravidlá prvej veci, potom ďalších).
 */
export function typyZvycajnych(krok: Pick<Krok, 'dlazdice'>, poradie: readonly string[] = []): string[] {
  const out: string[] = []
  for (const z of poradie) if (!out.includes(z)) out.push(z)
  for (const dl of veciMriezky(krok)) for (const p of dl.zvycajne?.pravidla ?? []) if (!out.includes(p.znacka)) out.push(p.znacka)
  return out
}

/** Bunka matice: počet veci pri type miestnosti (`typ` null = „Iná miestnosť“); null = prázdna (platí ďalší typ). */
export function bunkaZvycajnych(dl: Pick<Dlazdica, 'zvycajne'>, typ: string | null): Cislo | null {
  if (!dl.zvycajne) return null
  if (typ === null) return dl.zvycajne.inak
  return dl.zvycajne.pravidla.find((p) => p.znacka === typ)?.pocet ?? null
}

/**
 * Zmena bunky matice zvyčajných počtov (počet celý 0 – 99 v kanonickom tvare; null = prázdna bunka):
 * - typ miestnosti: číslo vloží / zmení pravidlo veci na mieste podľa poradia typov `poradie` (vec bez zvyčajných
 *   počtov ich dostane, „Iná miestnosť“ 0); prázdna bunka pravidlo odoberie – pre ten typ platí ďalší, ktorý miestnosť má;
 * - „Iná miestnosť“ (`typ` null): číslo zmení `inak`; prázdna pri veci bez pravidiel zvyčajné počty veci zruší (vec sa
 *   nevypĺňa), pri veci s pravidlami sa nemení (formulár povie „Doplňte číslo“).
 */
export function nastavBunkuZvycajnych(krok: Krok, vec: Id, typ: string | null, pocet: Cislo | null, poradie: readonly string[]): Krok {
  return sVecami(krok, (dl) => {
    if (dl.id !== vec) return dl
    const z = dl.zvycajne
    if (typ === null) {
      if (pocet !== null) return { ...dl, zvycajne: { pravidla: z?.pravidla ?? [], inak: pocet } }
      return z && z.pravidla.length === 0 ? bezPoli(dl, 'zvycajne') : dl
    }
    const ine = (z?.pravidla ?? []).filter((p) => p.znacka !== typ)
    if (pocet === null) return z ? { ...dl, zvycajne: { ...z, pravidla: ine } } : dl
    const index = (x: string) => {
      const i = poradie.indexOf(x)
      return i < 0 ? Number.MAX_SAFE_INTEGER : i
    }
    const kam = ine.findIndex((p) => index(p.znacka) > index(typ))
    const pravidla = kam < 0 ? [...ine, { znacka: typ, pocet }] : [...ine.slice(0, kam), { znacka: typ, pocet }, ...ine.slice(kam)]
    return { ...dl, zvycajne: { pravidla, inak: z?.inak ?? '0' } }
  })
}

/** Nový typ miestnosti: každá vec so zvyčajnými počtami dostane pravidlo s počtom „Iná miestnosť“ (na konci poradia). */
export function pridajTypZvycajnych(krok: Krok, typ: string): Krok {
  return sVecami(krok, (dl) => {
    const z = dl.zvycajne
    if (!z || z.pravidla.some((p) => p.znacka === typ)) return dl
    return { ...dl, zvycajne: { ...z, pravidla: [...z.pravidla, { znacka: typ, pocet: z.inak }] } }
  })
}

/** Odoberie typ miestnosti zo zvyčajných počtov všetkých vecí kroku (miestnosť toho typu sa riadi ďalším typom). */
export function odoberTypZvycajnych(krok: Krok, typ: string): Krok {
  return sVecami(krok, (dl) => (dl.zvycajne ? { ...dl, zvycajne: { ...dl.zvycajne, pravidla: dl.zvycajne.pravidla.filter((p) => p.znacka !== typ) } } : dl))
}

/**
 * Posun typu miestnosti vyššie / nižšie – poradie platí pre všetky veci kroku naraz (pravidlá každej veci sa zoradia
 * podľa nového poradia typov). Vráti krok a nové poradie riadkov; mimo okraja null.
 */
export function posunTypZvycajnych(krok: Krok, typ: string, smer: -1 | 1, poradie: readonly string[] = []): { krok: Krok; poradie: string[] } | null {
  const typy = typyZvycajnych(krok, poradie)
  const nove = posunVZozname(typy, typy.indexOf(typ), smer)
  if (!nove) return null
  const k = sVecami(krok, (dl) => (dl.zvycajne ? { ...dl, zvycajne: { ...dl.zvycajne, pravidla: [...dl.zvycajne.pravidla].sort((a, b) => nove.indexOf(a.znacka) - nove.indexOf(b.znacka)) } } : dl))
  return { krok: k, poradie: nove }
}

/** „Ako sa to volá“ veci (1 zásuvka / 2 zásuvky / 5 zásuviek); všetky tri prázdne = pole preč (kus / kusy / kusov). */
export function nastavTvaryVeci(dl: Dlazdica, tvary: readonly [string, string, string]): Dlazdica {
  if (tvary.every((t) => t.trim() === '')) return bezPoli(dl, 'tvary')
  return { ...dl, tvary: [tvary[0], tvary[1], tvary[2]] }
}

type PravidloKusov = Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>

/** Deliteľ pravidla kusov so značkou („Jeden na každých [4]“); null = pole preč – počet je rovnaký ako kusov. */
export function nastavDelitel(p: PravidloKusov, delitel: Cislo | null): PravidloKusov {
  return delitel === null ? bezPoli(p, 'delitel') : { ...p, delitel }
}

/** „Rátať kusy vecí“ (pole preč) / „Rátať riadky, ktoré vzniknú“ (`zRiadkov`). */
export function nastavZRiadkov(p: PravidloKusov, zRiadkov: boolean): PravidloKusov {
  return zRiadkov ? { ...p, zRiadkov: true } : bezPoli(p, 'zRiadkov')
}

/** Značky riadku súčasti (krabica, kabel); prázdne = pole preč. */
export function nastavZnackyRiadku(s: Sucast, znacky: readonly string[]): Sucast {
  return znacky.length > 0 ? { ...s, znacky: [...znacky] } : bezPoli(s, 'znacky')
}

/** Značky riadkov, ktoré niečo ráta: pravidlá „riadky, ktoré vzniknú“ a súhrny riadkov krokov (návrhy pri súčasti). */
export function znackyRiadkovDefinicie(def: DefiniciaKonfiguratora): string[] {
  const out = new Set<string>()
  for (const k of def.kroky) {
    if (k.suhrnRiadkov) out.add(k.suhrnRiadkov.znacka)
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      for (const s of dl.sucasti) {
        if (s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.zRiadkov) out.add(s.mnozstvo.znacka)
        if (dl.mnozstvo.druh !== 'zPrace') for (const z of s.znacky ?? []) out.add(z)
      }
    }
  }
  return [...out].sort()
}

/** Niečo v definícii ráta riadky so značkou (pravidlo „riadky, ktoré vzniknú“ alebo súhrn riadkov kroku). */
export function rataZnackyRiadkov(def: DefiniciaKonfiguratora): boolean {
  return def.kroky.some(
    (k) => k.suhrnRiadkov !== undefined || [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((dl) => dl.sucasti.some((s) => s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.zRiadkov === true)),
  )
}

/**
 * Súčasti so značkou riadku (mimo materiálu k práci) po názve s dlaždicami, kde sú: „Krabica (Zásuvky, Vypínače,
 * Internet)“ – rozpis, čo ráta pravidlo „riadky, ktoré vzniknú“.
 */
export function sucastiSoZnackouRiadku(def: DefiniciaKonfiguratora, znacka: string): string[] {
  const podlaNazvu = new Map<string, string[]>()
  for (const k of def.kroky) {
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      if (dl.mnozstvo.druh === 'zPrace') continue
      for (const s of dl.sucasti) if (s.znacky?.includes(znacka)) podlaNazvu.set(s.nazov, [...(podlaNazvu.get(s.nazov) ?? []), dl.nazov])
    }
  }
  return [...podlaNazvu].map(([nazov, dlazdice]) => `${nazov} (${dlazdice.join(', ')})`)
}

/** Súhrn riadkov pod krokom („Káble sa rátajú samy“) – zapnúť s predvolenými textami alebo vypnúť. */
export function nastavSuhrnRiadkov(krok: Krok, zapnuty: boolean, znacka = 'kabel'): Krok {
  if (!zapnuty) return bezPoli(krok, 'suhrnRiadkov')
  return { ...krok, suhrnRiadkov: krok.suhrnRiadkov ?? { znacka, nadpis: 'Rátajú sa samy', veta: '' } }
}

/** „Pridá aj“ pri odporúčaní: ďalšia dlaždica toho istého kliku (prvá, ktorú odporúčanie ešte nepridáva). */
export function pridajAj(o: Odporucanie, dlazdice: readonly Pick<Dlazdica, 'id'>[]): Odporucanie {
  const ma = new Set([o.dlazdica, ...(o.aj ?? []).map((x) => x.dlazdica)])
  const dalsia = dlazdice.find((d) => !ma.has(d.id))
  if (!dalsia) return o
  return { ...o, aj: [...(o.aj ?? []), { dlazdica: dalsia.id, miestnosti: null, parametre: {}, mnozstvo: null }] }
}

/** Zmena dlaždice „Pridá aj“ (výskyt s predvolenými voľbami); `null` = odobrať. Prázdny zoznam = pole preč. */
export function zmenAj(o: Odporucanie, i: number, dlazdica: Id | null): Odporucanie {
  const aj = (o.aj ?? []).flatMap((x, j) => (j !== i ? [x] : dlazdica === null ? [] : [{ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null }]))
  return aj.length > 0 ? { ...o, aj } : bezPoli(o, 'aj')
}

/** Výskyt štartu: „Pridať iba keď …“ – podmienka nad voľbami po ostatných výskytoch štartu; null = vždy. */
export function nastavAkVyskytu(vs: VyskytStartu, ak: PodmienkaStavu | null): VyskytStartu {
  return ak === null ? bezPoli(vs, 'ak') : { ...vs, ak }
}

/** „Veta, keď štart nemá kam“ (prázdne = pole preč – „Najprv pridajte …“). */
export function nastavBezMiesta(r: RychlyStart, veta: string): RychlyStart {
  return veta.trim() === '' ? bezPoli(r, 'bezMiesta') : { ...r, bezMiesta: veta.slice(0, 120) }
}

// ---------------------------------------------------------------------------------------------------------------
// Podlaha (docs/KONFIGURATOR-PODLAHA.md §6.2): pravidlo „Počet z množstva“ s rezervou a dĺžkou kusu, plocha dlaždíc so
// značkou (m² v balení), odvodené množstvo, návrhy „Naraz:“, prepojenie na iný konfigurátor, vety v bloku, „Kde“
// výskytu štartu „ako v prepojení“
// ---------------------------------------------------------------------------------------------------------------

type PravidloHlavne = Extract<PravidloSucasti, { druh: 'hlavne' }>

/**
 * „Počet z množstva“: rezerva v % (null = pole preč), dĺžka kusu („jeden kus na [2,4] m“, null = preč) a text pred
 * dĺžkou („lišta má“; prázdne = preč). Bez dĺžky text nemá zmysel – zmizne s ňou.
 */
export function nastavHlavne(p: PravidloHlavne, x: { rezerva?: Cislo | null; delitel?: Cislo | null; textDelitela?: string | null }): PravidloHlavne {
  let out: PravidloHlavne = { ...p }
  if (x.rezerva !== undefined) out = x.rezerva === null ? bezPoli(out, 'rezerva') : { ...out, rezerva: x.rezerva }
  if (x.delitel !== undefined) out = x.delitel === null ? bezPoli(out, 'delitel', 'textDelitela') : { ...out, delitel: x.delitel }
  if (x.textDelitela !== undefined) {
    // pri písaní sa neorezáva (medzera medzi slovami by zmizla) – prázdny text = pole preč
    const t = x.textDelitela ?? ''
    out = t.trim() === '' || out.delitel === undefined ? bezPoli(out, 'textDelitela') : { ...out, textDelitela: t.slice(0, 60) }
  }
  return out
}

/**
 * Pravidlo „Počet dlaždíc so značkou“ nad plochou (podložka): text pred číslom („jedno vystačí na“), „Iba pri voľbe …“
 * (`ak`, null = všetky) a text pri ostatných („má podložku v sebe“). Prázdny text = pole preč.
 */
export function nastavPlochuDlazdic(p: PravidloKusov, x: { textDelitela?: string | null; ak?: PodmienkaVyskytu | null; textMimo?: string | null }): PravidloKusov {
  let out: PravidloKusov = { ...p }
  // pri písaní sa neorezáva (medzera medzi slovami by zmizla) – prázdny text = pole preč
  const text = (t: string | null | undefined, max: number) => (t?.trim() ? t.slice(0, max) : null)
  if (x.textDelitela !== undefined) {
    const t = text(x.textDelitela, 60)
    out = t === null ? bezPoli(out, 'textDelitela') : { ...out, textDelitela: t }
  }
  if (x.ak !== undefined) out = x.ak === null ? bezPoli(out, 'ak', 'textMimo') : { ...out, ak: x.ak }
  if (x.textMimo !== undefined) {
    const t = text(x.textMimo, 80)
    out = t === null || out.ak === undefined ? bezPoli(out, 'textMimo') : { ...out, textMimo: t }
  }
  return out
}

type ZdrojOdvodeny = Extract<ZdrojMnozstva, { druh: 'odvodene' }>

/**
 * Odvodené množstvo: veličina (obvod / obvod bez dverí / počet miestností); „o koľko menej“ a vety návrhu patria iba
 * k počtu miestností – pri inej veličine zmiznú.
 */
export function nastavOdvodene(m: ZdrojOdvodeny, x: { velicina?: ZdrojOdvodeny['velicina']; menej?: Cislo | null; popis?: string | null; popisJedna?: string | null }): ZdrojOdvodeny {
  let out: ZdrojOdvodeny = { ...m, ...(x.velicina ? { velicina: x.velicina } : {}) }
  if (out.velicina !== 'pocetMiestnosti') return bezPoli(out, 'menej', 'popis', 'popisJedna')
  if (x.menej !== undefined) out = x.menej === null || x.menej === '0' ? bezPoli(out, 'menej') : { ...out, menej: x.menej }
  for (const k of ['popis', 'popisJedna'] as const) {
    const t = x[k]
    if (t === undefined) continue
    out = t === null || t.trim() === '' ? bezPoli(out, k) : { ...out, [k]: t.slice(0, 160) }
  }
  return out
}

/** Nový návrh „Naraz:“: izby (so značkou izba okrem mokrých a kuchyne), ak také značky šablóna pozná, inak všetky. */
export function novyNavrhMiestnosti(dl: Pick<Dlazdica, 'navrhyMiestnosti'>, znacky: readonly string[]): NavrhMiestnosti {
  const ids = (dl.navrhyMiestnosti ?? []).map((n) => n.id)
  const vyber: VyberMiestnosti = znacky.includes('izba')
    ? { druh: 'soZnackou', znacky: ['izba'], ...(znacky.includes('mokra') ? { okrem: ['mokra', ...(znacky.includes('kuchyna') ? ['kuchyna'] : [])] } : {}) }
    : { druh: 'vsetky' }
  const text = vyber.druh === 'soZnackou' ? 'Izby' : 'Všetky miestnosti'
  return { id: idZNazvu(text, ids, 'n'), text, vyber }
}

/** Návrhy „Naraz:“ dlaždice (prázdny zoznam = pole preč). */
export function nastavNavrhy(dl: Dlazdica, navrhy: readonly NavrhMiestnosti[]): Dlazdica {
  return navrhy.length > 0 ? { ...dl, navrhyMiestnosti: [...navrhy] } : bezPoli(dl, 'navrhyMiestnosti')
}

/** Výber miestností so „okrem“ (prázdne = pole preč); iné druhy výberu ho nemajú. */
export function nastavOkrem(v: VyberMiestnosti, okrem: readonly string[]): VyberMiestnosti {
  if (v.druh !== 'soZnackou') return v
  return okrem.length > 0 ? { ...v, okrem: [...okrem] } : bezPoli(v, 'okrem')
}

/** Dlaždica iného konfigurátora, z ktorej sa dá navrhovať (množstvo z miestností a parameter s voľbami). */
export function dlazdicePrepojenia(ina: DefiniciaKonfiguratora): { dlazdica: Dlazdica; parametre: ParameterSVolbami[] }[] {
  const out: { dlazdica: Dlazdica; parametre: ParameterSVolbami[] }[] = []
  for (const k of ina.kroky) {
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      const parametre = dl.parametre.filter((p): p is ParameterSVolbami => 'volby' in p && p.volby.length > 0)
      if (dl.mnozstvo.druh === 'miestnosti' && parametre.length > 0) out.push({ dlazdica: dl, parametre })
    }
  }
  return out
}

/**
 * Mapovanie volieb tam → voľby tu podľa názvu (krátky názov alebo prvé slovo – „Laminát“ → „Laminát HOME Classic“,
 * „Vinyl“ → „Vinyl SPC, klik“); bez zhody voľba tam ostane nenavrhovaná (Admin ju vyberie v tabuľke).
 */
export function mapovaniePodlaNazvu(tam: readonly { id: Id; nazov: string; kratko: string | null }[], tu: readonly { id: Id; nazov: string; kratko: string | null }[]): Record<Id, Id> {
  const slovo = (x: { nazov: string; kratko: string | null }) => norm((x.kratko ?? x.nazov).split(/[\s,]+/)[0] ?? '')
  const out: Record<Id, Id> = {}
  for (const a of tam) {
    const s = slovo(a)
    const b = s.length >= 3 ? tu.find((x) => slovo(x).startsWith(s.slice(0, 4)) || norm(x.nazov).startsWith(s)) : undefined
    if (b) out[a.id] = b.id
  }
  return out
}

/**
 * Nové prepojenie dlaždice na iný konfigurátor: prvá dlaždica tam s množstvom z miestností a parametrom s voľbami
 * (najprv plávajúca podlaha – názov s „podlah“), parameter tu = parameter kariet alebo prvý cenový, mapovanie podľa
 * názvov, „iné“ sa nenavrhujú; veta a tlačidlo ľudsky. Iný konfigurátor bez takej dlaždice = null.
 */
export function novePrepojenie(dl: Pick<Dlazdica, 'parametre' | 'kartyVolieb'>, ina: { kod: string; nazov: string; definicia: DefiniciaKonfiguratora }): Prepojenie | null {
  const moznosti = dlazdicePrepojenia(ina.definicia)
  const prva = moznosti.find((x) => norm(x.dlazdica.nazov).includes('podlah')) ?? moznosti[0]
  const tu = dl.parametre.find((p) => p.id === dl.kartyVolieb?.parameter) ?? dl.parametre.find((p) => p.typ === 'cena')
  if (!prva || !tu || !('volby' in tu)) return null
  const podla = prva.parametre[0] as ParameterSVolbami
  return {
    modul: ina.kod,
    dlazdica: prva.dlazdica.id,
    podla: podla.id,
    parameter: tu.id,
    volby: mapovaniePodlaNazvu(podla.volby, tu.volby),
    inak: null,
    veta: `V konfigurátore ${ina.nazov} sa robí ${prva.dlazdica.nazov.toLowerCase()}`.slice(0, 200),
    tlacidlo: '{volby} do tých istých miestností',
  }
}

/** Mapovanie jednej voľby tam: voľba tu alebo null (nenavrhovať). */
export function nastavMapovanie(pr: Prepojenie, tam: Id, tu: Id | null): Prepojenie {
  const volby = { ...pr.volby }
  if (tu === null) delete volby[tam]
  else volby[tam] = tu
  return { ...pr, volby }
}

/**
 * Iná dlaždica alebo parameter tam: mapovanie sa prepočíta podľa názvov nových volieb (staré id tam by už nesedeli).
 */
export function zmenZdrojPrepojenia(pr: Prepojenie, dl: Pick<Dlazdica, 'parametre'>, ina: DefiniciaKonfiguratora, dlazdica: Id, podla?: Id): Prepojenie {
  const m = dlazdicePrepojenia(ina).find((x) => x.dlazdica.id === dlazdica)
  const p = m ? (m.parametre.find((x) => x.id === podla) ?? m.parametre[0]) : undefined
  const tu = dl.parametre.find((x) => x.id === pr.parameter)
  return { ...pr, dlazdica, podla: p?.id ?? pr.podla, volby: p && tu && 'volby' in tu ? mapovaniePodlaNazvu(p.volby, tu.volby) : {} }
}

/** Vety v bloku výskytu (prázdny zoznam = pole preč). */
export function nastavPoznamky(dl: Dlazdica, poznamky: readonly PoznamkaVyskytu[]): Dlazdica {
  return poznamky.length > 0 ? { ...dl, poznamky: [...poznamky] } : bezPoli(dl, 'poznamky')
}

/** Nová veta v bloku: pri prvej voľbe parametra kariet (inak prvého parametra s voľbami), vždy. */
export function novaPoznamka(dl: Pick<Dlazdica, 'parametre' | 'kartyVolieb'>): PoznamkaVyskytu | null {
  const p = dl.parametre.find((x) => x.id === dl.kartyVolieb?.parameter) ?? dl.parametre.find((x): x is ParameterSVolbami => 'volby' in x)
  if (!p || !('volby' in p) || !p.volby[0]) return null
  return { ak: { parameter: p.id, je: [p.volby[0].id] }, text: 'Napíšte vetu, ktorú rozpočtár uvidí v bloku.' }
}

/** „Ukázať, kým nie je pridaná …“ (`kym: { nie: { dlazdica } }`); null = vždy. */
export function nastavKym(p: PoznamkaVyskytu, dlazdica: Id | null): PoznamkaVyskytu {
  return dlazdica === null ? bezPoli(p, 'kym') : { ...p, kym: { nie: { dlazdica } } }
}

/** Jednoduchá podmienka „kým nie je pridaná dlaždica X“ – id dlaždice; iný tvar (null) editor ukáže vetou. */
export function kymNiePridana(p: Pick<PoznamkaVyskytu, 'kym'>): Id | null | undefined {
  if (p.kym === undefined) return undefined
  const k = p.kym
  return 'nie' in k && 'dlazdica' in k.nie && k.nie.ak === undefined && k.nie.sMiestnostou === undefined ? k.nie.dlazdica : null
}

/**
 * „Kde“ výskytu štartu pri dlaždici z miestností (05): ako pri dlaždici (predvolené miestnosti), vybrané miestnosti,
 * alebo ako v prepojení (miestnosti a voľba z iného konfigurátora – `podlaPrepojenia`).
 */
export type KdeMiestnosti = 'predvolene' | 'vybrane' | 'prepojenie'

export function kdeMiestnostiStartu(vs: Pick<VyskytStartu, 'miestnosti' | 'podlaPrepojenia'>): KdeMiestnosti {
  if (vs.podlaPrepojenia === true) return 'prepojenie'
  return vs.miestnosti === null ? 'predvolene' : 'vybrane'
}

/** Zmena „Kde“ výskytu z miestností; „ako v prepojení“ berie voľbu z prepojenia – voľba parametra prepojenia zmizne. */
export function zmenKdeMiestnosti(vs: VyskytStartu, kde: KdeMiestnosti, dl: Pick<Dlazdica, 'prepojenie'>, navrhy: readonly string[]): VyskytStartu {
  const bez = bezPoli(vs, 'podlaPrepojenia')
  if (kde === 'predvolene') return { ...bez, miestnosti: null }
  if (kde === 'vybrane') return { ...bez, miestnosti: vs.miestnosti ?? (navrhy.includes('izba') ? { druh: 'soZnackou', znacky: ['izba'] } : { druh: 'vsetky' }) }
  const parametre = { ...vs.parametre }
  if (dl.prepojenie?.parameter !== undefined) delete parametre[dl.prepojenie.parameter]
  return { ...bez, miestnosti: null, parametre, podlaPrepojenia: true }
}
