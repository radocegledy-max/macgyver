/**
 * Typy výstupov Správy pre obrazovky (cenník, dodávatelia, číselníky, konfigurátory, texty ponuky, história zmien).
 * Bez serverových závislostí – importuje ich UI aj server. Čísla sú desatinné reťazce (`Cislo`), dátumy `YYYY-MM-DD`,
 * časy ISO 8601. Prehľad funkcií je v docs/sprava-rozhranie.md.
 */
import type { ViesJson } from '@/lib/vies/typy'
import type { CenaCennika, PoctyFiltrov, PolozkaCennikaZaklad, RezimCennika, ZakladCeny } from '@/lib/cennik'
import type { ObrazokCennika, ObrazokPolozky } from '@/lib/cennik/obrazok'
import type { Cislo, Platba, Termin } from '@/lib/kalkulacia'
import type { Operacia, VysledokUlozenia } from '@/lib/operacie'
import type { BeznaVymera, PolozkaZostavy } from '@/lib/zostavy/typy'

/** Posledná zmena riadku: kedy (ISO) a kto (meno; null = systém, import alebo zmazaný používateľ). */
export type Zmenene = { kedy: string; kto: string | null }

export type DodavatelOdkaz = { id: string; nazov: string }

/** Dodávateľ vo filtri konfigurátora: deaktivovaný v Správe (s položkami v cenníku) je označený a na konci. */
export type DodavatelFiltra = DodavatelOdkaz & { aktivny: boolean }

/** Stránkovaný zoznam. */
export type Strana<T> = { polozky: T[]; spolu: number; strana: number; naStranu: number; pocetStran: number }

/**
 * Počty pri filtroch obrazovky Cenník (`poctyCennika`): koľko položiek dá každá hodnota filtra pri ostatných zvolených
 * filtroch, súhrn (aktívne, z nich bez ceny) a kódy väzieb na výmery použité v cenníku.
 */
export type PoctyCennika = PoctyFiltrov & {
  suhrn: { aktivne: number; bezCeny: number }
  vazby: string[]
}

// ---------------------------------------------------------------------------------------------------------------
// Cenník
// ---------------------------------------------------------------------------------------------------------------

/** Cena v histórii cien položky. */
export type CenaPolozkyCennika = CenaCennika & {
  dodavatel: DodavatelOdkaz | null
  /** zákazka, z ktorej cena prišla („Uložiť do cenníka“, seed) */
  zdrojZakazka: { id: string; nazov: string } | null
  /** meno toho, kto cenu zapísal (null = systém / import) */
  vytvoril: string | null
}

