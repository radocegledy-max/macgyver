/**
 * Údaje, ktoré obrazovka Cenník načíta raz na serveri a potrebujú ich filtre aj panel položky: šablóny sekcií
 * všetkých konfigurátorov, dodávatelia, merné jednotky, známe väzby na výmeru, prirážky konfigurátorov a dnešok.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type { DphCennika } from '@/lib/sprava/typy'
import type { SekciaSablony } from './stav'

export type KontextCennika = {
  sablony: SekciaSablony[]
  /** dodávatelia s predvoleným rabatom (podiel; null = žiadny) – predvyplní rabat novej ceny */
  dodavatelia: { id: string; nazov: string; aktivny: boolean; rabat: Cislo | null }[]
  jednotky: { znacka: string; nazov: string; aktivna: boolean }[]
  /** kódy výmer, na ktoré sú položky cenníka naviazané (návrhy pre pole „Väzba na výmeru“) */
  vazby: string[]
  /** predvolená prirážka konfigurátora (kód → podiel) – náhľad predaja pri novej položke */
  prirazky: Record<string, Cislo>
  /** dnešný dátum `YYYY-MM-DD` (Europe/Bratislava) zo servera */
  dnes: string
  /**
   * kódy konfigurátorov s dlaždicami (definíciou) – zostavy nepoužívajú a záložku Zostavy nemajú, zostava položky pri
   * nich je bez odkazu (kolo k21 B5); iba Admin (Rozpočtár Správu konfigurátorov nevidí)
   */
  sDefiniciou?: readonly string[]
  /**
   * sadzba DPH a predvolené „s DPH“ pre formulár ceny a import (kolo k25 R1 – Správa → Ceny a prirážky); iba Admin;
   * chýba = bez prepínača DPH (ako doteraz)
   */
  dph?: DphCennika | null
  /**
   * kódy konfigurátorov, ktorých aktívna definícia berie cenu z cenníka dodávateľa ako nákup (`cennikAkoNakup`, kolo k25
   * R3) – náhľad predaja pri cenníkovej cene je (cenník − rabat) × (1 + prirážka), ako v zákazke; chýba = žiadny
   */
  cennikAkoNakup?: readonly string[]
}

/** Prirážka konfigurátora pre náhľad predaja; neznáma → null (náhľad sa neukáže). */
export function prirazkaModulu(k: Pick<KontextCennika, 'prirazky'>, kod: string): Cislo | null {
  return k.prirazky[kod] ?? null
}

/** Konfigurátor berie cenu z cenníka dodávateľa ako nákup (k25 R3) – náhľad predaja ako v zákazke. */
export function cennikAkoNakupModulu(k: Pick<KontextCennika, 'cennikAkoNakup'>, kod: string | null | undefined): boolean {
  return kod != null && (k.cennikAkoNakup ?? []).includes(kod)
}

/** Predvolený rabat dodávateľa (Správa → Ceny a prirážky); bez dodávateľa alebo rabatu null. */
export function rabatDodavatela(k: Pick<KontextCennika, 'dodavatelia'>, dodavatelId: string | null | undefined): { nazov: string; rabat: Cislo } | null {
  const d = dodavatelId ? k.dodavatelia.find((x) => x.id === dodavatelId) : undefined
  return d && d.rabat !== null ? { nazov: d.nazov, rabat: d.rabat } : null
}
