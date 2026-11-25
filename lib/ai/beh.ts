/**
 * Stav jedného behu AI (jedna požiadavka používateľa): východiskový rozpočet, pracovný stav po navrhnutých
 * operáciách, zdroje, register záznamov cien vrátených nástrojmi a prístup k dátam (katalóg, história, vzor).
 *
 * Register záznamov je poistka pravidla „cena iba so zdrojom“: nástroj `navrhni_cenu` prijme iba `zdrojId`, ktorý
 * v tomto behu vrátil `hladaj_v_katalogu` alebo `historia_podobnych_zakaziek`, a cenu vezme zo záznamu – nie od modelu.
 */
import type { Cislo, MinimalnaPrirazka, Rozpocet } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'

import type { HistorickaCena, KatalogovaPolozka } from './ceny'
import type { DynamickyKonfigurator } from './prace'
import type { ZdrojNavrhu } from './typy'

/** Podobná zákazka pre sprievodcu (bez názvu a klienta). */
export type PodobnaZakazka = {
  /** „Zákazka 1“, „Zákazka 2“ … (poradie v odpovedi, nie id) */
  oznacenie: string
  vytvorena: string
  /** podlahová plocha z výmer (podlahy_spolu alebo laminát + dlažba), null = neznáma */
  plocha: Cislo | null
  zapnuteModuly: string[]
  bezDph: Cislo
  /** predaj bez DPH na m² podlahy (engine), null = bez plochy */
  naM2: Cislo | null
  moduly: { kod: string; predaj: Cislo }[]
}

/** Prístup AI k dátam (iba čítanie). Server ho dodá z DB (`data.ts`), testy podstrčia vlastný. */
export type DataAi = {
  katalog(): Promise<KatalogovaPolozka[]>
  /** nákupné ceny položiek z iných zákaziek (posledné verzie), bez aktívnej zákazky */
  historiaCien(): Promise<HistorickaCena[]>
  podobneZakazky(): Promise<PodobnaZakazka[]>
  /** posledná verzia vzorovej zákazky (zdroj úvodných položiek sprievodcu); null = vzor nie je */
  vzor(): Promise<Rozpocet | null>
}

export type ZaznamCeny = Extract<ZdrojNavrhu, { typ: 'katalog' | 'historia' }>

export type StavPlanu = {
  dovodyModulov: Map<string, string>
  dovodyVymer: Map<string, string>
}

export type KontextBehu = {
  /** stav, nad ktorým beh začal (z neho sa počíta rozdiel návrhu) */
  rozpocet: Rozpocet
  /** stav po doteraz navrhnutých operáciách */
  pracovny: Rozpocet
  operacie: Operacia[]
  zdroje: ZdrojNavrhu[]
  /** zdrojId → záznam ceny (vrátený nástrojom v tomto behu) */
  zaznamy: Map<string, ZaznamCeny>
  /** otvorený modul (poradca); null = sprievodca, celá zákazka */
  modulKod: string | null
  data: DataAi
  /** dnešný dátum v Europe/Bratislava, RRRR-MM-DD */
  dnes: string
  noveId: () => string
  minimalnaPrirazka: MinimalnaPrirazka
  /** firma zákazky je platiteľ DPH (kolo k10) – súčty a kontext zákazky pre model */
  platitelDph: boolean
  /** sprievodca: dôvody výberu modulov a odhadu výmer */
  plan: StavPlanu | null
  /** položky, ktorým už nástroj navrhol cenu (id → zdrojId) */
  navrhnuteCeny: Map<string, string>
  /** odôvodnenia enginu z návrhových nástrojov (cieľ prirážky: čo sa nemení a prečo) – idú k vysvetleniu návrhu */
  odovodneniaEnginu: string[]
  /**
   * definície dynamických konfigurátorov zákazky (agent – navrhni_miestnosti zosúladí riadky volieb s miestnosťami);
   * vynechané = nástroj miestností nie je k dispozícii
   */
  definicie?: Readonly<Record<string, DefiniciaKonfiguratora>>
  /**
   * dynamické konfigurátory, v ktorých nástroj `navrhni_prace` smie navrhovať práce (kolo k11: Skladanie dynamického
   * konfigurátora – ten jeden, agent – zapnuté s definíciou); vynechané = nástroj prác nie je k dispozícii
   */
  dynamicke?: Readonly<Record<string, DynamickyKonfigurator>>
  /** šablóny miestností zo Správy – značky novej miestnosti z `navrhni_miestnosti` podľa názvu */
  sablonyMiestnosti?: readonly SablonaMiestnosti[]
}

export function novyKontextBehu(v: {
  rozpocet: Rozpocet
  modulKod: string | null
  data: DataAi
  dnes: string
  minimalnaPrirazka?: MinimalnaPrirazka
  platitelDph?: boolean
  noveId?: () => string
  plan?: boolean
}): KontextBehu {
  return {
    rozpocet: v.rozpocet,
    pracovny: v.rozpocet,
    operacie: [],
    zdroje: [],
    zaznamy: new Map(),
    modulKod: v.modulKod,
    data: v.data,
    dnes: v.dnes,
    noveId: v.noveId ?? (() => crypto.randomUUID()),
    minimalnaPrirazka: v.minimalnaPrirazka ?? null,
    platitelDph: v.platitelDph ?? true,
    plan: v.plan ? { dovodyModulov: new Map(), dovodyVymer: new Map() } : null,
    navrhnuteCeny: new Map(),
    odovodneniaEnginu: [],
  }
}

/** Dátové funkcie s pamäťou na jeden beh (každý dotaz najviac raz). */
export function sPamatou(data: DataAi): DataAi {
  const pamat = new Map<string, Promise<unknown>>()
  const raz = <T>(kluc: string, f: () => Promise<T>) => {
    if (!pamat.has(kluc)) pamat.set(kluc, f())
    return pamat.get(kluc) as Promise<T>
  }
  return {
    katalog: () => raz('katalog', () => data.katalog()),
    historiaCien: () => raz('historia', () => data.historiaCien()),
    podobneZakazky: () => raz('podobne', () => data.podobneZakazky()),
    vzor: () => raz('vzor', () => data.vzor()),
  }
}

/** Dnešný dátum v Europe/Bratislava (RRRR-MM-DD). */
export function dnesVBratislave(teraz: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava', year: 'numeric', month: '2-digit', day: '2-digit' }).format(teraz)
}
