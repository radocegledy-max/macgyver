/**
 * Typy dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §3): definícia ako dáta, voľby zákazky
 * (`Modul.konfig`) a výstup generátora riadkov.
 *
 * Všetko je čisto deklaratívne a serializovateľné (JSON): v dátach nie je žiadna funkcia, čísla sú desatinné reťazce
 * (`Cislo`). Zod schémy definície sú v lib/konfigurator/dynamicky/definicia.ts, schémy volieb v lib/operacie/schemy.ts;
 * ich zhodu s týmito typmi stráži typecheck (`KontrolaSchem`).
 */
import type { Cislo } from '../typy'

/** Stabilné id v rámci definície (krok, dlaždica, parameter, voľba, súčasť, člen), `^[a-z][a-zA-Z0-9_-]{0,59}$`. */
export type Id = string
/** `katalog_polozka.id` (UUID malými písmenami). */
export type Uuid = string
/** Názov ikony (components/ui/Icon); konfigurátor ho iba prenáša. */
export type Ikona = string

// ---------------------------------------------------------------------------------------------------------------
// Definícia (§3.1 – §3.4)
// ---------------------------------------------------------------------------------------------------------------

/** Texty pripony miestností v názve riadku a v krátkom popise výskytu. */
export type TextyDefinicie = {
  /** „celý byt“ – výskyt má všetky miestnosti (aspoň dve) */
  vsetkyMiestnosti: string
  /** „vlastné množstvo“ */
  vlastneMnozstvo: string
  /** „bez miestnosti“ */
  bezMiestnosti: string
}

export type DefiniciaKonfiguratora = {
  format: 1
  modulKod: string
  texty: TextyDefinicie
  kroky: Krok[]
  rychleStarty: RychlyStart[]
}

export type DetailyKroku = { nazov: string; podmienka: PodmienkaStavu; dlazdice: Dlazdica[] }

export type Krok = {
  id: Id
  /** „Podlahy“ – pás krokov, rozpočet naživo */
  nazov: string
  /** „Aké podlahy sa budú klásť?“ */
  otazka: string
  /** predvolená sekcia zákazky pre riadky kroku („Montáž podláh“) */
  sekcia: string
  dlazdice: Dlazdica[]
  /** „Detaily k obkladu“ – dlaždice, ktoré sa ukážu (a generujú) iba pri splnenej podmienke */
  detaily: DetailyKroku | null
  odporucania: Odporucanie[]
  /** dlaždica „Vlastná práca“ na konci kroku */
  vlastnaPraca: boolean
}

export type Dlazdica = {
  id: Id
  nazov: string
  ikona: Ikona
  /** značka z číselníka merných jednotiek („m²“, „ks“ …) */
  mj: string
  /** null = sekcia kroku */
  sekcia: string | null
  /** popis hlavného riadku medzi súčasťami („Osadenie a nastavenie“, predvolene „Práca“) */
  nazovHlavnej: string
  mnozstvo: ZdrojMnozstva
  /** cena hlavného riadku, ak ju neurčí cenový parameter */
  cena: Cena
  parametre: Parameter[]
  sucasti: Sucast[]
  nazovRiadku: Sablona
  /** „+ Pridať ďalšiu dlažbu“ (text za „Pridať “); null = jeden výskyt */
  opakovanie: { pridatText: string } | null
  /** súvislosť: miestnosť najviac v jednej dlaždici skupiny (napr. „podlaha“) */
  skupinaMiestnosti: Id | null
  /** súvislosť: odpočet plôch iných výskytov v tej istej miestnosti */
  odpocty: Odpocet[]
  /** čip „podľa okien: 4“ */
  navrhMnozstva: NavrhMnozstva | null
  /** predvolené parametre 2. a ďalšieho výskytu (maľba: farebná, 1 stena) */
  novyVyskyt: Record<Id, HodnotaParametra>
  /**
   * skrytá v Správe: nová zákazka ju neponúka (krok, rýchly štart, odporúčanie, paleta); zákazka, ktorá ju má
   * zapnutú, si ju nechá (generátor ju počíta ďalej). Chýba = zobrazená.
   */
  skryta?: boolean
}

// --- zdroj množstva a veličiny miestností (§3.2) ---------------------------------------------------------------

