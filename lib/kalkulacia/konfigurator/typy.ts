/**
 * Typy dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §3): definícia ako dáta, voľby zákazky
 * (`Modul.konfig`) a výstup generátora riadkov.
 *
 * Všetko je čisto deklaratívne a serializovateľné (JSON): v dátach nie je žiadna funkcia, čísla sú desatinné reťazce
 * (`Cislo`). Zod schémy definície sú v lib/konfigurator/dynamicky/definicia.ts, schémy volieb v lib/operacie/schemy.ts;
 * ich zhodu s týmito typmi stráži typecheck (`KontrolaSchem`).
 */
import type { Cislo } from '../typy'
import type { HodnotyVyskytu } from './podmienky'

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
  /** názov dlaždice „Vlastná práca“ v kroku („Vlastný materiál“); chýba = „Vlastná práca“ */
  vlastnaPraca?: string
  /** miesto bez miestnosti pri kusoch po miestnostiach („Inde“ – čip aj názov riadku); chýba = „Inde“ */
  inde?: string
  /** predvolená MJ formulára „Vlastná práca“ („hod“ – réžia, docs/KONFIGURATOR-REZIA.md J-N6-7); chýba = „ks“ */
  mjVlastnej?: string
}

export type DefiniciaKonfiguratora = {
  format: 1
  modulKod: string
  texty: TextyDefinicie
  kroky: Krok[]
  rychleStarty: RychlyStart[]
  /**
   * prepísaná cena platí pre položku cenníka v celom konfigurátore zákazky (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.6):
   * riadok s položkou cenníka má kľúč prepisu `k-<uuid položky>` (`klucPrepisu`); chýba = kľúč dlaždice / súčasti
   */
  prepisPodlaPolozky?: boolean
  /**
   * zlúčené riadky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4): riadky s tou istou položkou cenníka, sekciou a cenou
   * sú v rozpočte jeden riadok `k-<uuid položky>:<sekcia>` (rozpis v `GenerovanyRiadok.zlozenie`); potrebuje
   * `prepisPodlaPolozky`. Chýba = riadok za každú súčasť výskytu ako doteraz.
   */
  zlucitRiadky?: boolean
  /**
   * predaj z cenníka (§3.3): položka s vlastnou cenou (`SnimkaCeny.predaj` – predaj cenníka iný, než dá prirážka
   * modulu) ide ako riadok `own` s prirážkou podľa cenníka. Chýba = nákup × (1 + prirážka modulu) ako doteraz.
   */
  predajZCennika?: boolean
  /**
   * rozpočet naživo po sekciách modulu bez zlučovania riadkov (docs/KONFIGURATOR-PODLAHA.md §2.3 – 05: jedna sekcia
   * „Materiál“). Chýba = rozpočet po krokoch (pri `zlucitRiadky` po sekciách ako doteraz).
   */
  rozpocetPoSekciach?: boolean
  /**
   * údaje položky cenníka (výrobca, dekor, rozmer, kód – `katalog_polozka.udaje`) idú do generovaného riadku
   * (`polozka.udaje`) zo snímky cien (`SnimkaCeny.udaje`) – docs/KONFIGURATOR-PODLAHA.md §10.1 bod 2. Chýba = riadok bez
   * údajov ako doteraz.
   */
  udajeDoRiadku?: boolean
  /**
   * súčty v MJ (docs/KONFIGURATOR-REZIA.md J-N6-5): dlaždice s touto MJ sa v hlavičkách, krokoch, rozpočte naživo a lište
   * sčítajú v MJ („52 hod · 1 820 €“), nie iba v eurách. Chýba = texty ako doteraz.
   */
  sucetMnozstva?: { mj: string }
  /**
   * zhoda počtov s iným konfigurátorom (docs/KONFIGURATOR-OKNA-DVERE.md J-N3-2): súvislosť „tu 6, v Stavbe – práca 3“,
   * keď sa počty vecí tu a riadkov položiek tam líšia. Iba na čítanie – riadky od nej nezávisia.
   */
  zhodyPoctov?: ZhodaPoctov[]
  /**
   * cena z cenníka dodávateľa ako nákup (kolo k25, R3): položka s cenníkovou cenou ide ako `inherit` s nákupom
   * r4(cenník × (1 − rabat)) – „naša cena“ – a predaj = nákup × (1 + prirážka konfigurátora / zákazky). Cenníková cena a
   * rabat ostávajú iba v snímke ceny (zobrazenie „cenník 4,10 € · rabat 10 % → naša 3,69 €“). Chýba = režim `list`
   * (predaj = cenníková cena, zisk = rabat) ako doteraz.
   */
  cennikAkoNakup?: true
  /**
   * potrebný výkon na m³ (kolo k25, R7): predvolené W na m³ pre pásma výkonu (`VolbaPodlaPlochy.velicina: 'vykon'`) a
   * čipy návrhov pri poli v zákazke („novostavba 25 · zateplený 35“). Hodnota zákazky je `KonfigModulu.vykonNaM3`.
   * Chýba = konfigurátor výkon nepozná (pásma výkonu nesmie mať).
   */
  vykonNaM3?: VykonNaM3
}

/** Návrh čísla pri poli v zákazke (čip „novostavba 25“): klik vloží číslo, žiadny čip nie je predoznačený. */
export type NavrhCisla = { hodnota: Cislo; popis: string }

/** W na m³ konfigurátora (kolo k25, R7): predvolená hodnota (kladná) a návrhy pri poli „Potrebný výkon na m³“. */
export type VykonNaM3 = { predvolene: Cislo; navrhy?: NavrhCisla[] }

/**
 * Porovnanie počtu kusov dlaždíc `dlazdice` tohto konfigurátora so súčtom množstiev riadkov položiek cenníka `polozky`
 * konfigurátora `modul` („Osadenie dverí“); `dlazdicaTam` = kam vedie odkaz („Otvoriť …“), chýba = modul.
 */
export type ZhodaPoctov = { id: Id; nazov: string; dlazdice: Id[]; modul: string; polozky: Uuid[]; dlazdicaTam?: Id }

// --- väzba na obsah zákazky (docs/KONFIGURATOR-REZIA.md §3.1, J-N6-1) -------------------------------------------------

/**
 * Čo z iného konfigurátora zákazky stačí, aby sa dlaždica hodila: modul je zapnutý a má aspoň jednu započítanú položku
 * s kladným množstvom (generovanú aj ručnú); `predmet` / `sekcia` = začiatky slov (bez diakritiky), z ktorých aspoň
 * jeden musí byť v predmete / názve sekcie položky (chýba = hocijaká položka), `okrem` = predmety s týmito začiatkami
 * sa nerátajú; `co` = ako to povie veta („okná“, „dlažba alebo obklad“).
 */
export type ObsahModulu = { modul: string; predmet?: string[]; sekcia?: string[]; okrem?: string[]; co: string }
/** Väzba dlaždice na zákazku: vždy, alebo keď sedí aspoň jeden obsah. Iba na čítanie – riadky od nej nezávisia. */
export type VazbaNaZakazku = { vzdy: true } | { obsah: ObsahModulu[] }
/** Obsah ostatných konfigurátorov zákazky (`obsahZakazky`): kód zapnutého modulu → názov a jeho položky s množstvom. */
export type ObsahZakazky = Readonly<Record<string, { nazov: string; polozky: readonly { predmet: string; sekcia: string }[] }>>
/** Vyhodnotená väzba (`platiVazba`): platí a ktoré obsahy ju splnili (vety pásu, súvislostí, karty štartu). */
export type VysledokVazby = { plati: boolean; zdroje: { modul: string; co: string }[] }

