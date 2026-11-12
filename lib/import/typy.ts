/**
 * Typy importéra Excelu (ROZPOCET_VZOR*.xlsx a ľubovoľný zošit v rovnakej štruktúre).
 */
import type { Cislo, Rozpocet, Skupina, Zavaznost } from '@/lib/kalkulacia'

/** Rola stĺpca hárku (písmeno → pole položky), podľa docs/analyza/excel.md kap. 3. */
export type RolaStlpca =
  | 'cislo'
  | 'predmet'
  | 'mnozstvo'
  | 'mj'
  /** Stavba_materiál E: text = MJ, číslo = množstvo v m2/bm (pripočíta sa k množstvu) */
  | 'mjAleboMnozstvo'
  /** text v tvare 00_00 → výkres, iný text → popis */
  | 'vykresAleboPopis'
  /** podľa hlavičky bloku: „kód produktu“ → kód produktu, inak výkres (Vstavaný nábytok G) */
  | 'vykresAleboKod'
  | 'vykres'
  | 'popis'
  | 'miestnost'
  | 'vyrobca'
  | 'rozmer'
  | 'kodProduktu'
  | 'typ'
  | 'orientacia'
  | 'profesia'
  | 'nakupMj'
  | 'nakupCelkom'
  | 'predajMj'
  | 'predajCelkom'
  | 'dodavatel'
  | 'poznamkaInterna'
  /** poznámka pre klienta (doplnkový stĺpec exportu – lib/export/xlsx) */
  | 'poznamka'
  /** vypočítané stĺpce Excelu (zisk a prirážka riadku) – neimportujú sa */
  | 'ziskRiadku'
  | 'prirazkaRiadku'

export type KonfiguraciaHarku = {
  /** poradie modulu (= číslo v hárku Zhrnutie a v Handoffe) */
  poradie: number
  kod: string
  nazov: string
  /** názov hárku v zošite (hľadá sa presne alebo bez medzier na okrajoch) */
  harok: string
  skupina: Skupina
  /** písmeno stĺpca → rola; povinné roly: predmet, mnozstvo, nakupMj, nakupCelkom, predajMj, predajCelkom */
  stlpce: Record<string, RolaStlpca>
  /** nákup 0 € znamená „bez ceny“ (Stavba_materiál) */
  nulaJeBezCeny?: boolean
  /** sekcie = pomenované hlavičky blokov (Dvere) */
  sekcieZBlokov?: boolean
  /** prirážka modulu natvrdo; inak sa zistí zo vzorcov predaja (najčastejšia prirážka nacenených položiek) */
  prirazka?: Cislo
}

export type KonfiguraciaZhrnutia = {
  harok: string
  /** bunka so sadzbou DPH */
  sadzbaDph: string
  /** od tohto riadka sú v stĺpci B nezaradené texty (upratovanie, dovoz materiálu …) */
  textyOdRiadka: number
}

export type KodProblemu =
  | 'chybaHarok'
  | 'nepouzityHarok'
  | 'chybaHlavicka'
  | 'chybaSuctovyRiadok'
  | 'sadzbaDph'
  | 'chybaPredmet'
  | 'chybaMj'
  | 'textVCiselnomPoli'
  | 'cisloAkoText'
  | 'chybaVBunke'
  | 'vzorecSOdkazom'
  | 'nerozpoznanyVzorec'
  | 'chybaVzorecPredaja'
  | 'nulovaCena'
  | 'prirazkaExcelu'
  | 'prirazkaZParametra'
  | 'odkazNaInyRiadok'
  | 'chybnyVzorecRiadka'
  | 'mimoSuctu'
  | 'mimoSuctuBezCeny'
  | 'dvojitySucet'
  | 'skryteRiadky'
  | 'rozdielRiadku'
  | 'rozdielSuctu'
  | 'nezaradenyText'
  | 'bezTerminu'

export type ProblemImportu = {
  /** názov hárku v zošite; null = celý zošit */
  harok: string | null
  /** adresa bunky („C23“); null = celý hárok */
  bunka: string | null
  zavaznost: Zavaznost
  kod: KodProblemu
  /** slovenský text pre náhľad pred uložením */
  text: string
  polozkaId?: string
}

export type ZdrojPolozky = { harok: string; riadok: number }

export type PrehladHarku = {
  kod: string
  nazov: string
  /** skutočný názov hárku v zošite; null = hárok chýba */
  harok: string | null
  pocetPoloziek: number
  pocetProblemov: number
}

export type VysledokImportu = {
  rozpocet: Rozpocet
  problemy: ProblemImportu[]
  /** id položky → hárok a riadok Excelu */
  zdroj: Record<string, ZdrojPolozky>
  prehlad: PrehladHarku[]
}

export type MoznostiImportu = {
  /** prirážka modulu, ak ju hárok nemá (ANALYZA E3); predvolene „0.2“ */
  predvolenaPrirazka?: Cislo
  /** sadzba DPH, ak chýba v Zhrnutí; predvolene „0.23“ */
  predvolenaSadzbaDph?: Cislo
  konfiguracia?: KonfiguraciaHarku[]
  zhrnutie?: KonfiguraciaZhrnutia
}

/** Id položky z importu: kód modulu a riadok Excelu („stavba-praca-r25“). */
export function idPolozky(kodModulu: string, riadok: number): string {
  return `${kodModulu}-r${riadok}`
}

/** Id sekcie z importu: kód modulu a poradie sekcie od 1 („stavba-praca-s1“). */
export function idSekcie(kodModulu: string, poradie: number): string {
  return `${kodModulu}-s${poradie}`
}