export type ZdrojMnozstva =
  /** počítadlo − n + */
  | { druh: 'kusy'; predvolene: Cislo }
  /** 1 (Doprava a odvoz odpadu) */
  | { druh: 'vypinac' }
  /** dĺžka × výška; výška predvolene = najčastejšia výška miestností */
  | { druh: 'rozmer'; dlzka: Cislo }
  /** pole (Jolly hrana, ukončovacie lišty) */
  | { druh: 'rucne'; predvolene: Cislo }
  | { druh: 'miestnosti'; cleny: ClenPlochy[]; predvoleneMiestnosti: VyberMiestnosti; odhadPriVlastnom: 'stvorec' | null }
  /** silikón = obvod miestností s obkladom (bez výskytov s vlastným množstvom) */
  | { druh: 'odvodene'; velicina: 'obvod'; zDlazdice: Id }

/** Hlavné množstvo výskytu z miestností = súčet členov, ktorých podmienka platí, cez vybrané miestnosti. */
export type ClenPlochy = { id: Id; velicina: VelicinaMiestnosti; parameter: Id | null; podmienka: PodmienkaVyskytu | null }

export type VelicinaMiestnosti =
  /** dĺžka × šírka */
  | 'podlaha'
  /** = podlaha */
  | 'strop'
  /** 2 × (dĺžka + šírka) */
  | 'obvod'
  /** max(0, obvod × výška − dvere × plochaDveri − okná × plochaOkna) */
  | 'steny'
  /** max(0, obvod − dvere × sirkaDveri) (sokel) */
  | 'obvodBezDveri'
  /** max(0, obvod × h − sirkaDveri × min(h, vyskaDveri) × dvere); h = voľba parametra typu výška, null = výška miestnosti */
  | 'obkladStien'
  /** min(steny, d × výška); d = hodnota parametra typu číslo (dĺžka steny) */
  | 'jednaStena'

export type VyberMiestnosti =
  | { druh: 'vsetky' }
  | { druh: 'ziadne' }
  /** aspoň jedna značka (mokré: ['mokra']) */
  | { druh: 'soZnackou'; znacky: string[] }
  /** na laminát: bez ['mokra', 'kuchyna', 'vonkajsia'] */
  | { druh: 'bezZnaciek'; znacky: string[] }
  /** iba v rýchlom štarte (obývačka na farebnú stenu); žiadna taká miestnosť = výskyt sa nevloží */
  | { druh: 'prvaSoZnackou'; znacka: string }

export type NavrhMnozstva = { text: string; velicina: 'okna' | 'dvere' | 'miestnostiSoZnackou'; znacka: string | null }

// --- parametre a voľby (§3.3) ----------------------------------------------------------------------------------

export type VolbaZaklad = {
  id: Id
  nazov: string
  /** krátky text do popisu výskytu („1 stena“); null = názov */
  kratko: string | null
  /** text do názvu riadku („steny a stropy“); null = názov */
  nazovVRiadku: string | null
  /** neutrálna voľba sa v krátkom popise neukáže a šablóna ju vie vynechať („Rovno“, „Celá miestnosť“) */
  neutralna: boolean
  znacky: string[]
}
/** rozmer v cm (formáty dlažby a obkladu) */
export type VolbaCeny = VolbaZaklad & { katalog: Uuid | null; rozmer: { a: Cislo; b: Cislo } | null }
/** percento príplatku; „0“ = neutrálna */
export type VolbaPriplatku = VolbaZaklad & { percento: Cislo }
/** výška v m; null = po strop */
export type VolbaVysky = VolbaZaklad & { vyska: Cislo | null }
export type VolbaInfo = VolbaZaklad

/** „+ vlastný …“: aký formulár ponúkne a aké značky dostane nová voľba (vlastná farba je farebná). */
export type VlastnaVolbaDef = { druh: 'nazovCena' | 'rozmer' | 'percento' | 'vyska'; text: string; znacky: string[] }

/** Cenové pravidlo podľa parametra: pásmo podľa rozmeru voľby → položka cenníka (null = pásmo bez ceny). */
export type PravidloRozsahu = {
  podla: 'dlhsiaStrana' | 'kratsiaStrana' | 'plocha'
  /** vzostupne, posledné `do: null` = „nad“ */
  pasma: { do: Cislo | null; katalog: Uuid | null; popis: string }[]
}