/**
 * Návrh „Naraz:“ v bloku výskytu (docs/KONFIGURATOR-PODLAHA.md §2.3): miestnosti podľa výberu alebo podľa prepojenia na
 * iný konfigurátor (`Izby · 3`); `slova` = tvary pre agenta („izby“, „izieb“). Čip bez miestnosti sa nekreslí.
 */
export type NavrhMiestnosti = { id: Id; text: string; vyber: VyberMiestnosti | { druh: 'podlaPrepojenia' }; slova?: string[] }

/**
 * Návrh výskytov z iného konfigurátora (docs/KONFIGURATOR-PODLAHA.md §2.2, R9): miestnosti a voľba z výskytov dlaždice
 * `dlazdica` konfigurátora `modul` – iba na čítanie (pás návrhu, rýchly štart, „Naraz:“, agent), riadky od neho nezávisia.
 */
export type Prepojenie = {
  modul: string
  dlazdica: Id
  /**
   * parameter s voľbami tam (typ pokládky, batéria); chýba = voľba tam sa neberie – voľbu tu určí `podlaMiestnosti`,
   * inak `inak` (docs/KONFIGURATOR-SANITA.md J-N1-4). Iba spolu s `parameter`.
   */
  podla?: Id
  /**
   * parameter tu (výrobok, parameter kariet, typ veci); chýba = vec bez voľby – navrhne sa každý výskyt tam (`volby` je
   * prázdne, `inak` null, bez `podla` a `podlaMiestnosti`)
   */
  parameter?: Id
  /**
   * voľba tam → voľba tu; `null` = túto voľbu nenavrhovať („Bez montáže – iba vývod“); voľba tam bez kľúča →
   * `podlaMiestnosti` → `inak` (null = výskyt sa nenavrhne)
   */
  volby: Record<Id, Id | null>
  /**
   * voľby tam bez mapovania: voľba tu podľa značky miestnosti (prvá zhoda v poradí, po miestnostiach – kúpeľňa nástenné,
   * kuchyňa bodové), inak `inak` (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md J-N4-2)
   */
  podlaMiestnosti?: { znacka: string; volba: Id }[]
  inak: Id | null
  /** pevné parametre navrhnutého výskytu tu (WC závesné, radiátor s tyčou) – po voľbe z mapovania */
  parametre?: Record<Id, HodnotaParametra>
  /** „V Stavbe – práca sa kladie plávajúca podlaha“ */
  veta: string
  /** „{volby} do tých istých miestností“ */
  tlacidlo: string
  /** frázy agenta („podlaha ako pokladka“) – normalizované */
  frazy?: string[]
}

/**
 * Tichá veta v bloku výskytu podľa jeho voľby (`ak` chýba = vždy), voliteľne iba kým platí podmienka stavu („kým
 * podložka nie je“); `odkaz` = odkaz na iný konfigurátor za vetou („Drez pridáte v … – Otvoriť“, J-N5-5).
 */
export type PoznamkaVyskytu = { ak?: PodmienkaVyskytu; text: string; kym?: PodmienkaStavu; odkaz?: { modul: string; text: string } }

/** Číslo pravidla vo výsledku: použité, z definície a či je upravené v zákazke (vzor `naKus`, `zDlazdic.delitel`). */
export type CisloPravidla = { hodnota: Cislo; povodne: Cislo; upravene: boolean }

/** Zvyčajné počty veci podľa značky miestnosti: pravidlá v poradí (prvá zhoda vyhráva), inak `inak`; celé 0 – 99. */
export type ZvycajnePocty = { pravidla: { znacka: string; pocet: Cislo }[]; inak: Cislo }

/** Box „Káble sa rátajú samy“: zlúčené riadky, ktorých niektorá časť je súčasť so značkou `znacka`. */
export type SuhrnRiadkov = { znacka: string; nadpis: string; veta: string }

/** Časť zlúčeného riadku: riadok súčasti jedného výskytu pred zlúčením (`kluc` = `<výskyt>:<súčasť>`). */
export type CastRiadku = { kluc: string; vyskyt: string; dlazdica: Id; krok: Id; sucast: Id | null; mnozstvo: Cislo }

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
  /**
   * `mriezka` = veci kroku (zdroj `kusyVMiestnostiach`) ako mriežka miestnosti × výskyty: výskyt smie mať 0 kusov
   * (prázdny stĺpec) a vec bez kusu sa neráta ako pridaná. Chýba = dlaždice ako doteraz.
   */
  zobrazenie?: 'mriezka'
  /** súhrn riadkov so značkou pod krokom („Káble sa rátajú samy“) */
  suhrnRiadkov?: SuhrnRiadkov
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
  /**
   * všetky riadky sú súčasti s prepínačom – hlavný riadok nevznikne (cena dlaždice `ziadna`); vec 03 (WC, radiátor),
   * Rozvody. Chýba = hlavný riadok ako doteraz (skupina materiálu ho nemá aj bez tohto poľa).
   */
  bezHlavnehoRiadku?: boolean
  /** značky dlaždice („pripojenie“) – pravidlo súčasti `kusyDlazdic` inej dlaždice počíta ich kusy */
  znacky?: string[]
  /** zvyčajné počty veci podľa značky miestnosti (iba zdroj `kusyVMiestnostiach`) – „Vyplniť zvyčajné počty“ */
  zvycajne?: ZvycajnePocty
  /** „zásuvka / zásuvky / zásuviek“ pre vety s počtom; chýba = „kus / kusy / kusov“ */
  tvary?: [string, string, string]
  /**
   * výskyty ako karty volieb cenového parametra `parameter` (docs/KONFIGURATOR-PODLAHA.md §2.3): karta = voľba, jedna
   * voľba najviac v jednom výskyte (držia to akcie), `nadpis` = „Pridané podlahy“ nad blokmi. Dlaždica musí mať opakovanie.
   */
  kartyVolieb?: { parameter: Id; nadpis: string }
  /** návrhy „Naraz:“ v bloku výskytu (miestnosti podľa výberu alebo prepojenia) */
  navrhyMiestnosti?: NavrhMiestnosti[]
  /** návrh výskytov z iného konfigurátora (pás návrhu, rýchly štart `podlaPrepojenia`) */
  prepojenie?: Prepojenie
  /** tiché vety v bloku výskytu podľa jeho voľby */
  poznamky?: PoznamkaVyskytu[]
  /**
   * väzba na obsah zákazky (docs/KONFIGURATOR-REZIA.md J-N6-1): dlaždica sa hodí, keď zákazka má niečo z iného
   * konfigurátora – štart „Podľa zákazky“ (`RychlyStart.podlaZakazky`), pás doplnenia, súvislosti. Iba na čítanie.
   */
  kZakazke?: VazbaNaZakazku
  /**
   * ďalšie mená dlaždice pre agenta (synonymá aj frázy – „gauč“, „záclony“, „dohľad pri oknách“) – normalizované;
   * príkaz s ním hľadá túto dlaždicu ako s jej názvom (J-N5-6 + J-N6-6)
   */
  frazy?: string[]
}

/**
 * Kritérium miesta prvého kusu: miestnosť so značkou (a bez žiadnej z `okrem` – „izba okrem obývačky“, J-N2-3 = J-N5-2)
 * · miestnosť s oknom (okna > 0) · ktorákoľvek miestnosť.
 */
export type MiestoKusu = { znacka: string; okrem?: string[] } | { okno: true } | { kazda: true }

/**
 * Kusy výskytu po miestnostiach (zdroj `kusyVMiestnostiach`): KÓD miestnosti → počet (celé ≥ 1) a „Inde“ (bez
 * miestnosti, celé ≥ 0). Kód, ktorý v zákazke nie je (zaniknutá miestnosť), generátor ráta pod „Inde“.
 */
