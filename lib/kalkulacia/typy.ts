/**
 * Doménové typy rozpočtu a výstupy výpočtového enginu.
 *
 * Všetko je serializovateľné (JSON): čísla sú desatinné reťazce s bodkou („0.2“, „6.493“), nikdy `number`
 * ani objekt `Decimal`. Tie isté objekty idú do klienta, histórie Späť, server actions aj do DB.
 * Engine si ich vnútri prevádza na `Decimal` (`desatinne.ts`).
 */

import type { KonfigModulu } from './konfigurator/typy'

/** Desatinné číslo ako reťazec s bodkou, napr. „7411.31936“. */
export type Cislo = string

export type RezimCeny = 'inherit' | 'own' | 'fixed' | 'list'

export type Skupina = 'stavba' | 'povrchy' | 'interier' | 'rezia'

export type Polozka = {
  id: string
  sekciaId: string
  poradie: number
  predmet: string
  mj: string
  vykres: string
  dodavatel: string
  /** poznámka pre klienta */
  poznamka: string
  internaPoznamka: string
  /** vlastné (ručne zadané) množstvo; pri aktívnej väzbe sa nepoužije */
  mnozstvo: Cislo | null
  /** kód výmery, na ktorú je množstvo naviazané */
  vazba: string | null
  /** väzba je ručným prepísaním prerušená – platí vlastné množstvo */
  vazbaPrerusena: boolean
  /** null = bez ceny (nie 0) */
  nakupMj: Cislo | null
  rezim: RezimCeny
  /** režim `own`, napr. „0.38“ */
  vlastnaPrirazka: Cislo | null
  /** režim `fixed`: pevná predajná cena za MJ */
  pevnaCena: Cislo | null
  /** režim `list`: predaj = cenníková cena */
  cennikovaCena: Cislo | null
  /** režim `list`: nákup = cenník × (1 − rabat); null = 0 */
  rabat: Cislo | null
  /** false = „mimo súčtu“ (ANALYZA E1): položka sa zobrazí, ale do súčtov nevstupuje */
  zapocitana: boolean
  /** polia špecifické pre hárok (miestnosť, výrobca, rozmer, kód produktu, popis …) */
  udaje: Record<string, string>
  /** položka cenníka, z ktorej položka vznikla (`katalog_polozka.id`); null = mimo cenníka. Engine ho nepoužíva. */
  katalogPolozkaId: string | null
  /**
   * Generovaný riadok dynamického konfigurátora: `<výskyt>:hl` | `<výskyt>:<súčasť>` (lib/kalkulacia/konfigurator);
   * null = ručná položka. Kľúč sa nedá zmeniť – riadok vzniká a zaniká celý.
   */
  konfigKluc: string | null
}

export type Sekcia = { id: string; nazov: string; poradie: number }

/**
 * Termín realizácie alebo dodania. `od`/`do` sú dátumy „YYYY-MM-DD“ (režim `datumy`).
 * `text` = voľný text (ANALYZA E4, napr. „cca. 5 týždňov“); ak nie je prázdny, zobrazí sa namiesto textu režimu.
 */
export type Termin = { rezim: 'dohoda' | 'datumy'; od: string | null; do: string | null; text: string }

/** Splátka: podiel 0–1 a udalosť, napr. { podiel: '0.5', udalost: 'po podpise ZoD' } */
export type Platba = { podiel: Cislo; udalost: string }

export type Modul = {
  kod: string
  poradie: number
  nazov: string
  skupina: Skupina
  zapnuty: boolean
  /** prirážka modulu pre položky `inherit`, napr. „0.2“ */
  prirazka: Cislo
  sekcie: Sekcia[]
  polozky: Polozka[]
  poznamky: string[]
  termin: Termin
  platby: Platba[]
  /** voľby dynamického konfigurátora (pripnutá revízia definície + voľby); null = modul bez volieb */
  konfig: KonfigModulu | null
}

/**
 * Miestnosť verzie (krok 2). Ako výmera je identifikovaná kódom (DB id sa pri kópii verzie mení, kód nie); voľby
 * konfigurátora na ňu odkazujú kódom.
 */
export type Miestnost = {
  kod: string
  nazov: string
  poradie: number
  /** m; null = chýba rozmer (miestnosť prispeje nulou) */
  dlzka: Cislo | null
  sirka: Cislo | null
  /** m; null = `VypocetMiestnosti.vyskaMiestnosti` */
  vyska: Cislo | null
  /** kusy */
  dvere: number
  okna: number
  /** „mokra“, „kupelna“, „kuchyna“, „izba“ … (zo šablóny miestností v Správe) */
  znacky: string[]
}

/** Konštanty výpočtu plôch (Správa → snímka vo verzii zákazky). */
export type VypocetMiestnosti = {
  /** m² na jedny dvere (odpočet zo stien) */
  plochaDveri: Cislo
  /** m² na jedno okno */
  plochaOkna: Cislo
  /** m (sokel, obklad) */
  sirkaDveri: Cislo
  /** m (obklad) */
  vyskaDveri: Cislo
  /** predvolená výška miestnosti, m */
  vyskaMiestnosti: Cislo
}