/** Riadok cenníka (obrazovka Cenník). */
export type PolozkaCennika = {
  id: string
  kod: string | null
  nazov: string
  mj: string
  /** voľný popis (číta ho AI); do zákazky sa prenášajú `udaje` */
  popis: string
  modulKod: string | null
  /** názov sekcie, prázdny = nezaradená */
  sekcia: string
  /** výrobca, popis (materiál), typ, orientácia, rozmer, kodProduktu, profesia */
  udaje: Record<string, string>
  poradie: number
  /** null = 1 */
  predvoleneMnozstvo: Cislo | null
  predvolenaVazba: string | null
  /** interná poznámka */
  poznamka: string
  dodavatel: DodavatelOdkaz | null
  /** obrázok položky (bez dát – načíta ho `adresaObrazka(id)`), null = bez obrázka */
  obrazok: ObrazokCennika | null
  aktivna: boolean
  /** aktuálna cena (posledná s platnosťou ≤ dnes), null = bez ceny */
  cena: CenaPolozkyCennika | null
  /** cena s budúcou platnosťou (najbližšia), null = nie je */
  buducaCena: CenaPolozkyCennika | null
  /** režim, ktorý dostane položka zákazky (`list` / `inherit` / `bezCeny`) */
  rezim: RezimCennika
  /** predvolená prirážka modulu (Správa → Konfigurátory, inak Nastavenia), pri ktorej je počítaný predaj */
  prirazka: Cislo
  /** efektívny nákup / MJ (pri `list` = cenník × (1 − rabat)) */
  nakupMj: Cislo | null
  /**
   * predaj / MJ pri predvolenej prirážke modulu (počíta engine); v konfigurátore s predajom z cenníka pri vlastnej
   * prirážke položky nákup × (1 + vlastná)
   */
  predajMj: Cislo | null
  /**
   * iba konfigurátor, ktorého aktívna definícia predáva podľa cenníka (04 Elektroinštalácia – docs/KONFIGURATOR-
   * ELEKTROINSTALACIA.md §10.1 bod 11): vlastná prirážka položky (podiel, 0,38 = 38 %), null = prirážka konfigurátora.
   * Pole chýba = konfigurátor vlastnú prirážku neberie (pole „Prirážka“ ani údaj sa v cenníku neukážu).
   */
  vlastnaPrirazka?: Cislo | null
  /**
   * aktívna definícia konfigurátora berie cenu z cenníka dodávateľa ako nákup (`cennikAkoNakup`, kolo k25 R3): pri
   * cenníkovej cene je `nakupMj` cenník − rabat a `predajMj` nákup × (1 + prirážka), ako riadok v zákazke (režim ostáva
   * `list`); pole chýba = predaj cenníkovej ceny je cenníková cena
   */
  cennikAkoNakup?: true
  /** počet zákaziek (aj archivovaných a vzoru), ktorých niektorá verzia položku obsahuje */
  pouzitaVZakazkach: number
  /** počet zostáv konfigurátorov s touto položkou (položka zo zostavy sa nedá zmazať, iba archivovať) */
  pouzitaVZostavach: number
  verziaRiadku: number
  zmenene: Zmenene
}

export type ZakazkaSPolozkou = { id: string; nazov: string; archivovana: boolean; poslednaVerzia: number }

/** Zostava, v ktorej je položka cenníka (odkaz do nastavení konfigurátora). */
export type ZostavaSPolozkou = { id: string; nazov: string; modulKod: string }

/**
 * Detail položky cenníka: história cien (najnovšia prvá), zákazky, ktoré ju používajú (najviac 50), a zostavy
 * konfigurátorov, v ktorých je.
 */
export type DetailPolozkyCennika = PolozkaCennika & { ceny: CenaPolozkyCennika[]; zakazky: ZakazkaSPolozkou[]; zostavy: ZostavaSPolozkou[] }

/** Výsledok hromadnej akcie: koľko položiek sa zmenilo a ktoré sa preskočili a prečo. */
export type VysledokHromadnejAkcie = { zmenene: number; preskocene: { id: string; nazov: string; dovod: string }[] }

// ---------------------------------------------------------------------------------------------------------------
// Konfigurátor (výber z cenníka)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Položka cenníka pre konfigurátor – priamo vstup `polozkaZCennika` (lib/cennik). Nesie nákup (prehliadač
 * rozpočtára); do náhľadu Pre klienta ani PDF sa nedostane (tie sa skladajú zo zákazky na serveri).
 */
export type PolozkaKonfiguratora = PolozkaCennikaZaklad & {
  kod: string | null
  modulKod: string
  sekcia: string
  poradie: number
  /** dátum platnosti aktuálnej ceny, null = bez ceny */
  cenaPlatiOd: string | null
  rezim: RezimCennika
  /** efektívny nákup / MJ */
  nakupMj: Cislo | null
  /** predaj / MJ pri prirážke, s ktorou bol cenník načítaný */
  predajMj: Cislo | null
  /** cena platí dlhšie, než je nastavené upozornenie na starú cenu (Správa → Ceny a prirážky); bez upozornenia false */
  staraCena: boolean
  /** obrázok položky (náhľad na karte), null = bez obrázka */
  obrazok: ObrazokPolozky | null
}

export type SekciaKonfiguratora = {
  /** kľúč sekcie (`klucSekcie`; nezaradené = '') */
  kluc: string
  /** názov sekcie; nezaradené = '' */
  nazov: string
  /** id šablóny sekcie; null = sekcia mimo šablóny alebo nezaradené */
  sablonaId: string | null
  nezaradene: boolean
  polozky: PolozkaKonfiguratora[]
}