type ZakladParametra = { id: Id; nazov: string; podmienka: PodmienkaVyskytu | null }

export type ParameterCeny = ZakladParametra & {
  typ: 'cena'
  volby: VolbaCeny[]
  predvolena: Id | null
  pravidlo: PravidloRozsahu | null
  /** pri čipoch ukázať cenu voľby */
  ukazCenu: boolean
  vlastna: VlastnaVolbaDef | null
}
export type ParameterPriplatku = ZakladParametra & {
  typ: 'priplatok'
  volby: VolbaPriplatku[]
  predvolena: Id | null
  vlastna: VlastnaVolbaDef | null
}
export type ParameterVysky = ZakladParametra & { typ: 'vyska'; volby: VolbaVysky[]; predvolena: Id | null; vlastna: VlastnaVolbaDef | null }
export type ParameterInfo = ZakladParametra & { typ: 'info'; volby: VolbaInfo[]; predvolena: Id | null }
/** „aj stropy“ */
export type ParameterPrepinac = ZakladParametra & { typ: 'prepinac'; kratko: string }
/** dĺžka steny */
export type ParameterCislo = ZakladParametra & { typ: 'cislo'; jednotka: string; predvolene: Cislo; popis: string }
/** odtieň */
export type ParameterText = ZakladParametra & { typ: 'text'; placeholder: string }
/** vzorka (#RRGGBB), iba rozhranie */
export type ParameterFarba = ZakladParametra & { typ: 'farba'; predvolena: string }

export type Parameter =
  | ParameterCeny
  | ParameterPriplatku
  | ParameterVysky
  | ParameterInfo
  | ParameterPrepinac
  | ParameterCislo
  | ParameterText
  | ParameterFarba

/** Parameter s voľbami (cena, príplatok, výška, info). */
export type ParameterSVolbami = ParameterCeny | ParameterPriplatku | ParameterVysky | ParameterInfo

// --- súčasti, podmienky, súvislosti, odporúčania, rýchle štarty (§3.4) -----------------------------------------

export type Cena =
  | { druh: 'katalog'; katalog: Uuid }
  | { druh: 'podlaParametra'; parameter: Id; volby: Record<Id, Uuid>; pravidlo: PravidloRozsahu | null; inak: Uuid | null }
  /** bez ceny – doplní sa v zákazke */
  | { druh: 'ziadna' }

export type Sucast = {
  id: Id
  /** „Špárovanie“ (prepínač v editore výskytu) */
  nazov: string
  nazovRiadku: Sablona
  /** null = MJ dlaždice */
  mj: string | null
  sekcia: string | null
  cena: Cena
  mnozstvo: PravidloSucasti
  /** predvolene zapnutá */
  zapnuta: boolean
  /** množstvo sa dá prepísať (soklové lišty) – „prepočítať“ vráti pravidlo */
  upravitelna: boolean
}

/**
 * Pri vlastnom množstve výskytu: `cleny` → prvý člen dlaždice dostane celé množstvo, ostatné 0; `miestnosti` → pri
 * `odhadPriVlastnom = 'stvorec'` round(4 × √q) (obvod štvorca), inak 0; `pocetMiestnosti` → 1 × koeficient.
 */
export type PravidloSucasti =
  /** rovnaké ako hlavné množstvo */
  | { druh: 'hlavne' }
  /** časť hlavného (maľba: steny | stropy) – po odpočtoch */
  | { druh: 'cleny'; cleny: Id[] }
  /** sokel = obvod bez dverí vybraných miestností */
  | { druh: 'miestnosti'; velicina: VelicinaMiestnosti }
  /** prechodové lišty 0,9 × počet miestností */
  | { druh: 'pocetMiestnosti'; koeficient: Cislo }
  | { druh: 'pevne'; mnozstvo: Cislo }

/** Podmienka nad parametrami jedného výskytu (hodnoty sa berú aj zo skrytých parametrov). */
export type PodmienkaVyskytu =
  /** zvolená voľba je jedna z */
  | { parameter: Id; je: Id[] }
  /** zvolená voľba má značku (farebná) */
  | { parameter: Id; znacka: string }
  /** prepínač */
  | { parameter: Id; zapnuty: boolean }
  | { nie: PodmienkaVyskytu }
  | { vsetky: PodmienkaVyskytu[] }
  | { niektora: PodmienkaVyskytu[] }