/** Výmera zákazky. `vyraz != null` → odvodená (napr. „steny + stropy - malba_zelena“), inak zadaná hodnota. */
export type Vymera = {
  kod: string
  nazov: string
  mj: string
  poradie: number
  hodnota: Cislo | null
  vyraz: string | null
}

export type Rozpocet = {
  /** sadzba DPH zákazky, napr. „0.23“ */
  sadzbaDph: Cislo
  /** prenesenie daňovej povinnosti (§ 69 ods. 12 písm. j) zákona č. 222/2004 Z. z.) → DPH 0 % */
  prenesenieDanovejPovinnosti: boolean
  vymery: Vymera[]
  /** miestnosti verzie (krok 2), zoradené podľa poradia */
  miestnosti: Miestnost[]
  /** snímka konštánt výpočtu plôch z času založenia verzie */
  vypocetMiestnosti: VypocetMiestnosti
  moduly: Modul[]
}

// ---------------------------------------------------------------------------------------------------------------
// Výstupy enginu
// ---------------------------------------------------------------------------------------------------------------

/** Suma v eurách: presná (nezaokrúhlená) aj zaokrúhlená na 2 desatinné miesta (ROUND_HALF_UP). */
export type Suma = { presne: Cislo; zaokruhlene: Cislo }

export type KodChybyVyrazu =
  | 'prazdny'
  | 'syntax'
  | 'neznamaVymera'
  | 'cyklus'
  | 'delenieNulou'
  | 'bezHodnoty'
  | 'chybaZavislosti'

/** Chyba výrazu výmery so zrozumiteľnou slovenskou hláškou a pozíciou (index znaku od 0) vo výraze. */
export type ChybaVyrazu = {
  kod: KodChybyVyrazu
  sprava: string
  /** index prvého znaku chyby vo výraze; null, ak sa chyba netýka konkrétneho miesta */
  pozicia: number | null
  /** dĺžka chybného úseku (pre podčiarknutie v UI) */
  dlzka: number
  /** kód výmery, ktorej sa chyba týka (neznáma, bez hodnoty, chybná závislosť) */
  vymera?: string
  /** pri cykle: cesta kódov, napr. ['a', 'b', 'a'] */
  cesta?: string[]
}

export type TokenVyrazu =
  | { typ: 'cislo'; text: string; hodnota: Cislo; od: number; do: number }
  | { typ: 'vymera'; kod: string; od: number; do: number }
  | { typ: 'operator'; znak: '+' | '-' | '*' | '/'; text: string; od: number; do: number }
  | { typ: 'zatvorka'; znak: '(' | ')'; od: number; do: number }

export type VysledokVymery = {
  kod: string
  odvodena: boolean
  /** vypočítaná (alebo zadaná) hodnota; null pri chybe alebo bez hodnoty */
  hodnota: Cislo | null
  /** kódy výmer, od ktorých výraz priamo závisí (v poradí výskytu) */
  zavislosti: string[]
  chyba: ChybaVyrazu | null
}

export type VyhodnoteneVymery = {
  /** kód → hodnota (null = bez hodnoty alebo chyba) */
  hodnoty: Record<string, Cislo | null>
  vymery: Record<string, VysledokVymery>
  /** výmery s chybou výrazu, v poradí výmer */
  chyby: { kod: string; chyba: ChybaVyrazu }[]
}

export type ChybaVazby = { kod: 'vazbaNeexistuje' | 'chybaVymery'; vymera: string; sprava: string }

export type VysledokPolozky = {
  id: string
  /** efektívne množstvo (výmera pri aktívnej väzbe, inak vlastné) */
  mnozstvo: Cislo | null
  /** väzba je aktívna (nie je prerušená) */
  naviazana: boolean
  chybaVazby: ChybaVazby | null
  /** efektívny nákup za MJ (pri `list` = cenník × (1 − rabat)) */
  nakupMj: Cislo | null
  predajMj: Cislo | null
  /** prirážka, ktorou sa predaj počítal (inherit = modul, own = vlastná); pri fixed a list null */
  pouzitaPrirazka: Cislo | null
  /** riadok = množstvo × cena, bez zaokrúhlenia; null, ak chýba množstvo alebo cena */
  nakup: Cislo | null
  predaj: Cislo | null
  zisk: Cislo | null
  /** efektívna prirážka riadku = (predaj − nákup) / nákup; null pri nákupe ≤ 0 alebo bez ceny */
  prirazka: Cislo | null
  /** marža riadku = (predaj − nákup) / predaj; null pri predaji ≤ 0 alebo bez ceny */
  marza: Cislo | null
  bezCeny: boolean
  bezMnozstva: boolean
  mimoSuctu: boolean
  /** vstupuje do súčtov (má cenu aj množstvo a je započítaná) */
  vSucte: boolean
}