export type Rozmiestnenie = { miestnosti: Record<string, Cislo>; inde: Cislo }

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
  /**
   * odvodené z miestností aktívnych výskytov dlaždice `zDlazdice` bez vlastného množstva (zjednotenie, bez
   * `Vyskyt.vynechane`): obvod, obvod bez dverí (soklové lišty) alebo počet miestností − `menej` (prechodové lišty –
   * živý návrh `VysledokVyskytu.navrh`); `popis` / `popisJedna` = vety pri návrhu (docs/KONFIGURATOR-PODLAHA.md §2.3)
   */
  /**
   * `velicina: 'dvere'` = súčet dverí miestností (lišta pri dverách); `aj` = ďalšie dlaždice, ktorých miestnosti sa
   * pridajú do zjednotenia (silikón z dlažby aj obkladu, J-N1-3); pri zdroji `plochyPrace` = miestnosti plôch
   */
  | {
      druh: 'odvodene'
      velicina: 'obvod' | 'obvodBezDveri' | 'pocetMiestnosti' | 'dvere'
      zDlazdice: Id
      menej?: Cislo
      popis?: string
      popisJedna?: string
      aj?: Id[]
    }
  /**
   * skupina materiálu (docs/KONFIGURATOR-MATERIAL.md §2.2): množstvo z výskytov dlaždice `dlazdica` zdrojového
   * konfigurátora `modul` (pripnutá revízia zákazky), ktoré spĺňajú `ak`; hlavný riadok nevznikne
   */
  | { druh: 'zPrace'; modul: string; dlazdica: Id; ak: PodmienkaPrace | null }
  /**
   * veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.2): kusy po miestnostiach + „Inde“ (`Vyskyt.rozmiestnenie`), prvý kus
   * do miestnosti podľa kritérií `predvolene` (prvé kritérium, ktoré spĺňa aspoň jedna miestnosť; žiadne = „Inde“)
   */
  | { druh: 'kusyVMiestnostiach'; predvolene: MiestoKusu[] }
  /**
   * plochy práce iného konfigurátora (docs/KONFIGURATOR-SANITA.md J-N1-1): množstvo výskytu = súčet m² vybraných
   * výskytov (`Vyskyt.plochy`) dlaždice `dlazdica` zdrojového konfigurátora `modul`, ktoré spĺňajú `ak` (dlažba 09 nad
   * pokládkou dlažby 01); miestnosti výskytu = miestnosti plôch. Iba dlaždica s kartami a opakovaním.
   */
  | { druh: 'plochyPrace'; modul: string; dlazdica: Id; ak: PodmienkaPrace | null }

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
  /** aspoň jedna značka (mokré: ['mokra']) a žiadna z `okrem` (izby: `izba` okrem `mokra`, `kuchyna`) */
  | { druh: 'soZnackou'; znacky: string[]; okrem?: string[] }
  /** na laminát: bez ['mokra', 'kuchyna', 'vonkajsia'] */
  | { druh: 'bezZnaciek'; znacky: string[] }
  /** iba v rýchlom štarte (obývačka na farebnú stenu); žiadna taká miestnosť = výskyt sa nevloží */
  | { druh: 'prvaSoZnackou'; znacka: string }

/**
 * Návrh množstva (čip „podľa okien: 4“); `miestnostiSOknom` = počet miestností s oknom („Do každej miestnosti s oknom“),
 * `miestnostiSDverami` = 1 kus do každej miestnosti s dverami (pri `znacka` iba so značkou – J-N3-1); `okrem` = pri
 * návrhu so značkou miestnosti bez týchto značiek („Do každej izby“ bez kúpeľne – J-N2-3); `slova` = koncovky príkazu
 * pre agenta („do kazdej izby“, „podla okien“ – J-N3-4), normalizované.
 */
export type NavrhMnozstva = {
  text: string
  velicina: 'okna' | 'dvere' | 'miestnostiSoZnackou' | 'miestnostiSOknom' | 'miestnostiSDverami'
  znacka: string | null
  okrem?: string[]
  slova?: string[]
}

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
/**
 * rozmer v cm (formáty dlažby a obkladu); `spotreba` a `balenie` = variant materiálu prepíše hodnoty pravidla
 * spotreby súčasti, ktorá je od tohto parametra závislá (chýba = podľa pravidla)
 */
export type VolbaCeny = VolbaZaklad & { katalog: Uuid | null; rozmer: { a: Cislo; b: Cislo } | null; spotreba?: Cislo; balenie?: Cislo }
/** percento príplatku; „0“ = neutrálna */
export type VolbaPriplatku = VolbaZaklad & { percento: Cislo }
/** výška v m; null = po strop */
export type VolbaVysky = VolbaZaklad & { vyska: Cislo | null }
export type VolbaInfo = VolbaZaklad

/**
 * „+ vlastný …“: aký formulár ponúkne a aké značky dostane nová voľba (vlastná farba je farebná). `material` =
 * vlastný variant materiálu (názov, balenie, cena) – iba pri variante skupiny materiálu.
 */
export type VlastnaVolbaDef = {
  druh: 'nazovCena' | 'rozmer' | 'percento' | 'vyska' | 'material'
  text: string
  znacky: string[]
  /** vzor v poli názvu („napr. Šatník podľa výkresu“ – J-N5-8); chýba = vzor podľa druhu */
  placeholder?: string
}

/** Cenové pravidlo podľa parametra: pásmo podľa rozmeru voľby → položka cenníka (null = pásmo bez ceny). */
export type PravidloRozsahu = {
  podla: 'dlhsiaStrana' | 'kratsiaStrana' | 'plocha'
  /** vzostupne, posledné `do: null` = „nad“ */
  pasma: { do: Cislo | null; katalog: Uuid | null; popis: string }[]
}

type ZakladParametra = { id: Id; nazov: string; podmienka: PodmienkaVyskytu | null }

/**
 * Voľba podľa plochy miestnosti (docs/KONFIGURATOR-KLIMATIZACIE.md J-N2-2): pri kladení kusov veci dostane výskyt voľbu
 * pásma, do ktorého patrí veličina miestnosti (≤ `do` vrátane; posledné `do: null` = „nad“); miestnosť bez rozmeru a
 * „Inde“ = predvolená voľba. Iba vec (zdroj `kusyVMiestnostiach`), najviac jeden taký parameter v dlaždici.
 *
 * Veličina (kolo k25, R7): `podlaha` = m² podlahy · `objem` = m³ (podlaha × výška miestnosti, inak predvolená výška) ·
 * `vykon` = W (objem × W na m³ – hodnota zákazky `KonfigModulu.vykonNaM3`, inak `DefiniciaKonfiguratora.vykonNaM3`;
 * iba konfigurátor s W na m³).
 */
export type VolbaPodlaPlochy = { velicina: 'podlaha' | 'objem' | 'vykon'; pasma: { do: Cislo | null; volba: Id }[] }