/** Cenník modulu pre konfigurátor: sekcie v poradí šablóny (aj prázdne) + sekcie mimo šablóny + nezaradené. */
export type CennikModulu = {
  modulKod: string
  /** prirážka, pri ktorej je počítaný `predajMj` */
  prirazka: Cislo
  /** dátum, ku ktorému sú ceny aktuálne */
  datum: string
  sekcie: SekciaKonfiguratora[]
  /** dodávatelia položiek modulu (filter): aktívni podľa názvu, za nimi deaktivovaní v Správe */
  dodavatelia: DodavatelFiltra[]
  pocetPoloziek: number
  /**
   * upozornenie na starú cenu: po koľkých mesiacoch a hranica (cena platná od skoršieho dňa je stará, `staraCena`
   * pri položke); null = vypnuté
   */
  staraCena: { mesiacov: number; hranica: string } | null
}

/** Výsledok „Uložiť do cenníka“ z položky zákazky. */
export type VysledokUlozeniaDoCennika = {
  katalogPolozkaId: string
  /** id nového cenového záznamu; null = cena sa nezmenila (alebo položka zákazky cenu nemá) */
  cenaId: string | null
  /** true = vznikla nová položka cenníka */
  novaPolozka: boolean
  /**
   * Operácia, ktorá zapíše odkaz na cenník do položky zákazky (`polozka.uprav` s `katalogPolozkaId`); prázdne =
   * položka odkaz už má. Bez `zapisatOdkaz` ju klient vykoná sám (`obchod.vykonaj`) – Späť a ukladanie ako pri
   * každej zmene.
   */
  operacie: Operacia[]
  /** výsledok uloženia dávky, ak sa odkaz zapísal na serveri (`zapisatOdkaz`); inak null */
  ulozenie: VysledokUlozenia | null
  /**
   * veta pre používateľa pri položke s vlastnou prirážkou (konfigurátor s predajom z cenníka – 04): nákup ostal,
   * zmenila sa prirážka položky („… nákup ostáva 0,8777 €, vlastná prirážka položky je teraz 48,11 % …“); inak chýba
   */
  sprava?: string
}

// ---------------------------------------------------------------------------------------------------------------
// Import cenníka
// ---------------------------------------------------------------------------------------------------------------

export type ZmenaPolaImportu = { pole: string; popis: string; stara: string; nova: string }

export type RiadokImportuNovy = {
  riadok: number
  nazov: string
  modulKod: string
  kod: string | null
  sekcia: string
  mj: string
  cena: (ZakladCeny & { platnostOd: string }) | null
  upozornenia: string[]
  /** rabat ceny je predvolený rabat dodávateľa (v súbore nebol); null = nie */
  rabatDodavatela: RabatDodavatelaImportu | null
  /**
   * cena platí až od budúceho dňa (kolo k24 b-B5) – nákup po rabate a predaj, ktoré vtedy vzniknú; dovtedy je nová
   * položka bez ceny. Chýba = cena platí hneď (alebo bez ceny).
   */
  buduca?: { platnostOd: string; nakupMj: Cislo | null; predajMj: Cislo | null }
}

/** Predvolený rabat dodávateľa, ktorý import použil pri cenníkovej cene bez rabatu. */
export type RabatDodavatelaImportu = { dodavatel: string; rabat: Cislo }

export type RiadokImportuZmeneny = {
  riadok: number
  katalogPolozkaId: string
  nazov: string
  modulKod: string | null
  /** zmenené polia (cena ako „Cena“ so starou a novou hodnotou) */
  rozdiel: ZmenaPolaImportu[]
  upozornenia: string[]
  /** rabat novej ceny je predvolený rabat dodávateľa (v súbore nebol); null = nie */
  rabatDodavatela: RabatDodavatelaImportu | null
  /**
   * predaj / MJ pred zmenou ceny a po nej (prirážka konfigurátora alebo vlastná prirážka položky – ako cenník); iba
   * pri zmenenej cene (kolo k23 b-B1)
   */
  predaj?: { stary: Cislo | null; novy: Cislo | null }
}

