/**
 * Dátové typy pre nástroj Diktátor (Termínovanie projektov – odkukaný z Terminátora a prispôsobený pre MacGyver):
 * - Spätný aj dopredný výpočet termínov (`backward` / `forward`),
 * - Pracovné dni + slovenské sviatky alebo kalendárne dni (`workdays` / `calendar`),
 * - Plná PDM/DAG nadväznosť krokov (`start`, `after`, `parallel_start`, `parallel_end` + `posunDni`),
 * - Konfigurovateľné číslovanie projektov podľa firmy, šablóny krokov, zodpovedné osoby a úlohy (tasky).
 * Čistý modul bez DB a bez DOM.
 */

export type SmerDiktatora = 'backward' | 'forward'
export type RezimDniDiktatora = 'workdays' | 'calendar'
export type TypNadvaznostiDiktatora = 'start' | 'after' | 'parallel_start' | 'parallel_end'
export type StavKrokuDiktatora = 'otvorena' | 'splnena' | 'nesplnena' | 'zrusena'

export type PredvolbaCislovaniaDiktatora =
  | 'year_seq'
  | 'seq_year'
  | 'short_compact'
  | 'prefix_year_seq'
  | 'prefix_short_seq'
  | 'prefix_seq'
  | 'custom'

export type FarbaKrokuId = 'blue' | 'amber' | 'violet' | 'emerald' | 'rose' | 'cyan' | 'orange' | 'lime'

export type FarbaKrokuMeta = {
  id: FarbaKrokuId
  nazov: string
  bg: string
  text: string
  border: string
  solid: string
}