/** Podmienka nad celými voľbami modulu (detaily, odporúčania). */
export type PodmienkaStavu =
  /** dlaždica má aspoň jeden výskyt (a je zapnutá) */
  | { dlazdica: Id }
  /** v kroku je aspoň jedna dlaždica s výskytom */
  | { krok: Id }
  | { nie: PodmienkaStavu }
  | { vsetky: PodmienkaStavu[] }
  | { niektora: PodmienkaStavu[] }

/**
 * Odpočet: od člena `clen` výskytov, pre ktoré platí `ak`, sa v každej ich miestnosti odpočíta hrubá plocha členov
 * `odcitaj.cleny` výskytov dlaždice `odcitaj.dlazdica` (s podmienkou `odcitaj.ak`) v tej istej miestnosti. Odpočty
 * v poradí definície, každý najviac do zvyšku (nikdy pod 0). Výskyty s vlastným množstvom sa neodpočítavajú.
 */
export type Odpocet = {
  ak: PodmienkaVyskytu | null
  clen: Id
  odcitaj: { dlazdica: Id; ak: PodmienkaVyskytu | null; cleny: Id[] }
  /** „farebná“, „obklad“ – do rozpisu („− 13,52 farebná“) */
  popis: string
}

/** „K búraniu sa hodí kontajner“ + odhad ceny a „Pridať“ (zapne dlaždicu). */
export type Odporucanie = { podmienka: PodmienkaStavu; text: string; dlazdica: Id }

export type RychlyStart = { id: Id; nazov: string; ikona: Ikona; vyskyty: VyskytStartu[] }

/** Hodnota parametra vo výskyte: voľba | prepínač | číslo | text / farba. */
export type HodnotaParametra = Id | boolean | Cislo | string

/** Hodnota parametra v rýchlom štarte: pevná alebo dlhšia strana (prvej) miestnosti výskytu (dĺžka steny). */
export type HodnotaStartu = HodnotaParametra | { z: 'dlhsiaStranaMiestnosti' }

export type VyskytStartu = {
  dlazdica: Id
  /** null = predvolené miestnosti dlaždice */
  miestnosti: VyberMiestnosti | null
  parametre: Record<Id, HodnotaStartu>
  /** kusy: pevne alebo podľa návrhu dlaždice; null = predvolené */
  mnozstvo: { druh: 'pevne'; hodnota: Cislo } | { druh: 'navrh' } | null
}

/** Názov riadku: zoznam častí (editovateľný ako „tokeny“). */
export type Sablona = CastSablony[]
export type CastSablony =
  | string
  /** skrytý parameter = nič; `tvar: 'nazov'` = text v riadku voľby, inak názov; `'male'` = to isté malými písmenami */
  | { parameter: Id; tvar: 'nazov' | 'male'; predpona: string; vynechatNeutralnu: boolean }
  /** „ – Kúpeľňa, WC“ | „ – celý byt“ | „ – vlastné množstvo“ | „ – A, B a 3 ďalšie“ (iba zdroj miestnosti) */
  | { miestnosti: true }
  /** „, 5,20 × 2,60 m“ (zdroj rozmer) */
  | { rozmer: true }
  /** „, 1 stena“ */
  | { text: string; ak: PodmienkaVyskytu }

// ---------------------------------------------------------------------------------------------------------------
// Voľby zákazky – `Modul.konfig` (§3.8)
// ---------------------------------------------------------------------------------------------------------------

/** Snímka ceny položky cenníka z času výberu (zmena cenníka zákazku potichu nezmení). */
export type SnimkaCeny = {
  nakupMj: Cislo | null
  cennikovaCena: Cislo | null
  rabat: Cislo | null
  /** „RRRR-MM-DD“; null = položka nemá platnú cenu */
  platnostOd: string | null
  /** cena je príklad (zdroj „rucne“ s popisom „Príklad z ukážky konfigurátora – overte“) – štítok „príklad“ */
  priklad: boolean
}

/** Prepis ceny v zákazke: predaj / MJ pred príplatkom a nákup (null = z cenníka zo snímky). */
export type PrepisCeny = { predajMj: Cislo; nakupMj: Cislo | null }

