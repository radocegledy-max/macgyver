/**
 * Doplnenie obsahu do aktívnych definícií konfigurátorov (kolo k25, docs/KOLO-K25.md R9): tvar plánu jedného
 * konfigurátora (čo pridať, ktoré hodnoty zmeniť, ktoré položky cenníka založiť) a výsledok doplnenia.
 *
 * Plán je čisté dáta nad odkazmi na cenník (`OdkazyDoplnenia`) – skladá ho `k25.ts`, uplatní `uprava.ts` (bez DB)
 * a zapíše `doplnenie.ts` (cenník, ceny, revízia definície cez „Uložiť do Správy“).
 */
import type { Cislo } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, Dlazdica, Id, Krok, Parameter, ParameterSVolbami, Sucast, Uuid } from '@/lib/kalkulacia/konfigurator/typy'

/** Voľba parametra s voľbami (cena, príplatok, výška, info, rezerva). */
export type VolbaDoplnenia = ParameterSVolbami['volby'][number]

/** Miesto pridaného prvku medzi súrodencami: za / pred prvkom s id; prvok nie je (alebo chýba) = na koniec. */
export type Miesto = { za: Id } | { pred: Id } | null

/**
 * Jedno pridanie podľa stabilného id (predpona `k25-`): krok, dlaždica do kroku, parameter, voľba parametra, súčasť
 * dlaždice alebo pole definície (`cennikAkoNakup`, `vykonNaM3`). Pridá sa iba to, čo v definícii nie je a nikdy nebolo
 * (ani v starších revíziách, ani v Histórii zmien – zmazané správcom sa nevráti).
 */
export type Pridanie =
  | { druh: 'krok'; krok: Krok; miesto: Miesto }
  | { druh: 'dlazdica'; krok: Id; dlazdica: Dlazdica; miesto: Miesto }
  | { druh: 'parameter'; dlazdica: Id; parameter: Parameter; miesto: Miesto }
  | { druh: 'volba'; dlazdica: Id; parameter: Id; volba: VolbaDoplnenia; miesto: Miesto }
  | { druh: 'sucast'; dlazdica: Id; sucast: Sucast; miesto: Miesto }
  | { druh: 'pole'; pole: 'cennikAkoNakup' | 'vykonNaM3'; hodnota: NonNullable<DefiniciaKonfiguratora['cennikAkoNakup'] | DefiniciaKonfiguratora['vykonNaM3']> }

/**
 * Zmena existujúcej hodnoty z výslovného zoznamu (nivelačka 1,6 → 1,7 kg …): prvok `ciel` dlaždice `dlazdica`, pole
 * `pole` (cesta; prázdna = celý prvok). Zmení sa iba vtedy, keď sa hodnota ešte rovná pôvodnej zo seedu (`povodna`)
 * a konfigurátor doplnenie ešte nemal; inak ostane a výpis to povie. `odober` = prvok v novej revízii zmizne.
 */
export type Zmena = {
  /** ľudský popis do výpisu („spotreba nivelačky 1,6 → 1,7 kg na m² a mm“) */
  popis: string
  dlazdica: Id
  ciel: { sucast: Id } | { parameter: Id }
  pole: readonly string[]
  povodna: unknown
} & ({ nova: unknown; odober?: never } | { odober: true; nova?: never })

/** Cena novej položky cenníka (zapíše sa iba položke bez akéhokoľvek záznamu ceny). */
export type CenaDoplnenia =
  /** odhad – štítok „príklad“ (zdroj `rucne`, popis „Príklad z ukážky konfigurátora – overte“), nákup / MJ */
  | { druh: 'priklad'; nakup: Cislo }
  /** cenníková cena zadávateľa s DPH (pripomienky 1. 12. 2026) – uloží sa bez DPH (÷ (1 + sadzba z Nastavení)), rabat 0 */
  | { druh: 'cennikSDph'; sDph: Cislo }
  /** bez ceny – zadávateľ ju naimportuje zo svojho cenníka (tvarovky HT a KG) */
  | { druh: 'bez' }

/** Položka cenníka, ktorú plán potrebuje: použije sa existujúca podľa názvu (aj `hladaj`), inak sa založí. */
export type PolozkaDoplnenia = {
  nazov: string
  mj: string
  sekcia: string
  cena: CenaDoplnenia
  /** ďalšie názvy existujúcej položky firmy („Omietka jadrova jednovrstvová“ s preklepom) */
  hladaj?: readonly string[]
}

/** Odkazy na cenník konfigurátora: id položky podľa názvu (aj novej z plánu); null = položka nie je (riadok bez ceny). */
export type OdkazyDoplnenia = { kat(nazov: string): Uuid | null }

/** Plán doplnenia jedného konfigurátora. */
export type PlanDoplnenia = {
  pridania: Pridanie[]
  zmeny: Zmena[]
}

/**
 * Nová cenníková cena zadávateľa (s DPH) položky, ktorú má riadok `sucast` dlaždice `dlazdica` – zapíše sa iba vtedy, keď
 * má položka dnes cenu „príklad“ (nový záznam ceny s platnosťou od dnes, starý ostáva v histórii).
 */
export type NovaCenaRiadku = { dlazdica: Id; sucast: Id; sDph: Cislo; popis: string }

/** Doplnenie jedného konfigurátora: kód, položky cenníka, plán nad odkazmi a nové ceny existujúcich položiek. */
export type DoplnenieModulu = {
  kod: string
  polozky: readonly PolozkaDoplnenia[]
  plan(k: OdkazyDoplnenia): PlanDoplnenia
  noveCeny?: readonly NovaCenaRiadku[]
}

/** Čo uprava urobila s jednou definíciou (bez DB). */
export type VysledokUpravy = {
  definicia: DefiniciaKonfiguratora
  /** id pridaných prvkov a ich druhy („dlazdica“, „sucast“ …) */
  pridane: { id: string; druh: Pridanie['druh'] }[]
  /** popisy zmenených hodnôt */
  zmenene: string[]
  /** popisy hodnôt, ktoré ostali (zmenil správca) */
  nechane: string[]
  /** id prvkov, ktoré sa nepridali, lebo ich správca zmazal (stopa v revíziách alebo v Histórii zmien) */
  zmazane: string[]
  /** vety, prečo sa niečo nepridalo (chýba krok / dlaždica / parameter, rovnaký názov pod iným id) */
  vynechane: string[]
}

/** Výsledok doplnenia jedného konfigurátora (výpis po firmách a konfigurátoroch). */
export type VysledokDoplneniaModulu = {
  kod: string
  /** revízia pred doplnením a po ňom (rovnaká = bez zmeny alebo úprava revízie z tej istej transakcie – nová inštalácia) */
  reviziaPred: number | null
  reviziaPo: number | null
  /** vznikla nová revízia (pôvodnú používa zákazka alebo vznikla pred doplnením) */
  novaRevizia: boolean
  pocty: { kroky: number; dlazdice: number; parametre: number; volby: number; riadky: number; polia: number }
  zmenene: string[]
  nechane: string[]
  zmazane: string[]
  vynechane: string[]
  /** založené položky cenníka a zapísané ceny (príklad, cenník zadávateľa) */
  novePolozky: number
  cenyPrikladu: number
  cenyZadavatela: number
  /** položky cenníka bez MJ, ktorým sa doplnila MJ riadku definície */
  doplneneMj: number
  /** vety „POZOR“ (konfigurátor bez definície, archivovaná položka, chyba – doplnenie konfigurátora sa nespravilo) */
  pozor: string[]
}

export type VysledokDoplnenia = { moduly: VysledokDoplneniaModulu[] }