/**
 * Riadok, v ktorom sa „Predaj / MJ“ zo súboru líši od predaja, ktorý z neho vznikne (kolo k23 b-B1): stĺpec sa
 * neimportuje – predaj sa počíta z nákupu a prirážky. `bude` null = položka bude bez ceny.
 */
export type PredajZoSuboruImportu = { riadok: number; nazov: string; vSubore: Cislo; bude: Cislo | null }

/**
 * Ponúknuté premenovanie (kolo k21 B9): riadok novej položky (`riadok`, nový `nazov`) a existujúca položka toho istého
 * konfigurátora, ktorá v súbore chýba (`katalogPolozkaId`, `staryNazov`); `rozdiel` = čo sa pri premenovaní zmení
 * (názov, cena …). Bez voľby ostáva riadok novou položkou (je aj v `nove`).
 */
export type RiadokImportuPremenovany = RiadokImportuZmeneny & { staryNazov: string }

export type NahladImportuCennika = {
  nazovSuboru: string
  /** rozpoznané stĺpce (hlavičky zo súboru) a stĺpce, ktoré import nepozná (ignorujú sa) */
  stlpce: { rozpoznane: string[]; ignorovane: string[] }
  nove: RiadokImportuNovy[]
  zmenene: RiadokImportuZmeneny[]
  /** jednoznačné páry „premenovať X na Y?“ – použijú sa iba na voľbu v náhľade (`pouziImportCennika(…, premenovat)`) */
  premenovania: RiadokImportuPremenovany[]
  bezZmeny: { riadok: number; katalogPolozkaId: string; nazov: string }[]
  chybne: { riadok: number; nazov: string; dovod: string }[]
  /** dodávatelia zo súboru, ktorí v Správe nie sú – použitie importu ich založí (názov, počet platných riadkov), podľa názvu */
  noviDodavatelia: { nazov: string; pocetRiadkov: number }[]
  /** ukážkové riadky vzoru importu (kód „UKAZKA-…“) – import ich vynechá (kolo k23 b-C6) */
  ukazky?: { riadok: number; nazov: string }[]
  /** riadky s iným „Predaj / MJ“, než aký vznikne – stĺpec sa neimportuje (kolo k23 b-B1) */
  predajZoSuboru?: PredajZoSuboruImportu[]
  /** ceny s DPH v súbore (voľba „Ceny v súbore sú s DPH“ alebo stĺpec „S DPH“ – kolo k25 R1); chýba = všetko bez DPH */
  dph?: DphImportu
  /** odtlačok plánu zmien – `pouziImportCennika` ho porovná, aby sa použilo presne to, čo bolo v náhľade */
  odtlacok: string
}

/**
 * Ceny s DPH v náhľade importu (kolo k25 R1): sadzba z Nastavení, počet riadkov s cenou s DPH (prepočítajú sa na cenu
 * bez DPH) a prvé z nich s oboma cenami. `zExportu` = súbor je export z aplikácie (má stĺpce iba z exportu, napr.
 * „Predaj / MJ“) bez stĺpca „S DPH“ – ceny v ňom sú bez DPH a voľba sa neuplatní.
 */
export type DphImportu = {
  sadzba: Cislo
  pocet: number
  priklady: { riadok: number; nazov: string; sDph: Cislo; bezDph: Cislo }[]
  zExportu: boolean
}

/**
 * Rozpracovaná zákazka s položkou cenníka (kolo k23 b-B4): názov a číslo rozpracovanej verzie – „P5b O v2“ (pri prvej
 * verzii bez čísla).
 */
export type RozpracovanaZakazka = { id: string; nazov: string; verzia: number }

export type VysledokImportuCennika = {
  nove: number
  zmenene: number
  /** premenované existujúce položky (voľba v náhľade – kolo k21 B9) */
  premenovane: number
  bezZmeny: number
  chybne: number
  noveCeny: number
  /** počet založených dodávateľov */
  noviDodavatelia: number
  /** dávka importu na „Vrátiť import“ (`vratZmenuCennika`); null = import nič nezapísal (kolo k23 b-B4) */
  davka?: string | null
  /** rozpracované zákazky, v ktorých sú položky so zmenenou cenou (kolo k23 b-B4) */
  zakazky?: RozpracovanaZakazka[]
}

