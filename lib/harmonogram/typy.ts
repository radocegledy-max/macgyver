/**
 * Dátové typy pre Harmonogram prác a dodávok v nadväznostiach (krok 5 zákazky + číselník profesií a šablóna v Správe).
 * Čistý modul bez DB a bez DOM.
 */

/** Typ časovej nadväznosti medzi etapami: FS = Po dokončení predchodcu, SS = Súbežne so začiatkom predchodcu. */
export type TypNadvaznosti = 'FS' | 'SS'

/** Jedna väzba na predchádzajúcu etapu s voliteľným posunom v pracovných dňoch (aj záporným pre prekrytie). */
export type Nadvaznost = {
  predchodcaId: string
  typ: TypNadvaznosti
  /** Posun v pracovných dňoch (0 = hneď, +2 = pauza 2 prac. dni, -1 = prekrytie o 1 prac. deň). */
  posunDni: number
}

/** Profesia v číselníku harmonogramu (napr. STAVBÁRI, ELEKTRIKÁRI, STOLÁRI, TAPETÁRI, MÍĽNIK). */
export type ProfesiaHarmonogramu = {
  kod: string
  nazov: string
  /** Hex farba výplne v kalendári a PDF (napr. `#F41D1D`). */
  farbaPozadia: string
  /** Hex farba písma (napr. `#111111` alebo `#FFFFFF`). */
  farbaTextu: string
  poradie: number
}

/** Jedna etapa v harmonograme konkrétnej zákazky. */
export type EtapaHarmonogramu = {
  id: string
  profesiaKod: string
  nazov: string
  /** Trvanie v pracovných dňoch (celé číslo >= 1). */
  trvanieDni: number
  /** Zoznam predchodcov – etapa začne až po splnení všetkých nadväzností. */
  nadvaznosti: Nadvaznost[]
  /** Voliteľný ručný pevný začiatok `YYYY-MM-DD`; ak je zadaný, prepíše vypočítaný štart z nadväzností. */
  pevnyStart: string | null
  /** Výrobná / dodacia lehota v týždňoch pred začiatkom etapy (slúži na automatický výpočet týždňa zamerania). */
  vyrobnaLehotaTyzdn: number
  /** Voliteľný zdrojový kód konfigurátora 01–18, z ktorého etapa vznikla. */
  modulKod?: string | null
  /** Voliteľná interná poznámka (napr. z ktorých položiek rozpočtu vznikla). */
  poznamka?: string
}

/** Uložený harmonogram jednej zákazky (stĺpec `zakazka.harmonogram` jsonb). */
export type HarmonogramZakazky = {
  /** Dátum prevzatia stavby / začiatku harmonogramu (`YYYY-MM-DD`). */
  datumZaciatku: string
  /** Automaticky preskakovať slovenské štátne sviatky a dni pracovného pokoja. */
  preskakovatSviatky: boolean
  /** Poznámka v hlavičke kalendára a PDF (napr. „Termíny platia, ak je priestor zameraný v 50. kalendárnom týždni 2026“). */
  poznamka: string
  /** Ak je `true`, pri prepočte sa poznámka o týždni zamerania predpočíta podľa najdlhšej výrobnej lehoty. */
  tyzdenZameraniaAuto: boolean
  /** Etapy harmonogramu v zobrazovanom poradí. */
  etapy: EtapaHarmonogramu[]
}

/** Šablónová etapa v Správe → Harmonogram a profesie. */
export type SablonaEtapyHarmonogramu = {
  id: string
  profesiaKod: string
  nazov: string
  trvanieDni: number
  nadvaznosti: Nadvaznost[]
  vyrobnaLehotaTyzdn: number
  /**
   * Kódy modulov 01–18, pri ktorých sa etapa automaticky zapne do harmonogramu.
   * Prázdne pole `[]` znamená povinný míľnik, ktorý je v harmonograme vždy (`PREVZATIE STAVBY`, `ODOVZDANIE DIELA`).
   */
  moduly: string[]
  /** Voliteľné kľúčové slová (bez diakritiky, malé písmená), ktoré sa musia nájsť v položkách daných modulov (napr. `['tapet']`). */
  klucoveSlova?: string[]
  /** Ak je `true`, etapa automaticky nadviaže na všetky ostatné vybrané etapy (používa sa pre záverečný míľnik `ODOVZDANIE DIELA`). */
  cakaNaVsetky?: boolean
}

