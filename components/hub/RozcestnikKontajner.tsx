'use client'

import type { PohladRozcestnika } from '@/lib/pohlady/rozcestnik'
import { Rozcestnik } from './Rozcestnik'

export type RozcestnikKontajnerProps = {
  /** pohľad zo servera (layout rozcestníka: nacitajAktivnyRozpocet → vypocitajZakazku → pohladRozcestnika) */
  pohlad: PohladRozcestnika
}

/**
 * JEDINÉ miesto, kde rozcestník berie dáta. Komponenty pod ním dostávajú hotové hodnoty cez props.
 *
 * Dnes: pohľad zo servera (statický do ďalšej navigácie). Keď vetva `operacie` dodá klientský obchod
 * (lib/store, `useRozpocet(selektor)` s rozpočtom a výsledkom enginu), zmení sa iba tento súbor:
 *
 * ```tsx
 * const vysledok = useRozpocet((s) => s.vysledok)
 * const zakazka = useRozpocet((s) => s.zakazka)
 * const pohlad = useMemo(() => pohladRozcestnika({ zakazka, vysledok }), [zakazka, vysledok])
 * ```
 *
 * a rozcestník bude živo odrážať zmeny z konfigurátora (sumy sa pretočia cez useRoll). Sem patrí aj akcia
 * „Zapnúť“ pre vypnutý modul (R31) – operácia `modul.uprav { zapnuty: true }`.
 */
export function RozcestnikKontajner({ pohlad }: RozcestnikKontajnerProps) {
  return <Rozcestnik pohlad={pohlad} />
}
