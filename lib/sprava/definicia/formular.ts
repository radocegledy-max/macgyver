/**
 * Formulár spotreby riadku materiálu k práci (Správa → Dlaždice a voľby → materiál k práci → Riadky materiálu,
 * docs/KONFIGURATOR-MATERIAL.md §7 bod 2): čisté úpravy pravidla `spotreba` podľa polí formulára – na čom sa meria,
 * spotreba alebo „vystačí na“, jednotka a balenie (MJ riadku), variant, násobky. Komponent iba volá tieto funkcie;
 * platnosť celku overí `overDefiniciu`, číslo výsledku jadro (`vypocetSpotreby`).
 */
import type { Cislo } from '@/lib/kalkulacia'
import type { Dlazdica, Id, NasobokSpotreby, ParameterCeny, ParameterSVolbami, PravidloSpotreby, Sucast, ZakladSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import { ZAKLADY_SPOTREBY } from './texty'
import { bezPoli } from './upravy'

/** Riadok so spotrebou z práce (pravidlo `spotreba`). */
export type RiadokSpotreby = Sucast & { mnozstvo: PravidloSpotreby }

/** Jednotky potreby, ktoré formulár navrhne pri písaní (k nim značky z číselníka). */
export const JEDNOTKY_POTREBY = ['kg', 'l', 'm', 'm²', 'ks', 'set'] as const

/** Kód základu pre výber „Počíta sa z“ (`mnozstvo`, `dlzka`, `m:podlaha` …). */
export function kodZakladu(z: ZakladSpotreby): string {
  return z.druh === 'miestnosti' ? `m:${z.velicina}` : z.druh
}

/** Základ z kódu výberu; pri miestnostiach sa zachová výber miestností (značky) predošlého základu. */
export function zakladZKodu(kod: string, predosly: ZakladSpotreby): ZakladSpotreby {
  if (kod === 'mnozstvo' || kod === 'dlzka') return { druh: kod }
  const velicina = kod.slice(2) as Extract<ZakladSpotreby, { druh: 'miestnosti' }>['velicina']
  return { druh: 'miestnosti', velicina, vyber: predosly.druh === 'miestnosti' ? predosly.vyber : null }
}

/**
 * Základy, ktoré práca ponúka: množstvo vždy, dĺžka pri práci „dĺžka × výška“, veličiny miestností pri práci
 * z miestností; aktuálny základ ostane v zozname, aj keď ho práca už nemá (overenie povie prečo).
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
 * (MJ = jednotka). Prvé zapnutie balenia vezme `mj` (inak ponechá MJ riadku, ak sa líši od jednotky, alebo „bal“).
 */
export function zmenBalenie(s: RiadokSpotreby, balenie: Cislo | null, mj?: string): RiadokSpotreby {
  if (balenie === null) return { ...sPravidlom(s, { balenie: null }), mj: s.mnozstvo.jednotka }
  const novaMj = mj ?? (s.mj !== null && s.mj !== s.mnozstvo.jednotka ? s.mj : 'bal')
  return { ...sPravidlom(s, { balenie }), mj: novaMj }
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

/** Nový násobok: pevné číslo („2 strany“) alebo podľa voľby práce (prvý parameter s voľbami, zatiaľ bez čísel). */
export function novyNasobok(druh: NasobokSpotreby['druh'], praca: Pick<Dlazdica, 'parametre'> | null): NasobokSpotreby | null {
  if (druh === 'cislo') return { druh, hodnota: '2', popis: 'strany' }
  const p = parametrePrace(praca)[0]
  return p ? { druh, parameter: p.id, hodnoty: {}, inak: null, jednotka: '' } : null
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