/**
 * Výsledok „Vrátiť“ zmeny cenníka (kolo k23 b-B4): koľko cien zmizlo, koľko položiek sa vrátilo k doterajším údajom,
 * koľko nových položiek a dodávateľov sa zmazalo (použitú novú položku iba archivuje), koľko zmien ostalo (položku
 * medzitým niekto upravil) a ktoré rozpracované zákazky si novú cenu medzitým načítali (nechajú si ju – majú snímku).
 */
export type VysledokVrateniaCennika = {
  ceny: number
  polozky: number
  nove: number
  archivovane: number
  dodavatelia: number
  ostali: number
  nacitali: RozpracovanaZakazka[]
}

export type SuborNaStiahnutie = { nazov: string; typ: string; base64: string }

// ---------------------------------------------------------------------------------------------------------------
// Dodávatelia
// ---------------------------------------------------------------------------------------------------------------

export type Dodavatel = {
  id: string
  nazov: string
  ico: string
  /** DIČ, IČ DPH, adresa a posledné overenie IČ DPH vo VIES (kolo k9; null = neoverené) */
  dic: string
  icDph: string
  adresa: string
  vies: ViesJson | null
  kontakt: string
  email: string
  telefon: string
  web: string
  poznamka: string
  /** predvolený rabat z cenníkovej ceny (podiel); null = žiadny */
  predvolenyRabat: Cislo | null
  aktivny: boolean
  /** položky cenníka s týmto dodávateľom (aj archivované) / z nich aktívne */
  pocetPoloziek: number
  pocetAktivnychPoloziek: number
  verziaRiadku: number
  zmenene: Zmenene
}

export type DetailDodavatela = Dodavatel & {
  polozky: { id: string; nazov: string; mj: string; modulKod: string | null; sekcia: string; aktivna: boolean }[]
}

// ---------------------------------------------------------------------------------------------------------------
// Číselníky a konfigurátory
// ---------------------------------------------------------------------------------------------------------------

export type MernaJednotka = { znacka: string; nazov: string; poradie: number; aktivna: boolean; verziaRiadku: number; zmenene: Zmenene }

export type SablonaSekcie = {
  id: string
  modulKod: string
  nazov: string
  poradie: number
  aktivna: boolean
  /** položky cenníka modulu v tejto sekcii (aj archivované) */
  pocetPoloziek: number
  /** kroky, dlaždice a súčasti aktívnej definície konfigurátora, ktoré do sekcie posielajú riadky (kolo k24 b-A3) */
  pouzitie: PouzitieSekcie[]
  verziaRiadku: number
  zmenene: Zmenene
}

/**
 * Čo v aktívnej definícii konfigurátora posiela riadky do sekcie šablóny (kolo k24 b-A3, b-A4): krok (jeho sekcia platí
 * pre dlaždice a vlastné položky bez vlastnej sekcie), dlaždica alebo súčasť s vlastnou sekciou. `krokId` = krok,
 * v ktorom je (odkaz do Dlaždíc a volieb); `dlazdica` = dlaždica súčasti.
 */
export type PouzitieSekcie = { druh: 'krok' | 'dlazdica' | 'sucast'; nazov: string; krokId: string; dlazdica: string | null }

/**
 * Šablóna miestnosti (Správa → Jednotky a miestnosti → Miestnosti): kód a názov, predvolené rozmery v m (null = bez
 * rozmeru), dvere, okná a značky pre čip v kroku 2 a „v novej zákazke“ (nová prázdna zákazka ju dostane).
 */
export type SablonaMiestnosti = {
  id: string
  kod: string
  nazov: string
  poradie: number
  aktivna: boolean
  dlzka: Cislo | null
  sirka: Cislo | null
  dvere: number
  okna: number
  znacky: string[]
  vNovejZakazke: boolean
  verziaRiadku: number
  zmenene: Zmenene
}

