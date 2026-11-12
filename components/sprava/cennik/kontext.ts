/**
 * Údaje, ktoré obrazovka Cenník načíta raz na serveri a potrebujú ich filtre aj panel položky: šablóny sekcií
 * všetkých konfigurátorov, dodávatelia, merné jednotky, známe väzby na výmeru, prirážky konfigurátorov a dnešok.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type { SablonaSekcie } from '@/lib/sprava/typy'

export type KontextCennika = {
  sablony: SablonaSekcie[]
  dodavatelia: { id: string; nazov: string; aktivny: boolean }[]
  jednotky: { znacka: string; nazov: string; aktivna: boolean }[]
  /** kódy výmer, na ktoré sú položky cenníka naviazané (návrhy pre pole „Väzba na výmeru“) */
  vazby: string[]
  /** predvolená prirážka konfigurátora (kód → podiel) – náhľad predaja pri novej položke */
  prirazky: Record<string, Cislo>
  /** dnešný dátum `YYYY-MM-DD` (Europe/Bratislava) zo servera */
  dnes: string
}

/** Prirážka konfigurátora pre náhľad predaja; neznáma → null (náhľad sa neukáže). */
export function prirazkaModulu(k: Pick<KontextCennika, 'prirazky'>, kod: string): Cislo | null {
  return k.prirazky[kod] ?? null
}