export type ParameterCeny = ZakladParametra & {
  typ: 'cena'
  volby: VolbaCeny[]
  predvolena: Id | null
  pravidlo: PravidloRozsahu | null
  /** pri čipoch ukázať cenu voľby */
  ukazCenu: boolean
  vlastna: VlastnaVolbaDef | null
  /** voľba podľa plochy miestnosti pri kladení kusov (výkon klimatizácie) */
  podlaPlochy?: VolbaPodlaPlochy
  /**
   * `'kus'` = cena čipu je cena celého kusu výskytu s touto voľbou (všetky súčasti, čísla výskytu – „Odhad podľa dĺžky“
   * vedľa hotových výrobkov, J-N5-7); chýba = cena položky voľby
   */
  cenaPriCipe?: 'kus'
  /** voľby (názov, krátky názov) sa dajú povedať agentovi („pridaj 2-krídlové okno do kuchyne“, J-N3-6) */
  vPrikaze?: true
  /**
   * nič predoznačené (N5 §2.4, O-5): nový výskyt nemá zvolenú voľbu (ani prvú – `predvolena` je null); kým ju
   * rozpočtár nezvolí, súčasť s cenou podľa tejto voľby je bez položky (riadok „bez ceny“). Chýba = predvolená, inak
   * prvá voľba ako doteraz.
   */
  bezPredvolenej?: true
}
export type ParameterPriplatku = ZakladParametra & {
  typ: 'priplatok'
  volby: VolbaPriplatku[]
  predvolena: Id | null
  vlastna: VlastnaVolbaDef | null
}
export type ParameterVysky = ZakladParametra & { typ: 'vyska'; volby: VolbaVysky[]; predvolena: Id | null; vlastna: VlastnaVolbaDef | null }
export type ParameterInfo = ZakladParametra & {
  typ: 'info'
  volby: VolbaInfo[]
  predvolena: Id | null
  /** voľba podľa plochy miestnosti pri kladení kusov (J-N2-2) */
  podlaPlochy?: VolbaPodlaPlochy
}
/** „aj stropy“ */
export type ParameterPrepinac = ZakladParametra & { typ: 'prepinac'; kratko: string }
/**
 * dĺžka steny, hrúbka poteru; `min` / `max` (kolo k25, R5) = rozsah pri poli v zákazke („3 – 8 cm“) – číslo mimo neho sa
 * ráta tak, ako je zadané, pole ukáže vetu a Kontrola pred odoslaním bod (nič sa neblokuje); `navrhy` = čipy pri poli
 * (nič predoznačené). Chýbajú = pole bez rozsahu a čipov ako doteraz.
 */
export type ParameterCislo = ZakladParametra & { typ: 'cislo'; jednotka: string; predvolene: Cislo; popis: string; min?: Cislo; max?: Cislo; navrhy?: NavrhCisla[] }
/** Pole údajov riadku (`polozka.udaje`, stĺpce ponuky „Výrobca“, „Materiál / popis“ …), do ktorého ide text výskytu. */
export type PoleUdajaRiadku = 'vyrobca' | 'popis' | 'typ' | 'orientacia' | 'rozmer' | 'kodProduktu' | 'profesia'

/**
 * odtieň; `udaj` = neprázdny text výskytu ide do údajov riadkov výskytu (`udaj.pole` – dekor do „Materiál / popis“),
 * pri `sucasti` iba riadkov týchto súčastí, a krátky popis výskytu ho vynechá (J-N5-1)
 */
export type ParameterText = ZakladParametra & { typ: 'text'; placeholder: string; udaj?: { pole: PoleUdajaRiadku; sucasti?: Id[] } }
/** vzorka (#RRGGBB), iba rozhranie */
export type ParameterFarba = ZakladParametra & { typ: 'farba'; predvolena: string }
/**
 * Rezerva skupiny materiálu: 0 / 5 / 10 / 15 % (voľby ako príplatok) v skupine (zdroj `zPrace`), alebo rezerva výskytu
 * dlaždice so zdrojom `miestnosti` (docs/KONFIGURATOR-PODLAHA.md §2.3 – hlavné množstvo = r2(Σ × (1 + r))). `vlastna` =
 * výskyt smie mať namiesto voľby vlastné percento 0 – 100 (čip „vlastná“ s poľom %).
 */
export type ParameterRezervy = ZakladParametra & { typ: 'rezerva'; volby: VolbaPriplatku[]; predvolena: Id | null; vlastna?: { text: string } }

export type Parameter =
  | ParameterCeny
  | ParameterPriplatku
  | ParameterVysky
  | ParameterInfo
  | ParameterPrepinac
  | ParameterCislo
  | ParameterText
  | ParameterFarba
  | ParameterRezervy

/** Parameter s voľbami (cena, príplatok, výška, info, rezerva). */
export type ParameterSVolbami = ParameterCeny | ParameterPriplatku | ParameterVysky | ParameterInfo | ParameterRezervy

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
  /**
   * iba v skupine materiálu: riadok patrí iba k výskytom práce, ktoré spĺňajú podmienku (tvárnice pri murovanej
   * priečke); chýba / null = ku všetkým
   */
  ak?: PodmienkaPrace | null
  /**
   * značky riadku: v skupine materiálu (`hmota` – rýchly štart „Iba lepidlá, hmoty a farby“); inde iba značky, ktoré
   * ráta pravidlo `kusyDlazdic` so `zRiadkov` alebo `Krok.suhrnRiadkov` (krabice pre sadru, káble)
   */
  znacky?: string[]
  /**
   * súčasť iba pri voľbe – podmienka nad parametrami **vlastného** výskytu (batéria stojanková → rohové ventily);
   * neplatí = riadok nevznikne. Chýba / null = vždy. (V skupine materiálu platí spolu s `ak`.)
   */
  podmienka?: PodmienkaVyskytu | null
  /**
   * text čipu „Ešte sa hodí“ pre vypnutú súčasť: súčasti s rovnakým `cip` tvoria jeden čip, ktorý zapne všetky
   * („Rohový ventil s montážou“); chýba = čip s názvom súčasti
   */
  cip?: string
  /**
   * súčasť nesie dlaždicu bez hlavného riadku (docs/KONFIGURATOR-PODLAHA.md §2.3): ✕ jej riadku v rozpočte odoberie
   * výskyt (nie iba vypne súčasť), hlavička dlaždice ukáže jej množstvo. Najviac jedna v dlaždici.
   */
  hlavna?: true
}

/**
 * Pri vlastnom množstve výskytu: `cleny` → prvý člen dlaždice dostane celé množstvo, ostatné 0; `miestnosti` → pri
 * `odhadPriVlastnom = 'stvorec'` round(4 × √q) (obvod štvorca), inak 0; `pocetMiestnosti` → 1 × koeficient.
 */
export type PravidloSucasti =
  /**
   * rovnaké ako hlavné množstvo; `krat` = počet na jednotku hlavného množstva (2 rohové ventily na kus), chýba = 1;
   * `rezerva` (%) a `delitel` (desatinný) – q = ⌈r2(hlavné × krat × (1 + rezerva)) ÷ deliteľ⌉ (soklové lišty: obvod
   * + 5 %, lišta má 2,4 m – docs/KONFIGURATOR-PODLAHA.md §2.3); `textDelitela` = „lišta má“
   */
  /**
   * `zParametra` = ešte × hodnota číselného parametra (`cislo`) tej istej dlaždice (dĺžka trasy na kus, dĺžka linky –
   * J-N2-1 = J-N5-3): q = ⌈r2(hlavné × krat × hodnota × (1 + rezerva)) ÷ deliteľ⌉
   */
  | { druh: 'hlavne'; krat?: Cislo; rezerva?: Cislo; delitel?: Cislo; textDelitela?: string; zParametra?: Id }
  /**
   * súčet hlavných množstiev výskytov zapnutých dlaždíc toho istého modulu so značkou `znacka` (Rozvody „podľa počtu
   * pripojení“); `tvary` = „1 pripojenie / 2 pripojenia / 5 pripojení“ pre vetu. `delitel` = počet ⌈N ÷ delitel⌉
   * (nahor, celé – „jeden istič na každé 4 zásuvky“), chýba = N; `zRiadkov` = N je súčet množstiev riadkov, ktoré
   * naozaj vznikli, zo súčastí so značkou `znacka` (`Sucast.znacky` – krabice pre sadru), nie kusov dlaždíc.
   * `ak` = iba výskyty, ktorých voľby spĺňajú podmienku (podložka iba pod podlahy, ktoré ju potrebujú), s rozpisom po
   * výskytoch; deliteľ smie byť desatinný (m² v balení); `textDelitela` = „jedno vystačí na“, `textMimo` = „má podložku
   * v sebe“ (docs/KONFIGURATOR-PODLAHA.md §2.3)
   */
  | {
      druh: 'kusyDlazdic'
      znacka: string
      tvary: [string, string, string]
      delitel?: Cislo
      zRiadkov?: true
      ak?: PodmienkaVyskytu
      textDelitela?: string
      textMimo?: string
    }
  /** časť hlavného (maľba: steny | stropy) – po odpočtoch */
  | { druh: 'cleny'; cleny: Id[] }
  /** sokel = obvod bez dverí vybraných miestností */
  | { druh: 'miestnosti'; velicina: VelicinaMiestnosti }
  /** prechodové lišty 0,9 × počet miestností */
  | { druh: 'pocetMiestnosti'; koeficient: Cislo }
  | { druh: 'pevne'; mnozstvo: Cislo }
  /** iba v skupine materiálu: spotreba z prác zdroja (kg na m², celé balenia) */
  | PravidloSpotreby

