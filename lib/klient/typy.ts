/**
 * Objekt pre klienta (ANALYZA R40, docs/PRAVIDLA-VYVOJA.md): z neho sa vykresľuje náhľad pre klienta, PDF ponuka aj exporty pre
 * klienta. Zostavuje ho výhradne server (`lib/klient/zostav.ts`).
 *
 * Typy **vôbec nemajú polia** pre nákup, náklad, prirážku, maržu, zisk, režim ceny, cenník, rabat, dodávateľa ani
 * interné poznámky – čo tu nie je, sa ku klientovi nedostane ani omylom (strážny test `strazca.test.ts`).
 *
 * Čísla sú desatinné reťazce s bodkou ako v enginu (`Cislo`); formátuje ich až vykreslenie (`lib/klient/zobrazenie.ts`).
 * Texty, ktoré chýbajú, sú už nahradené zástupnými textami z Handoffu (`[KLIENT]`, `[ČÍSLO PONUKY]` …).
 */
import type { Cislo, Skupina } from '@/lib/kalkulacia'
import type { PoleUdaja } from '@/lib/konfigurator/udaje'

/** Logo firmy zákazky (obrázok ako base64, do stránky ide ako `data:` URI – bez sieťových požiadaviek). */
export type LogoFirmy = { typ: string; base64: string }

/**
 * Údaje firmy, ktorá ponuku vystavuje (firma zákazky); chýbajúci údaj = zástupný text (`[IČO]` …). Neplatiteľ DPH
 * (kolo k10) bez IČ DPH má `icDph` prázdne – riadok IČ DPH sa nevypíše.
 */
export type FirmaPreKlienta = {
  nazov: string
  adresa: string
  ico: string
  dic: string
  icDph: string
  /** null = zástupný text `[LOGO FIRMY]` */
  logo: LogoFirmy | null
}

/** IČO, DIČ a IČ DPH firemného odberateľa (kolo k9); prázdne = nevypíše sa (fyzická osoba – bez zástupného textu). */
export type OdberatelPonuky = { ico: string; dic: string; icDph: string }

export type HlavickaPonuky = {
  firma: FirmaPreKlienta
  klient: string
  adresa: string
  odberatel: OdberatelPonuky
  cisloPonuky: string
  /** dátum vystavenia „YYYY-MM-DD“ (Europe/Bratislava); odoslaná verzia = deň odoslania */
  datum: string
  /** platnosť ponuky do „YYYY-MM-DD“ (dátum + `platnostDni`) */
  platnostDo: string
  /** platnosť ponuky v dňoch (Nastavenia → texty ponuky, predvolene 30) */
  platnostDni: number
  zakazka: string
  verzia: number
}

/** Texty ponuky z Nastavení (úvod pred položkami, záver za súčtami); prázdny text = nič sa nekreslí. */
export type TextyPonukyPreKlienta = { uvod: string; zaver: string }

/**
 * Ďalší údaj položky pre klienta (R54): miestnosť, výrobca, materiál / popis, typ, orientácia, rozmer, kód produktu
 * alebo profesia – iba vyplnené polia z `udajePolozky` (`lib/konfigurator/udaje.ts`). Interné kľúče `udaje`
 * (`cislo`, `blok`, výrazy) ani iné kľúče sem nejdú.
 */
export type UdajPreKlienta = {
  pole: PoleUdaja
  /** popis poľa v module („Miestnosť“, „Materiál / popis“ …) */
  popis: string
  /** orezaná hodnota; `popis` môže mať viac riadkov */
  hodnota: string
}

export type PolozkaPreKlienta = {
  /** poradové číslo položky v module (iba položky, ktoré klient vidí) */
  cislo: number
  predmet: string
  /** efektívne množstvo (pri väzbe hodnota výmery); null = bez množstva */
  mnozstvo: Cislo | null
  mj: string
  /** predajná cena za MJ; null = bez ceny */
  cenaMj: Cislo | null
  /** suma riadku na centy, rozpočítaná tak, aby riadky dali súčet sekcie; null = bez ceny alebo bez množstva */
  spolu: Cislo | null
  vykres: string
  /** poznámka pre klienta (interná poznámka sem nikdy nejde) */
  poznamka: string
  /** ďalšie údaje položky v poradí hárku modulu; prázdne = položka bez údajov */
  udaje: UdajPreKlienta[]
}