/** Konštanty výpočtu plôch miestností v Nastaveniach (Správa) s verziou riadku nastavení na súbežnú úpravu. */
export type VypocetMiestnostiSpravy = {
  vypocet: { plochaDveri: Cislo; plochaOkna: Cislo; sirkaDveri: Cislo; vyskaDveri: Cislo; vyskaMiestnosti: Cislo }
  verziaRiadku: number
  zmenene: Zmenene
}

export type NastavenieKonfiguratora = {
  kod: string
  nazov: string
  /** číslo modulu 1–18 (poradie v zákazke a ponuke) */
  cislo: number
  skupina: 'stavba' | 'povrchy' | 'interier' | 'rezia'
  /** poradie dlaždice na rozcestníku */
  poradie: number
  skryty: boolean
  predvoleneZapnuty: boolean
  /** null = spoločná (Ceny a prirážky) */
  predvolenaPrirazka: Cislo | null
  /** prirážka, ktorú dostane nová zákazka (`predvolenaPrirazka` alebo spoločná) */
  efektivnaPrirazka: Cislo
  /** minimálna prirážka konfigurátora (upozornenie „pod minimom“); null = spoločná */
  minimalnaPrirazka: Cislo | null
  /** minimum, ktoré platí (`minimalnaPrirazka` alebo spoločné); null = bez kontroly */
  efektivnaMinimalnaPrirazka: Cislo | null
  /** text na dlaždici rozcestníka; prázdny = predvolený text aplikácie */
  popis: string
  /** predvolené texty novej zákazky – poznámky, termín a splátky modulu (existujúce zákazky sa nemenia) */
  predvolenePoznamky: string[]
  predvolenyTermin: Termin
  predvolenePlatby: Platba[]
  /**
   * konfigurátor má aktívnu definíciu (dlaždice a voľby) – skladá sa dlaždicami, zostavy nepoužíva a jeho sekcie sú
   * iba zoskupenie riadkov v Tabuľke, PDF a Exceli (kolo k21 B4, B5); rozhoduje `nastavenie_modulu.definicia_id`
   */
  maDefiniciu: boolean
  /** aktívna definícia berie cenu z cenníka dodávateľa ako nákup (`cennikAkoNakup`, kolo k25 R3) – náhľad predaja v cenníku */
  cennikAkoNakup?: true
  /** verzia riadku (súbežná úprava); null = riadok ešte nie je (platia predvolené hodnoty) */
  verziaRiadku: number | null
  zmenene: Zmenene | null
}

export type NastaveniaKonfiguratorov = {
  /** spoločná predvolená prirážka (pre moduly bez vlastnej) */
  predvolenaPrirazka: Cislo
  /** spoločná minimálna prirážka (pre moduly bez vlastnej); null = bez kontroly */
  minimalnaPrirazka: Cislo | null
  moduly: NastavenieKonfiguratora[]
}

/** Jeden konfigurátor na stránke jeho nastavení: nastavenie, spoločné prirážky a súhrn cenníka. */
export type DetailKonfiguratora = {
  nastavenie: NastavenieKonfiguratora
  /** spoločné prirážky (Ceny a prirážky) – čo znamená prázdne pole */
  spolocne: { predvolenaPrirazka: Cislo; minimalnaPrirazka: Cislo | null }
  /** aktívne položky cenníka konfigurátora a z nich bez ceny */
  cennik: { pocetPoloziek: number; bezCeny: number }
  /** susedné konfigurátory v poradí čísel 1 – 18 (navigácia) */
  predchadzajuci: { kod: string; nazov: string; cislo: number } | null
  dalsi: { kod: string; nazov: string; cislo: number } | null
}

/** Poradie, skrytie a popis dlaždíc rozcestníka (pre každého prihláseného). */
export type ZobrazenieKonfiguratora = {
  kod: string
  poradie: number
  skryty: boolean
  /** popis na dlaždici zo Správy; prázdny = predvolený text rozcestníka */
  popis: string
}