export type StavSucasti = { zapnuta?: boolean; mnozstvo?: Cislo }

export type Vyskyt = {
  /** stabilné (UUID od klienta) – základ `konfigKluc` */
  id: string
  parametre: Record<Id, HodnotaParametra>
  /** KÓDY miestností verzie (v ľubovoľnom poradí; riadok ich zoradí podľa miestností verzie) */
  miestnosti: string[]
  /** vlastné množstvo (miestnosti, odvodené) alebo množstvo (ručne); null = výpočet / predvolené */
  vlastne: Cislo | null
  /** kusy; null = predvolené dlaždice */
  kusy: Cislo | null
  /** zdroj rozmer; null = predvolená dĺžka × najčastejšia výška miestností */
  rozmer: { dlzka: Cislo; vyska: Cislo } | null
  sucasti: Record<Id, StavSucasti>
}

export type StavDlazdice = { zapnuta: boolean; vyskyty: Vyskyt[] }

/** Vlastná voľba zákazky (id `x-<uuid>`), vlastnosti podľa `VlastnaVolbaDef` parametra. */
export type VolbaZakazky = VolbaCeny | VolbaPriplatku | VolbaVysky

export type ZdrojVlastnejPrace = 'kusy' | 'rucne' | { velicina: 'podlaha' | 'steny' | 'strop' | 'obvod' }

/** „Vlastná práca“ v zákazke: dlaždica s jedným výskytom; cena = položka cenníka alebo prepis pod jej id. */
export type VlastnaDlazdica = { id: string; krok: Id; nazov: string; mj: string; katalog: Uuid | null; mnozstvo: ZdrojVlastnejPrace }

export type KonfigModulu = {
  /** pripnutá revízia definície */
  definiciaId: Uuid
  /** vypnutá dlaždica si pamätá výskyty (ako ukážka) */
  dlazdice: Record<string, StavDlazdice>
  /** kľúč `<dlazdica>.<parameter>` */
  vlastneVolby: Record<string, VolbaZakazky[]>
  vlastneDlazdice: VlastnaDlazdica[]
  /** kľúč `<dlazdica>.<parameter>.<volba>`, `<dlazdica>` alebo `<dlazdica>/<sucast>` */
  prepisyCien: Record<string, PrepisCeny>
  /** snímka cenníka (položky, ktoré výskyty používajú) */
  ceny: Record<Uuid, SnimkaCeny>
}

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti (veličiny)
// ---------------------------------------------------------------------------------------------------------------

/** Veličiny jednej miestnosti (m², m), každá zaokrúhlená na 2 desatinné miesta ROUND_HALF_UP. */
export type VelicinyMiestnosti = {
  kod: string
  nazov: string
  /** miestnosť nemá dĺžku alebo šírku – prispeje nulou */
  chybaRozmer: boolean
  /** použitá výška (vlastná alebo predvolená) */
  vyska: Cislo
  podlaha: Cislo
  strop: Cislo
  obvod: Cislo
  steny: Cislo
  obvodBezDveri: Cislo
  dvere: number
  okna: number
  znacky: string[]
}

// ---------------------------------------------------------------------------------------------------------------
// Výstup generátora (§4.1)
// ---------------------------------------------------------------------------------------------------------------

export type RezimGenerovaneho = 'inherit' | 'list' | 'fixed'

export type GenerovanyRiadok = {
  /** `<vyskyt>:hl` | `<vyskyt>:<sucast>` */
  konfigKluc: string
  /** názov sekcie (súčasť → dlaždica → krok) */
  sekcia: string
  krok: Id
  dlazdica: Id
  vyskyt: string
  sucast: Id | null
  predmet: string
  mj: string
  mnozstvo: Cislo
  rezim: RezimGenerovaneho
  nakupMj: Cislo | null
  pevnaCena: Cislo | null
  cennikovaCena: Cislo | null
  rabat: Cislo | null
  katalogPolozkaId: Uuid | null
  /** farba do rozpočtu naživo (do položky nejde) */
  vzorka: string | null
}

/** Odkiaľ je cena: z cenníka, príklad (cena z ukážky), upravená v zákazke, doplnená v zákazke, vlastná voľba, bez ceny. */
export type ZdrojCeny = 'cennik' | 'priklad' | 'upravene' | 'doplnene' | 'vlastna' | 'chyba'