// --- materiál z prác (docs/KONFIGURATOR-MATERIAL.md §2.2) ------------------------------------------------------

/**
 * Podmienka nad jedným výskytom práce zdroja: jeho parametre (ako `PodmienkaVyskytu`) alebo zapnutá súčasť práce
 * (stierkovanie má sieťku). Vyhodnocuje sa nad hodnotami výskytu zdrojovej dlaždice.
 */
export type PodmienkaPrace =
  | { parameter: Id; je: Id[] }
  | { parameter: Id; znacka: string }
  | { parameter: Id; zapnuty: boolean }
  /** súčasť práce je zapnutá / vypnutá */
  | { sucast: Id; zapnuta: boolean }
  | { nie: PodmienkaPrace }
  | { vsetky: PodmienkaPrace[] }
  | { niektora: PodmienkaPrace[] }

/** Na čom sa meria spotreba – na každom vyhovujúcom výskyte práce zvlášť, potom sa sčíta. */
export type ZakladSpotreby =
  /** hlavné množstvo výskytu práce (m² obkladu, bm silikónu, ks drážok) */
  | { druh: 'mnozstvo' }
  /** dĺžka výskytu so zdrojom rozmer (priečka) */
  | { druh: 'dlzka' }
  /** veličina miestností výskytu práce (zdroj miestnosti), voliteľne iba miestnosti so značkou / bez značiek */
  | {
      druh: 'miestnosti'
      velicina: 'podlaha' | 'strop' | 'obvod' | 'steny' | 'obvodBezDveri'
      vyber: Extract<VyberMiestnosti, { druh: 'soZnackou' | 'bezZnaciek' }> | null
    }
  /**
   * raster z rozmerov každej miestnosti práce (kolo k25, R6 – SDK strop): rady idú pozdĺž strany `smer` (L), rozostup
   * `rozostup` m cez druhú stranu (S), prvý a posledný rad `odSteny` m od steny. Za miestnosť:
   * rady = max(1, ⌈(S − 2 · odSteny) ÷ rozostup⌉ + 1) · dĺžka = rady × L ·
   * body = rady × max(1, ⌈(L − 2 · odSteny) ÷ rozostupBodov⌉ + 1) (závesy). `meria` = čo je základ: m radov, počet radov
   * alebo počet bodov (`rozostupBodov` iba a vždy pri `body`). Miestnosť bez rozmeru a práca s vlastným množstvom = 0
   * a poznámka. Iba práca z miestností.
   */
  | {
      druh: 'raster'
      smer: 'dlhsia' | 'kratsia'
      rozostup: Cislo
      odSteny: Cislo
      meria: 'dlzka' | 'rady' | 'body'
      rozostupBodov?: Cislo
    }

export type NasobokSpotreby =
  /** pevné číslo s popisom („2“ · „strany“, „vrstvy“) */
  | { druh: 'cislo'; hodnota: Cislo; popis: string }
  /** podľa voľby parametra práce (hrúbka h3 → 3 mm); voľba mimo tabuľky → `inak` (null = príspevok 0) */
  | { druh: 'volbaPrace'; parameter: Id; hodnoty: Record<Id, Cislo>; inak: Cislo | null; jednotka: string }
  /**
   * číslo pri práci (kolo k25, R5): hodnota číselného parametra (`typ: 'cislo'`) výskytu zdrojovej práce – Poter: Hrúbka
   * 4,5 cm; `jednotka` do vety („cm“). Výskyt bez takého parametra = príspevok 0 a poznámka `bezHodnoty`; číslo mimo
   * `min` / `max` parametra sa ráta tak, ako je zadané (príznak `mimoRozsahu` pri násobku vo výpočte).
   */
  | { druh: 'cisloPrace'; parameter: Id; jednotka: string }

/**
 * Spotreba súčasti skupiny: na každý vyhovujúci výskyt práce základ × násobky × spotreba (pri `delit` ÷ spotreba)
 * + `navyse`; súčet s rezervou skupiny (`rezerva`) zaokrúhlený nahor na celé balenia (pri `zaVyskyt` za každý výskyt
 * zvlášť). Bez balenia množstvo v `jednotka` na 2 desatinné miesta.
 */
export type PravidloSpotreby = {
  druh: 'spotreba'
  zaklad: ZakladSpotreby
  /** na jednotku základu (5,5 kg na m²); pri `delit` základ ÷ spotreba (10 m² na liter, rozostup 0,6 m) */
  spotreba: Cislo
  delit: boolean
  /** jednotka potreby: „kg“, „l“, „m“, „m²“, „ks“ (výpočet slovami, veľkosť balenia) */
  jednotka: string
  /** parameter typu `cena` tej istej dlaždice: spotreba a balenie podľa zvoleného variantu (`VolbaCeny`) */
  variant: Id | null
  nasobky: NasobokSpotreby[]
  /** pripočíta sa ku každému výskytu s kladným základom (stojky: + 1) */
  navyse: Cislo | null
  /** celé balenia za každý výskyt zvlášť (stojky každej priečky), inak zo súčtu */
  zaVyskyt: boolean
  /** počíta sa s rezervou skupiny (parameter typu `rezerva`) */
  rezerva: boolean
  /** veľkosť balenia v `jednotka`; null = bez balenia (MJ riadku = jednotka) */
  balenie: Cislo | null
  /** „odporúčané pre veľký formát“ – voľba variantu, ktorá sa hodí k práci (pri pridaní skupiny sa zvolí, potom iba text) */
  odporucane: { volba: Id; ak: PodmienkaPrace; text: string }[]
  /**
   * riadok v rozpočte (kolo k25, R4): `jednotke` = v jednotke spotreby (bm, kg) – množstvo = celé balenia × veľkosť
   * balenia (18 m UD → 6 profilov po 3 m → 18 bm), cena položky za jednotku; iba s balením. Chýba = počet balení ako
   * doteraz (vrece, profil).
   */
  riadokV?: 'jednotke'
}

/** „Ako sa to ráta“ v zákazke – prepis spotreby a veľkosti balenia (pre jeden variant súčasti). */
export type PrepisSpotreby = { spotreba?: Cislo; balenie?: Cislo }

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
  /**
   * dlaždica má aspoň jeden výskyt (a je zapnutá; vec v kroku s mriežkou aspoň jeden kus); s `ak` aspoň jeden taký
   * výskyt (vec s kusmi) spĺňa podmienku nad svojimi voľbami („aspoň jeden nový vývod“); so `sMiestnostou` aspoň jeden
   * taký výskyt má miestnosť (kód) alebo vlastné množstvo (podlaha s miestnosťou – docs/KONFIGURATOR-PODLAHA.md §2.3)
   */
  | { dlazdica: Id; ak?: PodmienkaVyskytu; sMiestnostou?: true }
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

