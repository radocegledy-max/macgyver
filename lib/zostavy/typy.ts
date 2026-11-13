/**
 * Typy zostáv konfigurátora (Správa → Konfigurátory → Zostavy) pre čisté funkcie lib/zostavy, server aj UI – bez DB
 * a Reactu. Čísla sú desatinné reťazce (`Cislo`).
 */
import type { Cislo } from '@/lib/kalkulacia'

/**
 * Pravidlo množstva položky zostavy:
 * - `cennik` – ako pri bežnom pridaní z cenníka (predvolené množstvo, predvolená väzba položky cenníka),
 * - `pevne` – pevné množstvo,
 * - `vymera` – z výmery zákazky s kódom `kod` × `koeficient` (1 = položka sa naviaže, množstvo ostane živé; iný
 *   koeficient = vypočítané číslo bez väzby).
 */
export type PravidloMnozstva = { druh: 'cennik' } | { druh: 'pevne'; mnozstvo: Cislo } | { druh: 'vymera'; kod: string; koeficient: Cislo }

export type DruhPravidla = PravidloMnozstva['druh']

/** Položka zostavy so základnými údajmi jej položky cenníka (aj archivovanej alebo presunutej do iného konfigurátora). */
export type PolozkaZostavy = {
  id: string
  katalogPolozkaId: string
  /** poradie v zostave (1 …) */
  poradie: number
  pravidlo: PravidloMnozstva
  /** predvolene vybraná; false = voliteľná položka */
  predvolene: boolean
  /** skupina alternatív („vyberte jednu“); prázdna = bez skupiny */
  skupina: string
  /** názov, MJ a sekcia položky cenníka (na zobrazenie aj keď v cenníku konfigurátora už nie je) */
  nazov: string
  mj: string
  sekcia: string
  /** konfigurátor položky cenníka (môže sa medzitým zmeniť) */
  modulKod: string | null
  /** položka cenníka nie je archivovaná */
  aktivna: boolean
}

/** Výmera, ktorú firma bežne používa (kód, názov a MJ) – výber kódu v Správe a názov chýbajúcej výmery v zákazke. */
/**
 * Bežná výmera firmy (výmera vzorovej zákazky alebo kód, ktorý používa cenník či zostava). `vyraz` = odvodená výmera
 * vzoru (napr. „steny + stropy - malba_zelena“) – krok 2 ju neponúka ako pole, vznikne sama, keď má zákazka všetky
 * výmery z výrazu.
 */
export type BeznaVymera = { kod: string; nazov: string; mj: string; vyraz?: string | null }