export type CenaVyskytu = {
  /** kľúč prepisu, pod ktorý ide zadaná cena (`<dlazdica>.<parameter>.<volba>` alebo `<dlazdica>`) */
  kluc: string
  zdroj: ZdrojCeny
  /** „formát do 60 cm“, „do 3 mm“ … (prázdne = cena dlaždice) */
  popis: string
  /** položka cenníka hlavného riadku (aj pri prepise – z nej sa berie nákup) */
  katalog: Uuid | null
  /** prepis v zákazke (predaj pred príplatkom), inak null */
  prepis: PrepisCeny | null
  /** príplatky, ktoré násobia ceny hlavného riadku */
  priplatky: { parameter: Id; volba: Id; nazov: string; percento: Cislo }[]
  /** Π(1 + p / 100) */
  koeficient: Cislo
}

export type OdpocetVMiestnosti = { popis: string; hodnota: Cislo }

export type RozpisMiestnosti = {
  kod: string
  nazov: string
  /** príspevok miestnosti do hlavného množstva po odpočtoch */
  hodnota: Cislo
  /** hrubý príspevok pred odpočtami */
  hruba: Cislo
  odpocty: OdpocetVMiestnosti[]
  chybaRozmer: boolean
}

export type SucastVyskytu = {
  id: Id
  nazov: string
  konfigKluc: string
  zapnuta: boolean
  /** množstvo podľa pravidla alebo prepísané (aj pri vypnutej súčasti – „+ 12,00 €“ v rozhraní) */
  mnozstvo: Cislo
  mj: string
  upravitelna: boolean
  /** množstvo je ručne prepísané („prepočítať“) */
  rucne: boolean
  /** kľúč prepisu ceny súčasti (`<dlazdica>/<sucast>`) */
  klucCeny: string
  zdrojCeny: ZdrojCeny
  katalog: Uuid | null
}

export type VysledokVyskytu = {
  vyskyt: string
  dlazdica: Id
  krok: Id
  /** hlavné množstvo (po odpočtoch) */
  mnozstvo: Cislo
  mj: string
  /** výskyt má vlastné množstvo */
  vlastne: boolean
  /** rozpis po miestnostiach (zdroj miestnosti bez vlastného množstva); pri odvodenom množstve miestnosti zdroja */
  miestnosti: RozpisMiestnosti[]
  /** použitý rozmer (zdroj rozmer) */
  rozmer: { dlzka: Cislo; vyska: Cislo } | null
  cena: CenaVyskytu
  sucasti: SucastVyskytu[]
  /** „60 × 60 · Kúpeľňa, WC“ */
  kratko: string
  vzorka: string | null
  /** konfigKluc riadkov, ktoré výskyt vyrobil (množstvo > 0, zapnuté), v poradí */
  riadky: string[]
}

export type ChybaGenerovania = {
  kod: 'neznamaDlazdica' | 'neznamaVolba' | 'neznamyKrok' | 'duplicitnyVyskyt'
  dlazdica: string
  vyskyt: string | null
  sprava: string
}

export type VysledokGenerovania = {
  /** v deterministickom poradí (kroky → dlaždice → výskyty → hlavný riadok, súčasti) */
  riadky: GenerovanyRiadok[]
  vyskyty: Record<string, VysledokVyskytu>
  chyby: ChybaGenerovania[]
}

// ---------------------------------------------------------------------------------------------------------------
// Šablóna miestností (Správa) – čipy v kroku 2 a v páse miestností konfigurátora
// ---------------------------------------------------------------------------------------------------------------

export type SablonaMiestnosti = {
  id: string
  kod: string
  nazov: string
  poradie: number
  /** predvolená dĺžka a šírka v m; null = bez rozmeru */
  dlzka: Cislo | null
  sirka: Cislo | null
  dvere: number
  okna: number
  znacky: string[]
  /** nová prázdna zákazka dostane túto miestnosť */
  vNovejZakazke: boolean
}

/** Položka cenníka, na ktorú definícia odkazuje (názov a MJ pre rozhranie a odkaz „Upraviť v cenníku“). */
export type PolozkaDefinicie = { nazov: string; mj: string; aktivna: boolean }