export type SekciaPreKlienta = {
  nazov: string
  /** súčet sekcie na centy (súčty sekcií dajú súčet modulu z enginu) */
  spolu: Cislo
  polozky: PolozkaPreKlienta[]
}

/** Základ, DPH a suma s DPH z enginu (ANALYZA R4: DPH = suma s DPH − základ). */
export type SumyPreKlienta = {
  zaklad: Cislo
  /** použitá sadzba (pri prenesení daňovej povinnosti 0) */
  sadzbaDph: Cislo
  dph: Cislo
  sDph: Cislo
}

export type SplatkaPreKlienta = { podiel: Cislo; udalost: string; suma: Cislo }

/** Jeden modul ponuky (stránka PDF, náhľad pre klienta). */
export type ObsahModulu = {
  kod: string
  /** číslo modulu 1–18 (hárok Zhrnutie) */
  cislo: number
  nazov: string
  skupina: Skupina
  sekcie: SekciaPreKlienta[]
  sumy: SumyPreKlienta
  poznamky: string[]
  /** text termínu („Termín bude určený vzájomnou dohodou.“, „1. 3. 2027 – 30. 4. 2027“, „cca. 5 týždňov“) */
  termin: string
  splatky: SplatkaPreKlienta[]
}

/**
 * Náhľad pre klienta jedného modulu (ClientPreview). Okrem obsahu modulu nesie hlavičku ponuky a interné
 * upozornenia náhľadu („4 položky bez ceny“) – tie sa zobrazia iba v aplikácii, do PDF sa nedostanú.
 */
export type ModulPreKlienta = ObsahModulu & {
  hlavicka: HlavickaPonuky
  /**
   * firma je platiteľ DPH (kolo k10); false = súčet je jedna suma „Spolu“ (= `sumy.zaklad`) s vetou „Dodávateľ nie je
   * platiteľ DPH.“
   */
  platitelDph: boolean
  /** prenesenie daňovej povinnosti sa uplatní (doložka) – u neplatiteľa nikdy */
  prenesenieDanovejPovinnosti: boolean
  /** časti vety „Interné upozornenie, v PDF nebude: …“; prázdne = bez upozornenia */
  upozornenia: string[]
}

export type RiadokZhrnutia = { cislo: number; kod: string; nazov: string; skupina: Skupina; suma: Cislo }

/** Zhrnutie ponuky (Main:704–736 bez nákladu, zisku a prirážky): moduly, réžia zvlášť, základ, DPH, s DPH. */
export type ZhrnutiePonuky = {
  /** zapnuté moduly bez réžie, ktoré klient vidí */
  moduly: RiadokZhrnutia[]
  /** súčet modulov bez réžie z enginu */
  spoluBezRezie: Cislo
  /** rozdiel zaokrúhlenia medzi riadkami modulov a ich súčtom z enginu; null = bez rozdielu */
  zaokruhlenieModulov: Cislo | null
  /** réžia (skupina `rezia`) */
  rezia: RiadokZhrnutia[]
  /** rozdiel zaokrúhlenia medzi súčtom bez réžie + réžiou a základom z enginu; null = bez rozdielu */
  zaokruhlenieCelku: Cislo | null
  sumy: SumyPreKlienta
}

/** Celá ponuka (PDF): hlavička, texty, zhrnutie (pri ponuke jedného modulu null) a moduly. */
export type PonukaPreKlienta = {
  hlavicka: HlavickaPonuky
  texty: TextyPonukyPreKlienta
  /** firma je platiteľ DPH (kolo k10); false = súčty bez DPH (jedna suma „Spolu“) a veta „Dodávateľ nie je platiteľ DPH.“ */
  platitelDph: boolean
  /** prenesenie daňovej povinnosti sa uplatní (doložka) – u neplatiteľa nikdy */
  prenesenieDanovejPovinnosti: boolean
  zhrnutie: ZhrnutiePonuky | null
  moduly: ObsahModulu[]
}