/** Správa → Ceny a prirážky: spoločné pravidlá cien, prirážky konfigurátorov a rabaty dodávateľov. */
export type PravidlaCien = {
  /** podiel, napr. „0.23“ */
  sadzbaDph: Cislo
  predvolenaPrirazka: Cislo
  /** null = bez kontroly „pod minimom“ */
  minimalnaPrirazka: Cislo | null
  /** upozornenie na starú cenu po N mesiacoch; null = vypnuté */
  staraCenaMesiacov: number | null
  /** „Cenníkové ceny dodávateľov zadávam s DPH“ – predvolený režim formulára ceny a importu (kolo k25 R1) */
  zadanieCienSDph: boolean
  /** verzia riadku nastavení (spoločná so Správou → AI) */
  verziaRiadku: number
  zmenene: Zmenene
}

/** Sadzba DPH (podiel) a predvolený režim zadania cenníkových cien pre formulár ceny a import (kolo k25 R1). */
export type DphCennika = { sadzba: Cislo; sDph: boolean }

export type CenyAPrirazky = {
  pravidla: PravidlaCien
  /** 18 konfigurátorov v poradí čísel */
  konfiguratory: NastavenieKonfiguratora[]
  /** aktívni dodávatelia (podľa názvu) s rabatom a počtom aktívnych položiek */
  dodavatelia: Dodavatel[]
  /** dátumy platnosti aktuálnych cien aktívnych položiek cenníka (počet starých cien pri ľubovoľnom prahu) */
  datumyCien: string[]
  /** aktívne položky bez ceny */
  bezCeny: number
  /** dnešok v Europe/Bratislava */
  dnes: string
}

// ---------------------------------------------------------------------------------------------------------------
// Zostavy konfigurátorov
// ---------------------------------------------------------------------------------------------------------------

export type { BeznaVymera, PolozkaZostavy }

/** Zostava konfigurátora s položkami v poradí (Správa → Konfigurátory → Zostavy, pás Zostavy v konfigurátore). */
export type Zostava = {
  id: string
  modulKod: string
  nazov: string
  popis: string
  poradie: number
  /** neaktívnu konfigurátor neponúka */
  aktivna: boolean
  polozky: PolozkaZostavy[]
  /** verzia riadku zostavy – spoločná pre zostavu aj jej položky (súbežná úprava) */
  verziaRiadku: number
  zmenene: Zmenene
}

/** Zostavy konfigurátora a bežné výmery firmy (výber kódu výmery, názov výmery, ktorú zákazka nemá). */
export type ZostavyKonfiguratora = { zostavy: Zostava[]; bezneVymery: BeznaVymera[] }

// ---------------------------------------------------------------------------------------------------------------
// História zmien
// ---------------------------------------------------------------------------------------------------------------

export type ZaznamHistorie = {
  id: number
  kedy: string
  kto: { id: string; meno: string } | null
  zdroj: 'rucne' | 'ai' | 'import' | 'system'
  /** zákazka s číslom (`RRRR-NNN`); null = zmena mimo zákaziek (Správa) alebo zmazaná zákazka */
  zakazka: { id: string; nazov: string; cislo: string } | null
  verziaCislo: number | null
  /** typ entity: zakazka, verzia, modul, sekcia, polozka, vymera, katalog_polozka, katalog_cena, dodavatel, merna_jednotka, … */
  entita: string
  entitaId: string
  /**
   * Názov entity, ktorej sa zmena týka, ak ešte existuje: položka a sekcia zákazky, výmera, položka cenníka, dodávateľ,
   * sekcia konfigurátora („Názov · Konfigurátor“), miestnosť („kód názov“), používateľ, zákazka; inak null (stránka
   * ho doplní z hodnoty pri založení / zmazaní).
   */
  nazovEntity: string | null
  /** null = založenie alebo zmazanie celej entity */
  pole: string | null
  stara: unknown
  nova: unknown
  operacia: string | null
  davkaId: string | null
  aiNavrhId: string | null
  spatZnova: 'spat' | 'znova' | null
}

export type FiltreHistorie = {
  operacie: string[]
  entity: string[]
  pouzivatelia: { id: string; meno: string }[]
  /** zákazky s číslom (`RRRR-NNN`) */
  zakazky: { id: string; nazov: string; cislo: string }[]
  /** v AuditLogu sú záznamy zmazaných zákaziek – filter „Zmazané zákazky“ sa ponúkne iba vtedy (fáza C k21) */
  zmazaneZakazky: boolean
}