/**
 * Odporúčanie podľa stavu iného konfigurátora zákazky (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.5): modul musí byť
 * zapnutý a podmienka platiť nad jeho pripnutou revíziou a voľbami – iba na čítanie, riadky od neho nezávisia.
 */
export type PodmienkaInehoModulu = { modul: string; podmienka: PodmienkaStavu }

/**
 * „K búraniu sa hodí kontajner“ + odhad ceny a „Pridať“ (zapne dlaždicu). `vyskyt` = čo klik pridá (výskyt štartu cez
 * `pridajZoStartu`; chýba = zapnutie dlaždice), `tlacidlo` = text tlačidla (chýba = „Pridať“), `zKonfiguratora` =
 * odporúčanie sa ukáže, iba keď platí aj podmienka nad iným konfigurátorom.
 */
export type Odporucanie = {
  podmienka: PodmienkaStavu
  text: string
  dlazdica: Id
  zKonfiguratora?: PodmienkaInehoModulu
  vyskyt?: VyskytStartu
  tlacidlo?: string
  /** ďalšie výskyty toho istého kliku („Pridať oboje“ – drážkovanie aj pokládka) – jedno `pridajZoStartu` */
  aj?: VyskytStartu[]
  /** frázy agenta („podlozku a listy“) – normalizované; príkaz s frázou = klik na odporúčanie */
  frazy?: string[]
}

export type RychlyStart = {
  id: Id
  nazov: string
  ikona: Ikona
  vyskyty: VyskytStartu[]
  /**
   * „Materiál ku všetkým prácam“: skupina ku každej práci zdroja, ktorá v zákazke je (`vyskyty` sú prázdne);
   * `znacka` = iba riadky so značkou (ostatné súčasti vypnuté, skupina bez uplatnenej súčasti so značkou sa nepridá)
   */
  vsetkyZPrace?: { znacka: string | null }
  /** veta stíšenej karty, keď štart nemá čo pridať pre chýbajúce miestnosti („Zákazka nemá kuchyňu.“) */
  bezMiesta?: string
  /**
   * „Podľa zákazky“ (docs/KONFIGURATOR-REZIA.md J-N6-2): štart bez vlastných výskytov pridá každú dlaždicu s `kZakazke`,
   * ktorej väzba platí nad obsahom zákazky (poradie krokov, nie skrytú, nie už pridanú)
   */
  podlaZakazky?: true
  /** frázy agenta („kupelna so sprchou“, „vsetky spotrebice do kuchyne“) – normalizované; príkaz s frázou = klik na štart */
  frazy?: string[]
}

/** Hodnota parametra vo výskyte: voľba | prepínač | číslo | text / farba. */
export type HodnotaParametra = Id | boolean | Cislo | string

/** Hodnota parametra v rýchlom štarte: pevná alebo dlhšia strana (prvej) miestnosti výskytu (dĺžka steny). */
export type HodnotaStartu = HodnotaParametra | { z: 'dlhsiaStranaMiestnosti' }

export type VyskytStartu = {
  dlazdica: Id
  /** null = predvolené miestnosti dlaždice */
  miestnosti: VyberMiestnosti | null
  parametre: Record<Id, HodnotaStartu>
  /**
   * kusy: pevne, podľa návrhu dlaždice alebo podľa zvyčajných počtov (`Dlazdica.zvycajne` v každej miestnosti výberu,
   * `miestnosti: null` = všetky miestnosti zákazky; miestnosti s 0 sa vynechajú); null = predvolené
   */
  mnozstvo: { druh: 'pevne'; hodnota: Cislo } | { druh: 'navrh' } | { druh: 'zvycajne' } | null
  /** výskyt sa vloží, iba ak podmienka platí nad voľbami po ostatných výskytoch štartu (skrinka iba pri internete) */
  ak?: PodmienkaStavu
  /**
   * výskyt podľa prepojenia dlaždice (`Dlazdica.prepojenie`): jeden výskyt za každú mapovanú voľbu s miestnosťami
   * výskytov iného konfigurátora (docs/KONFIGURATOR-PODLAHA.md §2.3); `miestnosti` sa vtedy neberú
   */
  podlaPrepojenia?: true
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
  /**
   * iba v názve súčasti skupiny materiálu: názov položky cenníka riadku zo snímky (`SnimkaCeny.nazov`), bez položky
   * názov zvoleného variantu, inak názov súčasti
   */
  | { material: true }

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
  /**
   * predaj / MJ položky s vlastnou prirážkou (`katalog_polozka.vlastna_prirazka`: round4(nákup × (1 + vlastná))) –
   * iba pri definícii s `predajZCennika` (riadok `own`, §3.3); chýba = predaj podľa prirážky konfigurátora
   */
  predaj?: Cislo
  /**
   * názov položky cenníka z času výberu – iba pri položkách, ktorých názov ide do riadku (`{ material: true }`, zlúčený
   * riadok pri `zlucitRiadky`); chýba = názov sa do riadku neberie
   */
  nazov?: string
  /**
   * údaje položky cenníka z času výberu (výrobca, dekor, rozmer, kód – `udajeCennika`) – iba pri definícii
   * s `udajeDoRiadku` (riadok ich prenesie do `polozka.udaje`); chýba = riadok bez údajov
   */
  udaje?: Record<string, string>
}

/** Prepis ceny v zákazke: predaj / MJ pred príplatkom a nákup (null = z cenníka zo snímky). */
export type PrepisCeny = { predajMj: Cislo; nakupMj: Cislo | null }

/**
 * `ako` = „Ako sa to ráta“ (iba spotreba v skupine): prepis spotreby a balenia podľa zvoleného variantu (kľúč = id
 * voľby variantu, `'-'` = súčasť bez variantu) – po prepnutí na iný variant sa neuplatní, po návrate platí znova.
 */
export type StavSucasti = {
  zapnuta?: boolean
  mnozstvo?: Cislo
  ako?: Record<string, PrepisSpotreby>
  /** „4 m na kus“ v zákazke – prepis `hlavne.krat` (iba upraviteľná súčasť s `krat`) */
  krat?: Cislo
  /**
   * „1 na každé [5]“ / „jedno vystačí na [15] m²“ / „lišta má [2,4] m“ v zákazke – prepis `kusyDlazdic.delitel` alebo
   * `hlavne.delitel` (iba upraviteľná súčasť s deliteľom), kladné číslo (pri kusoch celé 1 – 999)
   */
  delitel?: Cislo
  /** „+ [5] %“ v zákazke – prepis `hlavne.rezerva` (iba upraviteľná súčasť s rezervou), 0 – 100 */
  rezerva?: Cislo
}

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
  /**
   * zdroj `kusyVMiestnostiach`: kusy po miestnostiach a „Inde“ (pri tomto zdroji ostáva `miestnosti: []`, `kusy`,
   * `vlastne`, `rozmer` null); chýba = žiadny kus
   */
  rozmiestnenie?: Rozmiestnenie
  /**
   * hlavný riadok výskytu sa neráta („podlahu kupuje klient“) – množstvo, miestnosti, súčasti aj to, čo sa z výskytu
   * ráta (kusy dlaždíc, odvodené množstvo), ostávajú (docs/KONFIGURATOR-PODLAHA.md §2.3)
   */
  hlavnyVypnuty?: true
  /** odvodené množstvo: KÓDY miestností zjednotenia, ktoré sa nerátajú (Chodba bez líšt); prázdne = pole chýba */
  vynechane?: string[]
  /**
   * zdroj `plochyPrace`: id výskytov práce zdrojového konfigurátora, ktorých m² výskyt ráta (zoradené, bez duplicít);
   * id, ktoré tam už nie je (zaniknutá plocha), sa neráta. Prázdne = pole chýba.
   */
  plochy?: string[]
}

export type StavDlazdice = { zapnuta: boolean; vyskyty: Vyskyt[] }