/** Globálna firemná šablóna harmonogramu (stĺpec `nastavenia.harmonogram_sablona` jsonb). */
export type SablonaHarmonogramu = {
  profesie: ProfesiaHarmonogramu[]
  etapy: SablonaEtapyHarmonogramu[]
}

/** Vypočítaná etapa s presnými pracovnými dátumami a príznakom kritickej cesty. */
export type VypocitanaEtapa = EtapaHarmonogramu & {
  profesia: ProfesiaHarmonogramu
  /** Prvý pracovný deň etapy (`YYYY-MM-DD`). */
  datumOd: string
  /** Posledný pracovný deň etapy (`YYYY-MM-DD`). */
  datumDo: string
  /** Poradové číslo pracovného dňa od začiatku stavby (0-based). */
  denOd: number
  /** Poradové číslo koncového pracovného dňa (0-based, inclusive). */
  denDo: number
  /** Leží na kritickej ceste (posun tejto etapy posunie odovzdanie diela). */
  jeKriticka: boolean
  /** Súčasť detegovaného cyklu v nadväznostiach. */
  vCykle: boolean
}

/** Výsledok výpočtu celého harmonogramu. */
export type VypocetHarmonogramu = {
  etapy: VypocitanaEtapa[]
  /** ID etáp zapojených v cykle nadväzností (prázdne pri validnom grafe). */
  cyklusIds: string[]
  /** Dátum začiatku prvej etapy (`YYYY-MM-DD`). */
  zaciatok: string
  /** Dátum konca poslednej etapy (`YYYY-MM-DD`). */
  koniec: string
  /** Celkový počet pracovných dní od začiatku po koniec (inclusive). */
  celkovoPracovnychDni: number
  /** Celkový počet kalendárnych dní od začiatku po koniec (inclusive). */
  celkovoKalendarnychDni: number
  /** Automaticky vypočítaný najneskorší termín zamerania podľa výrobnej lehoty (ak existuje etapa s `vyrobnaLehotaTyzdn > 0`). */
  zameranie: {
    datum: string
    tyzden: number
    rok: number
    lehotaTyzdn: number
    etapaNazov: string
    poznamka: string
  } | null
}

/** Jeden farebný pruh etapy zobrazený v konkrétnom dni kalendára. */
export type PruhDna = {
  etapaId: string
  profesiaKod: string
  profesiaNazov: string
  nazov: string
  farbaPozadia: string
  farbaTextu: string
  jeMilnik: boolean
  jeZaciatok: boolean
  jeKoniec: boolean
  jeKriticka: boolean
}

/** Jedna bunka v mesačnom kalendári (Pondelok–Nedeľa). */
export type DenKalendara = {
  datum: string
  den: number
  vMesiaci: boolean
  jeVikend: boolean
  sviatokNazov: string | null
  /** Fixné riadky (lanes) v rámci týždňa – `null` zachová plynulé horizontálne zarovnanie viacdňovej etapy. */
  pruhy: (PruhDna | null)[]
}

/** Jeden týždeň (7 dní: Pondelok–Nedeľa) v mesačnom kalendári. */
export type TyzdenKalendara = {
  isoTyzden: number
  dni: DenKalendara[]
  /** Počet zobrazených pruhov (riadkov) v tomto týždni (min 2 kvôli stabilnej výške buniek ako na predlohe). */
  pocetPruhov: number
}

/** Jeden mesiac kalendára (zodpovedá jednej A4 strane PDF na šírku). */
export type MesiacKalendara = {
  rok: number
  /** Mesiac 1–12. */
  mesiac: number
  /** Slovenský názov mesiaca verzálkami (`FEBRUÁR`, `MAREC`…). */
  nazovMesiaca: string
  tyzdne: TyzdenKalendara[]
}