/** 8 čistých Apple-vyvážených farebných tónov krokov (zhodné s Diktátorom v Terminátorovi). */
export const FARBY_KROKOV_DIKTATORA: readonly FarbaKrokuMeta[] = [
  { id: 'blue', nazov: 'Modrá', bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD', solid: '#2563EB' },
  { id: 'amber', nazov: 'Jantárová', bg: '#FEF3C7', text: '#92400E', border: '#FCD34D', solid: '#D97706' },
  { id: 'violet', nazov: 'Fialová', bg: '#EDE9FE', text: '#5B21B6', border: '#C4B5FD', solid: '#7C3AED' },
  { id: 'emerald', nazov: 'Smaragdová', bg: '#DCFCE7', text: '#166534', border: '#86EFAC', solid: '#16A34A' },
  { id: 'rose', nazov: 'Ciklaménová', bg: '#FCE7F3', text: '#9D174D', border: '#F9A8D4', solid: '#DB2777' },
  { id: 'cyan', nazov: 'Tyrkysová', bg: '#CFFAFE', text: '#155E75', border: '#67E8F9', solid: '#0891B2' },
  { id: 'orange', nazov: 'Tehlová', bg: '#FFEDD5', text: '#9A3412', border: '#FDBA74', solid: '#EA580C' },
  { id: 'lime', nazov: 'Limetková', bg: '#ECFCCB', text: '#3F6212', border: '#BEF264', solid: '#65A30D' },
] as const

const PLATNE_FARBY = new Set<string>(FARBY_KROKOV_DIKTATORA.map((c) => c.id))

export function farbaKrokuMeta(farbaId?: string | null, fallbackIndex = 0): FarbaKrokuMeta {
  if (farbaId && PLATNE_FARBY.has(farbaId)) {
    const najdena = FARBY_KROKOV_DIKTATORA.find((c) => c.id === farbaId)
    if (najdena) return najdena
  }
  return FARBY_KROKOV_DIKTATORA[Math.abs(fallbackIndex) % FARBY_KROKOV_DIKTATORA.length] as FarbaKrokuMeta
}

export const PREDVOLENY_VZOR_KALENDARA = '[{{cislo}}] {{osoba}} · {{krok}} ({{projekt}})'
export const PREDVOLENY_VZOR_ULOHY = '[{{cislo}}] {{projekt}} — {{krok}}'

export const MESIACE_DIKTATORA_NOMINATIV = [
  'Január',
  'Február',
  'Marec',
  'Apríl',
  'Máj',
  'Jún',
  'Júl',
  'August',
  'September',
  'Október',
  'November',
  'December',
] as const

export const MESIACE_DIKTATORA_KRATKE = [
  'jan',
  'feb',
  'mar',
  'apr',
  'máj',
  'jún',
  'júl',
  'aug',
  'sep',
  'okt',
  'nov',
  'dec',
] as const

/** Osoba priraditeľná ku kroku Diktátora (aktívny používateľ MacGyvera alebo externý spolupracovník z číselníka). */
export type OsobaDiktatora = {
  id: string
  meno: string
  email: string
  funkcia: string
  externe?: boolean
}

/** Firma dostupná pre Diktátor (z tabuľky `firma` v MacGyverovi). */
export type FirmaDiktatora = {
  id: string
  nazov: string
  predponaCisla: string
  aktivna: boolean
  predvolena: boolean
}

/** Stručný záznam zákazky MacGyvera na prepojenie a 1-klik import do Diktátora. */
export type ZakazkaPreDiktator = {
  id: string
  cislo: string
  nazov: string
  firmaId: string
  stav: string
  maHarmonogram: boolean
}

/** Konfigurácia číslovania projektov pre jednu firmu. */
export type CislovanieFirmyDiktator = {
  predvolba: PredvolbaCislovaniaDiktatora
  prefix: string
  sufix: string
  formatRoka: '4' | '2' | 'none'
  poziciaRoka: 'before' | 'after'
  oddelovacPrefix: string
  oddelovacRokCislo: string
  pocetNul: 1 | 2 | 3 | 4
  rokSerie: number
  dalsieCislo: number
  nulovatRocne: boolean
  povolitRucnyPrepis: boolean
  pouzitVlastnuMasku: boolean
  maska: string
}

/** Predvolený krok v šablóne firmy. */
export type SablonaKrokuDiktatora = {
  id: string
  nazov: string
  popis: string
  trvanieDni: number
  posunDni: number
  rezimNadvaznosti: TypNadvaznostiDiktatora
  predchodcoviaIds: string[]
  farbaId: FarbaKrokuId
  predvolenaOsobaId: string
  predvolenaOsobaMeno?: string
  predvolenaOsobaEmail?: string
  doKalendara: boolean
  doUloh: boolean
}

/** Predvolená šablóna krokov a pravidiel výpočtu pre jednu firmu. */
export type SablonaFirmyDiktator = {
  firmaId: string
  smer: SmerDiktatora
  rezimDni: RezimDniDiktatora
  vzorKalendara: string
  vzorUlohy: string
  autoKalendar: boolean
  autoUlohy: boolean
  kroky: SablonaKrokuDiktatora[]
}

/** Jeden krok v konkrétnom projekte Diktátora. */
export type KrokProjektuDiktatora = {
  id: string
  sablonaKrokId?: string
  nazov: string
  popis: string
  trvanieDni: number
  posunDni: number
  rezimNadvaznosti: TypNadvaznostiDiktatora
  predchodcoviaIds: string[]
  farbaId: FarbaKrokuId
  osobaId: string
  osobaMeno?: string
  osobaEmail?: string
  doKalendara: boolean
  doUloh: boolean
  stav: StavKrokuDiktatora
  poznamkaStavu: string
  dokonceneKedy?: string
}

/** Uložený projekt v Diktátorovi (riadok tabuľky `diktator_projekt`). */
export type ProjektDiktatora = {
  id: string
  firmaId: string
  zakazkaId?: string | null
  cislo: string
  nazov: string
  /** Cieľový termín ukončenia (`YYYY-MM-DD`, kotva pri spätnom výpočte). */
  terminIso: string
  /** Dátum štartu (`YYYY-MM-DD`, kotva pri doprednom výpočte). */
  startIso: string
  smerOverride?: SmerDiktatora
  rezimDniOverride?: RezimDniDiktatora
  poznamka: string
  archivovany: boolean
  kroky: KrokProjektuDiktatora[]
  vytvorilId: string
  vytvorilMeno: string
  vytvorene: string
  zmenene: string
}

/** Konfigurácia Diktátora uložená v `nastavenia.diktator_nastavenia` jsonb. */
export type NastaveniaDiktatora = {
  /** ID firiem, pre ktoré je Diktátor zapnutý (null/chýba pri prvom štarte = všetky aktívne firmy). */
  zapnuteFirmyIds: string[] | null
  cislovaniePodlaFirmy: Record<string, CislovanieFirmyDiktator>
  sablonyPodlaFirmy: Record<string, SablonaFirmyDiktator>
  /** Externí spolupracovníci (stavbyvedúci, stolári, projektanti bez prihlasovacieho účtu). */
  externeOsoby: OsobaDiktatora[]
}

/** Vypočítaný krok projektu s dátumami, kritickou cestou, rezervou a vyriešenou osobou. */
export type VypocitanyKrokDiktatora = KrokProjektuDiktatora & {
  poradie: number
  normStart: number
  normKoniecExcl: number
  startIso: string
  koniecIso: string
  aktivneDni: string[]
  rezervaDni: number
  jeKriticky: boolean
  farbaMeta: FarbaKrokuMeta
  vyriesenaOsoba: OsobaDiktatora | null
  vyriesenaOsobaMeno: string
  vyriesenaOsobaFunkcia: string
  vyriesenaOsobaEmail: string
  predvolenaOsobaMeno?: string
  zmenenaOsobaOprotiSablone: boolean
  stitokKalendara: string
  nazovUlohy: string
  jePoTermine: boolean
  cakaNaPredchodcu: boolean
}

/** Kompletný výsledok výpočtu projektu v Diktátorovi. */
export type VypocetDiktatora = {
  smer: SmerDiktatora
  rezimDni: RezimDniDiktatora
  vypocitaneKroky: VypocitanyKrokDiktatora[]
  projektStartIso: string
  projektKoniecIso: string
  celkovoDni: number
  sucetSekvencnychDni: number
  usporaParalelneDni: number
  rezervaPredStartomDni: number
  jeOneskorenyStart: boolean
  sviatkyVRozsahu: Array<{ iso: string; nazov: string }>
  upozornenieCyklu: string | null
  poznamkaUkotvenia: string | null
}

/** Jedna položka pre viacprojektový plynulý kalendár. */
export type PolozkaKalendaraDiktatora = {
  id: string
  projektId: string
  firmaId: string
  cisloProjektu: string
  nazovProjektu: string
  krokId: string
  poradieKroku: number
  nazovKroku: string
  osobaMeno: string
  startIso: string
  koniecIso: string
  aktivneDni: string[]
  farbaMeta: FarbaKrokuMeta
  stav: StavKrokuDiktatora
}