/** Vlastná voľba zákazky (id `x-<uuid>`), vlastnosti podľa `VlastnaVolbaDef` parametra. */
export type VolbaZakazky = VolbaCeny | VolbaPriplatku | VolbaVysky

/** `kusyVeci` = množstvo = kusy výskytu `VlastnaDlazdica.vyskyt` (vlastná položka veci, „× počet kusov“). */
export type ZdrojVlastnejPrace = 'kusy' | 'rucne' | 'kusyVeci' | { velicina: 'podlaha' | 'steny' | 'strop' | 'obvod' }

/**
 * „Vlastná práca“ v zákazke: dlaždica s jedným výskytom; cena = položka cenníka alebo prepis pod jej id. `skupina` =
 * „+ Vlastný materiál“ vnútri skupiny materiálu (riadky idú hneď za skupinu a vznikajú iba pri aktívnej skupine
 * s existujúcou prácou) alebo id dlaždice veci; `vyskyt` = „+ Vlastná položka“ vnútri editora veci (riadok patrí
 * výskytu – vzniká iba pri jeho aktívnom výskyte; so zdrojom `kusyVeci` × jeho kusy, s jeho miestnosťami v názve).
 */
export type VlastnaDlazdica = { id: string; krok: Id; nazov: string; mj: string; katalog: Uuid | null; mnozstvo: ZdrojVlastnejPrace; skupina?: Id; vyskyt?: string }

export type KonfigModulu = {
  /** pripnutá revízia definície */
  definiciaId: Uuid
  /** vypnutá dlaždica si pamätá výskyty (ako ukážka) */
  dlazdice: Record<string, StavDlazdice>
  /** kľúč `<dlazdica>.<parameter>` */
  vlastneVolby: Record<string, VolbaZakazky[]>
  vlastneDlazdice: VlastnaDlazdica[]
  /**
   * kľúč `<dlazdica>.<parameter>.<volba>`, `<dlazdica>` alebo `<dlazdica>/<sucast>`; pri `prepisPodlaPolozky` definície
   * `k-<uuid položky cenníka>` (cena platí pre položku v celom module)
   */
  prepisyCien: Record<string, PrepisCeny>
  /** snímka cenníka (položky, ktoré výskyty používajú) */
  ceny: Record<Uuid, SnimkaCeny>
  /**
   * potrebný výkon na m³ v tejto zákazke (kolo k25, R7) – pre celý konfigurátor, kladné číslo; chýba = predvolené
   * z definície (`DefiniciaKonfiguratora.vykonNaM3`)
   */
  vykonNaM3?: Cislo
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

/** `own` = položka s vlastnou cenou pri `predajZCennika` (prirážka podľa cenníka v `vlastnaPrirazka`). */
export type RezimGenerovaneho = 'inherit' | 'list' | 'fixed' | 'own'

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
  /** iba režim `own`: prirážka položky s vlastnou cenou (predaj ÷ nákup − 1, 10 desatinných miest) */
  vlastnaPrirazka?: Cislo
  /** iba zlúčený riadok (`zlucitRiadky`): časti, z ktorých sa skladá (do položky nejde) */
  zlozenie?: CastRiadku[]
  /** iba definícia s `udajeDoRiadku`: údaje položky cenníka zo snímky (do `polozka.udaje`) */
  udaje?: Record<string, string>
}

/** Odkiaľ je cena: z cenníka, príklad (cena z ukážky), upravená v zákazke, doplnená v zákazke, vlastná voľba, bez ceny. */
export type ZdrojCeny = 'cennik' | 'priklad' | 'upravene' | 'doplnene' | 'vlastna' | 'chyba'

export type CenaVyskytu = {
  /** kľúč prepisu, pod ktorý ide zadaná cena (`<dlazdica>.<parameter>.<volba>`, `<dlazdica>` alebo `k-<uuid položky>`) */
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
  /**
   * kľúč prepisu ceny súčasti (`<dlazdica>/<sucast>`; spotreba s variantom a cenou podľa parametra:
   * `<dlazdica>.<variant>.<voľba>` – cena sa viaže na výrobok)
   */
  klucCeny: string
  zdrojCeny: ZdrojCeny
  katalog: Uuid | null
  /**
   * v skupine materiálu: aspoň jeden výskyt práce spĺňa `Sucast.ak` (a platí `Sucast.podmienka`); mimo skupiny iba pri
   * súčasti s `podmienka` – platí nad voľbami výskytu. Chýba = uplatnená. Neuplatnená súčasť sa neukáže a nič nevyrobí.
   */
  uplatnena?: boolean
  /** iba v skupine materiálu: výpočet spotreby (pravidlo `spotreba` uplatnenej súčasti), inak null */
  vypocet?: VypocetSpotreby | null
  /**
   * iba pravidlo `kusyDlazdic`: počet (súčet kusov zapnutých dlaždíc so značkou), tvary vety a rozpis po dlaždiciach
   * definície so značkou v poradí definície (aj s počtom 0 – „rátajú sa: WC závesné, Umývadlo …“; skrytá iba s kusmi)
   */
  zDlazdic?: {
    pocet: Cislo
    tvary: [string, string, string]
    dlazdice: { id: Id; nazov: string; pocet: Cislo }[]
    /** iba pravidlo s deliteľom: použitý deliteľ (zákazka → definícia), definícia a či je upravený („pôvodne 1 na 4“) */
    delitel?: { hodnota: Cislo; povodne: Cislo; upravene: boolean }
    /** N = riadky súčastí so značkou, ktoré naozaj vznikli (`zRiadkov`); `dlazdice` = ich súčty po dlaždiciach */
    zRiadkov?: true
    /**
     * iba pravidlo s `ak`: rozpis po výskytoch dlaždíc so značkou (hlavné množstvo s rezervou) – `rata: false` = výskyt
     * podmienku nespĺňa („Vinyl SPC má podložku v sebe“)
     */
    vyskyty?: { vyskyt: string; dlazdica: Id; pocet: Cislo; rata: boolean }[]
  }
  /** iba upraviteľná súčasť s `hlavne.krat`: použité množstvo na kus, definícia a či je upravené („4 m na kus“) */
  naKus?: { krat: Cislo; povodne: Cislo; upravene: boolean }
  /** iba pravidlo `hlavne` so `zParametra`: číselný parameter výskytu, ktorým sa násobí („5 m trasy na kus“) */
  zParametra?: { parameter: Id; nazov: string; hodnota: Cislo; jednotka: string }
  /**
   * iba pravidlo `hlavne` s rezervou alebo deliteľom: základ (hlavné × krat), dĺžka s rezervou (2 desatinné miesta) a
   * použité čísla pravidla („20 ks – obvod 43,60 m + [5] % · lišta má [2,4] m“)
   */
  zHlavneho?: { zaklad: Cislo; sRezervou: Cislo; rezerva?: CisloPravidla; delitel?: CisloPravidla }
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
  /**
   * iba skupina materiálu (chýba pri ostatných dlaždiciach): práca zdroja, z ktorej sa materiál ráta – `existuje` =
   * aspoň jeden výskyt práce spĺňa `zPrace.ak` (aj s množstvom 0); inak je skupina stíšená a nič nevyrobí
   */
  praca?: { existuje: boolean; dlazdica: Id; nazov: string; mnozstvo: Cislo; mj: string; vyskyty: number }
  /** iba skupina materiálu: odporúčané voľby variantov podľa prác („odporúčané pre veľký formát“) – iba text */
  odporucane?: { parameter: Id; volba: Id; text: string }[]
  /**
   * iba zdroj `kusyVMiestnostiach`: kusy „Inde“ vrátane kusov zo zaniknutých miestností (`zOdobratych` – kódy, ktoré
   * v zákazke nie sú); `miestnosti` má rozpis po existujúcich miestnostiach (hodnota = počet kusov)
   */
  inde?: { kusy: Cislo; zOdobratych: Cislo }
  /** iba rezerva výskytu (parameter typu rezerva pri zdroji `miestnosti`): percento a súčet miestností pred rezervou */
  rezerva?: { percento: Cislo; zaklad: Cislo }
  /** iba odvodené `pocetMiestnosti`: návrh podľa miestností (aj pri vlastnom množstve – „upravené · návrh 4“) */
  navrh?: Cislo
  /** iba výskyt s neprázdnym `Vyskyt.vynechane`: vynechané existujúce miestnosti zjednotenia (čipy „Kde“ vypnuté) */
  vynechane?: RozpisMiestnosti[]
  /** hlavný riadok sa neráta (`Vyskyt.hlavnyVypnuty`) */
  hlavnyVypnuty?: true
  /**
   * iba zdroj `plochyPrace`: vybrané existujúce plochy (výskyty práce zdroja) v poradí zdroja – krátky popis a m² plochy,
   * kódy jej miestností; `zanikle` = koľko vybraných plôch už v zdroji nie je (iba keď > 0)
   */
  plochy?: { vyskyt: string; kratko: string; mnozstvo: Cislo; mj: string; miestnosti: string[] }[]
  zanikle?: number
  /**
   * iba víťazná voľba ceny s balením (`VolbaCeny.balenie`) pri zdroji `miestnosti` / `plochyPrace` (J-N1-2): veľkosť
   * balenia, počet balení a množstvo pred zaokrúhlením na celé balenia
   */
  balenie?: { balenie: Cislo; pocet: Cislo; pred: Cislo }
}

