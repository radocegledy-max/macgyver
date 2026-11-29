/**
 * Spoločné pohľady obrazoviek zákazky: označenie otvorenej verzie iba na čítanie a popis zákazky (bočný panel,
 * paleta), stav verzie slovom a pás staršej verzie s odkazom na najnovšiu (kolo k22 A2). Čisté funkcie bez Reactu
 * (bežia na serveri aj v klientovi).
 */
import type { StavVerzie } from '@/lib/db/typy'
import type { VysledokZakazky } from '@/lib/kalkulacia/typy'
import { TEXTY } from '@/lib/store/texty'

export type VstupPohladu = {
  /** `cislo` = číslo zákazky „2026-001“; `oznacenie` = odoslaná alebo staršia verzia (iba na čítanie), inak chýba */
  zakazka: { cislo?: string; nazov: string; verzia: number; oznacenie?: string }
  vysledok: VysledokZakazky
}

/**
 * Označenie otvorenej verzie, ktorá je iba na čítanie: „odoslaná“ (uzamknutá) alebo „staršia verzia“ (nie posledná,
 * otvorená na prezretie); upraviteľná verzia null.
 */
export function oznacenieVerzie(verzia: { uzamknuta: boolean; posledna: boolean }): string | null {
  if (verzia.uzamknuta) return 'odoslaná'
  return verzia.posledna ? null : 'staršia verzia'
}

/** „VZOR – s klimatizáciami · verzia 1“, pri verzii iba na čítanie „… · verzia 1 · odoslaná“. */
export function popisZakazky(zakazka: VstupPohladu['zakazka']): string {
  return `${zakazka.nazov} · verzia ${zakazka.verzia}${zakazka.oznacenie ? ` · ${zakazka.oznacenie}` : ''}`
}

/** Stav verzie slovom – štítok v Údajoch a verziách a odkaz na najnovšiu verziu. */
export const STAV_VERZIE: Record<StavVerzie, string> = {
  rozpracovana: 'rozpracovaná',
  odoslana: 'odoslaná',
  schvalena: 'schválená',
  zamietnuta: 'zamietnutá',
}

/**
 * Najnovšia verzia zákazky, keď je otvorená staršia (`ZakazkaShellu.novsia`): pás staršej verzie v Ponuke, Skladaní,
 * Výmerách a v kroku 1 ponúkne „Otvoriť verziu 2 (rozpracovaná)“ (kolo k22 A2). `stav` je slovom (`STAV_VERZIE`).
 */
export type NovsiaVerzia = { zakazkaId: string; cislo: number; stav: string }

/** „Otvoriť verziu 2 (rozpracovaná)“ – čin v páse staršej verzie. */
export function textNovsejVerzie(n: Pick<NovsiaVerzia, 'cislo' | 'stav'>): string {
  return `Otvoriť verziu ${n.cislo} (${n.stav})`
}

/**
 * Veta pásu verzie iba na čítanie v Skladaní a Tabuľke (`StavUkladania`): odoslaná verzia s novšou už neposiela
 * „urobiť zmeny v novej verzii“ (pás má odkaz na najnovšiu – kolo k22 A2); používateľ s prístupom iba na čítanie
 * nedostane čin, ktorý spraviť nemôže (kolo k21 C5, pri staršej verzii kolo k22 A2).
 */
export function vetaVerzieNaCitanie(
  stav: 'zamknute' | 'stara',
  { lenCitanie = false, novsia = false }: { lenCitanie?: boolean; novsia?: boolean } = {},
): string {
  if (stav === 'stara') return lenCitanie ? TEXTY.staraCitanie : TEXTY.stara
  if (lenCitanie) return TEXTY.zamknuteCitanie
  return novsia ? TEXTY.zamknuteNovsia : TEXTY.zamknute
}
