'use client'

import { useDeferredValue, useMemo } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { pohladRozcestnika, type PohladRozcestnika, type ZobrazenieDlazdice } from '@/lib/pohlady/rozcestnik'
import { useVysledok } from '@/lib/store/react'
import { Rozcestnik } from './Rozcestnik'

export type RozcestnikKontajnerProps = {
  /** pohľad zo servera (layout rozcestníka: nacitajAktivnyRozpocet → vypocitajZakazku → pohladRozcestnika) */
  pohlad: PohladRozcestnika
  /** poradie a skrytie dlaždíc zo Správy → Konfigurátory (layout rozcestníka, `zobrazenieKonfiguratorov`) */
  zobrazenie?: readonly ZobrazenieDlazdice[]
}

/**
 * JEDINÉ miesto, kde rozcestník berie dáta. Komponenty pod ním dostávajú hotové hodnoty cez props.
 *
 * Pohľad sa zostaví z obchodu rozpočtu (výsledok enginu, app/(rozpocet)/layout.tsx): rozcestník pod prekrytím
 * živo odráža zmeny z konfigurátora (dlaždice, hero suma, „Zostáva doriešiť“; sumy sa pretočia cez useRoll).
 * Prepočet pohľadu je odložený (`useDeferredValue`), aby písanie v mriežke nad ním nespomaľoval. Pohľad zo servera
 * ostáva iba zálohou, keby v shelli nebola zákazka.
 *
 * Sem patrí aj akcia „Zapnúť“ pre vypnutý modul (R31) – operácia `modul.uprav { zapnuty: true }`.
 */
export function RozcestnikKontajner({ pohlad, zobrazenie }: RozcestnikKontajnerProps) {
  const zakazka = useUdajeShellu().zakazka
  const vysledok = useDeferredValue(useVysledok((v) => v))
  const zivy = useMemo(() => (zakazka ? pohladRozcestnika({ zakazka, vysledok, zobrazenie }) : pohlad), [zakazka, vysledok, zobrazenie, pohlad])
  return <Rozcestnik pohlad={zivy} />
}