export type ChybaGenerovania = {
  /** `chybaZdroj` = chýba stav zdrojového konfigurátora (volajúci zabudol `zdroje`); `zavislyZdroj` = zdroj sám závisí */
  kod: 'neznamaDlazdica' | 'neznamaVolba' | 'neznamyKrok' | 'duplicitnyVyskyt' | 'chybaZdroj' | 'zavislyZdroj'
  dlazdica: string
  vyskyt: string | null
  sprava: string
}

// --- materiál z prác: vstup a výpočet (docs/KONFIGURATOR-MATERIAL.md §2.2, §3) -----------------------------------

/**
 * Stav zdrojového konfigurátora v zákazke (`zdrojeGenerovania`); generátor z neho spočíta práce (výskyty) sám tým
 * istým kódom. `definicia` = pripnutá revízia zdroja (null iba bez volieb).
 */
export type ZdrojPrac = { zapnuty: boolean; definicia: DefiniciaKonfiguratora | null; konfig: KonfigModulu | null }

/** Výskyt práce zdroja pre materiál (`praceZdroja`). */
export type VyskytPrace = {
  vyskyt: string
  /** hlavné množstvo výskytu (2 desatinné miesta) a jeho MJ */
  mnozstvo: Cislo
  mj: string
  /** krátky popis výskytu („60 × 60 · Kúpeľňa, WC“) */
  kratko: string
  /** dĺžka (zdroj rozmer), inak null */
  dlzka: Cislo | null
  /** kódy miestností výskytu (zdroj miestnosti bez vlastného množstva, odvodené množstvo) */
  miestnosti: string[]
  /** výskyt má vlastné množstvo – veličiny miestností sa nedajú zistiť */
  vlastne: boolean
  /** hodnoty parametrov výskytu práce (aj skrytých) */
  hodnoty: HodnotyVyskytu
  /** zapnuté súčasti práce */
  sucasti: ReadonlySet<Id>
  /** číselné parametre výskytu mimo rozsahu `min` / `max` (kolo k25, R5) – iba keď nejaký je */
  mimoRozsahu?: Id[]
}

/**
 * Raster jednej miestnosti (základ `raster`, kolo k25 R6): strana pozdĺž radov (L) a cez rady (S), počet radov, dĺžka
 * radov (rady × L), body (iba `meria: 'body'`) a hodnota základu; miestnosť bez rozmeru má všetko 0 a `bezRozmeru`.
 */
export type RozpisRastra = {
  kod: string
  nazov: string
  bezRozmeru: boolean
  pozdlz: Cislo
  cez: Cislo
  rady: Cislo
  dlzka: Cislo
  /** body v jednom rade (iba `meria: 'body'`) – „7 radov × 6 ks“ */
  naRad: Cislo | null
  body: Cislo | null
  hodnota: Cislo
}

/** Príspevok jedného výskytu práce do spotreby (výpočet slovami). */
export type PrispevokSpotreby = {
  vyskyt: string
  /** krátky popis výskytu práce */
  kde: string
  zaklad: Cislo
  /** „m²“, „m“, „ks“ … */
  jednotkaZakladu: string
  /** použité násobky („2 strany“, „10 cm“); `mimoRozsahu` = číslo pri práci mimo rozsahu parametra (kolo k25) */
  nasobky: { hodnota: Cislo; popis: string; mimoRozsahu?: true }[]
  navyse: Cislo | null
  /** potreba výskytu v jednotke pravidla (pred rezervou) */
  potreba: Cislo
  /** celé balenia výskytu – iba pri `zaVyskyt` */
  balenia: Cislo | null
  /** prečo je príspevok 0: vlastné množstvo práce, práca bez rozmeru, voľba bez hodnoty násobku */
  poznamka: 'bezMiestnosti' | 'bezRozmeru' | 'bezHodnoty' | null
  /** iba základ `raster` (kolo k25): rozpis po miestnostiach výskytu práce */
  raster?: RozpisRastra[]
}

/** Výpočet spotreby súčasti skupiny (`vypocetSpotreby`) – štruktúra pre výpočet slovami a „Ako sa to ráta“. */
export type VypocetSpotreby = {
  prispevky: PrispevokSpotreby[]
  /** použitá spotreba (prepis → variant → pravidlo) */
  spotreba: Cislo
  delit: boolean
  jednotka: string
  /** súčet potrieb výskytov (pred rezervou) */
  potreba: Cislo
  /** percento rezervy, iba ak sa uplatní (pravidlo s rezervou a percento > 0), inak null */
  rezerva: Cislo | null
  /** potreba × (1 + rezerva) */
  sRezervou: Cislo
  /** použitá veľkosť balenia (prepis → variant → pravidlo); null = bez balenia */
  balenie: Cislo | null
  /** množstvo riadku: počet balení (bez balenia potreba s rezervou na 2 desatinné miesta) */
  mnozstvo: Cislo
  /** MJ riadku */
  mj: string
  /** počet je ručne prepísaný (počítadlo) – `mnozstvo` je ručný počet */
  rucne: boolean
  /** spotreba alebo balenie sú upravené v zákazke („Ako sa to ráta“) */
  upravene: boolean
  /**
   * iba riadok v jednotke spotreby (`riadokV: 'jednotke'`, kolo k25 R4): počet celých balení – `mnozstvo` je potom
   * balenia × veľkosť balenia („18 bm = 6 profilov po 3 m“)
   */
  balenia?: Cislo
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

/**
 * Položka cenníka, na ktorú definícia odkazuje (názov a MJ pre rozhranie a odkaz „Upraviť v cenníku“); `udaje` = druhý
 * riadok karty (výrobca · dekor · rozmer, iba vyplnené – pole chýba, keď nie je nič), `obrazok` = id obrázka položky
 * (`/api/cennik/obrazok/<id>`, pole chýba bez obrázka) – docs/KONFIGURATOR-PODLAHA.md §2.3. Do volieb sa neukladajú.
 */
export type PolozkaDefinicie = { nazov: string; mj: string; aktivna: boolean; udaje?: { vyrobca?: string; popis?: string; rozmer?: string }; obrazok?: string | null }
