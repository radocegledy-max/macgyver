'use client'

import { useCallback, useDeferredValue, useMemo } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { zmenaVPonuke } from '@/lib/pohlady/ponuka'
import { pohladRozcestnika, type PohladRozcestnika, type ZobrazenieDlazdice } from '@/lib/pohlady/rozcestnik'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { Rozcestnik } from './Rozcestnik'

export type RozcestnikKontajnerProps = {
  /** pohľad zo servera (layout rozcestníka: nacitajAktivnyRozpocet → vypocitajZakazku → pohladRozcestnika) */
  pohlad: PohladRozcestnika
  /** poradie, skrytie a popis dlaždíc zo Správy → Konfigurátory (layout rozcestníka, `zobrazenieKonfiguratorov`) */
  zobrazenie?: readonly ZobrazenieDlazdice[]
  /** číslo zákazky „2026-001“ (riadok zákazky nad nadpisom; shell ho nemá) */
  cisloZakazky?: string
  /** rola smie meniť nastavenia konfigurátorov – skratka „Nastaviť“ na dlaždici */
  nastavenia?: boolean
}

/**
 * JEDINÉ miesto, kde rozcestník berie dáta. Komponenty pod ním dostávajú hotové hodnoty cez props.
 *
 * Pohľad sa zostaví z obchodu rozpočtu (výsledok enginu, app/(rozpocet)/layout.tsx): rozcestník pod prekrytím
 * živo odráža zmeny z konfigurátora (stav dlaždice „N položiek v ponuke“, ponuka na konci). Prepočet pohľadu je
 * odložený (`useDeferredValue`), aby písanie v mriežke nad ním nespomaľoval. Pohľad zo servera ostáva iba zálohou,
 * keby v shelli nebola zákazka.
 *
 * Sem patrí aj akcia „Zapnúť“ pre vypnutý modul (R31) – operácia `modul.uprav { zapnuty: true }` cez obchod (Späť,
 * AuditLog, ukladanie ako prepínač „v ponuke“ na obrazovke Ponuka). Mimo režimu úprav (odoslaná alebo staršia verzia,
 * rola Len na čítanie) akcia nie je a tlačidlo je neaktívne.
 */
export function RozcestnikKontajner({ pohlad, zobrazenie, cisloZakazky, nastavenia = false }: RozcestnikKontajnerProps) {
  const zakazka = useUdajeShellu().zakazka
  const vysledok = useDeferredValue(useVysledok((v) => v))
  const obchod = useObchod()
  const menitelna = useRozpocet((s) => s.rezim === 'uprava')
  const zivy = useMemo(
    () => (zakazka ? pohladRozcestnika({ zakazka: { ...zakazka, ...(cisloZakazky ? { cislo: cisloZakazky } : {}) }, vysledok, zobrazenie, nastavenia }) : pohlad),
    [zakazka, cisloZakazky, vysledok, zobrazenie, nastavenia, pohlad],
  )
  const zapnut = useCallback((kod: string) => void obchod.vykonaj(zmenaVPonuke(kod, true)), [obchod])
  return <Rozcestnik pohlad={zivy} onZapnut={menitelna ? zapnut : undefined} />
}
