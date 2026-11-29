/**
 * Údaje, ktoré obrazovka Cenník načíta raz na serveri a potrebujú ich filtre aj panel položky: šablóny sekcií
 * všetkých konfigurátorov, dodávatelia, merné jednotky, známe väzby na výmeru, prirážky konfigurátorov a dnešok.
 */
import type { Cislo } from '@/lib/kalkulacia'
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
}

/** Prirážka konfigurátora pre náhľad predaja; neznáma → null (náhľad sa neukáže). */
export function prirazkaModulu(k: Pick<KontextCennika, 'prirazky'>, kod: string): Cislo | null {
  return k.prirazky[kod] ?? null
}

/** Predvolený rabat dodávateľa (Správa → Ceny a prirážky); bez dodávateľa alebo rabatu null. */
export function rabatDodavatela(k: Pick<KontextCennika, 'dodavatelia'>, dodavatelId: string | null | undefined): { nazov: string; rabat: Cislo } | null {
  const d = dodavatelId ? k.dodavatelia.find((x) => x.id === dodavatelId) : undefined
  return d && d.rabat !== null ? { nazov: d.nazov, rabat: d.rabat } : null
}