export type Zavaznost = 'chyba' | 'varovanie' | 'info'

export type KodUpozornenia =
  | 'bezCeny'
  | 'bezMnozstva'
  | 'mimoSuctu'
  | 'prirazkaPolozkyPodMinimom'
  | 'prirazkaModuluPodMinimom'
  | 'sucetSplatok'
  | 'vazbaNeexistuje'
  | 'chybaVymery'
  /** generovaný riadok konfigurátora má cenu „príklad“ zo snímky (bez prepisu) – pripomienka pred odoslaním */
  | 'cenaPriklad'

export type Upozornenie = {
  kod: KodUpozornenia
  zavaznost: Zavaznost
  sprava: string
  polozkaId?: string
  vymera?: string
}

export type VysledokSekcie = {
  sekciaId: string
  nazov: string
  poradie: number
  /** id položiek sekcie v poradí */
  polozky: string[]
  naklad: Suma
  predaj: Suma
  zisk: Suma
  prirazka: Cislo | null
  marza: Cislo | null
  /** podiel predaja sekcie na predaji modulu */
  podiel: Cislo | null
  pocetPoloziek: number
  bezCeny: number
  bezMnozstva: number
  mimoSuctu: number
}

export type SumaDph = {
  /** zaokrúhlený základ (= zaokrúhlený súčet bez DPH) */
  zaklad: Cislo
  /** DPH = suma s DPH − základ (ANALYZA R4) */
  dph: Cislo
  /** zaokrúhlené (nezaokrúhlený základ × (1 + sadzba)) */
  sDph: Cislo
  /** nezaokrúhlený základ × (1 + sadzba) – z neho sa počítajú splátky */
  sDphPresne: Cislo
  sadzba: Cislo
}

export type Splatka = { podiel: Cislo; udalost: string; suma: Cislo; zvysok: boolean }

export type VysledokSplatok = {
  splatky: Splatka[]
  sucetPodielov: Cislo
  ok: boolean
  /** „Súčet splátok je 90 %, musí byť 100 %.“ */
  chyba: string | null
}

export type StavModulu = {
  druh: 'vypnuty' | 'upozornenie' | 'hotove'
  /** text štítku dlaždice: „4 bez ceny“, „chýbajú množstvá“, „2 upozornenia“, „Hotové“, „Vypnutý“ */
  text: string
  pocetUpozorneni: number
}

export type VysledokModulu = {
  kod: string
  zapnuty: boolean
  prirazkaModulu: Cislo
  polozky: Record<string, VysledokPolozky>
  /** id všetkých položiek modulu v poradí (sekcia, položka) */
  poradiePoloziek: string[]
  sekcie: VysledokSekcie[]
  naklad: Suma
  predaj: Suma
  zisk: Suma
  prirazka: Cislo | null
  marza: Cislo | null
  pocetPoloziek: number
  bezCeny: number
  bezMnozstva: number
  mimoSuctu: number
  dph: SumaDph
  splatky: VysledokSplatok
  upozornenia: Upozornenie[]
  stav: StavModulu
}

export type SuctySkupiny = {
  naklad: Suma
  predaj: Suma
  zisk: Suma
  prirazka: Cislo | null
  marza: Cislo | null
  /** podiel na predaji zákazky */
  podiel: Cislo | null
}

export type VysledokZakazky = {
  /** použitá sadzba DPH (0 pri prenesení daňovej povinnosti a u neplatiteľa DPH) */
  sadzbaDph: Cislo
  /**
   * firma, ktorá ponuku vystavuje, je platiteľ DPH (`MoznostiZakazky.platitelDph`); false = ponuka bez DPH – pohľady
   * ukážu jednu sumu „Spolu“ (= `dph.zaklad`) a vetu „Dodávateľ nie je platiteľ DPH.“
   */
  platitelDph: boolean
  /** prenesenie daňovej povinnosti sa uplatní (iba u platiteľa DPH; uložené je v `Rozpocet`) */
  prenesenieDanovejPovinnosti: boolean
  vymery: VyhodnoteneVymery
  /** všetky moduly (aj vypnuté – kvôli dlaždiciam), kľúč = kód */
  moduly: Record<string, VysledokModulu>
  /** kódy modulov v poradí */
  poradieModulov: string[]
  /** podiel modulu na predaji zákazky (vypnutý modul null) */
  podielyModulov: Record<string, Cislo | null>
  /** celok = všetky zapnuté moduly vrátane réžie */
  naklad: Suma
  predaj: Suma
  zisk: Suma
  prirazka: Cislo | null
  marza: Cislo | null
  dph: SumaDph
  /** zapnuté moduly bez réžie (Zhrnutie C23) */
  bezRezie: SuctySkupiny
  /** skupina `rezia` (Zhrnutie riadok 28) */
  rezia: SuctySkupiny
  skupiny: Record<Skupina, SuctySkupiny>
  pocetZapnutych: number
  pocetModulovBezUpozornenia: number
  pocetModulovSUpozornenim: number
}
