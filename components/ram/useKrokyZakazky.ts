'use client'

import { useRozpocet, useVysledok } from '@/lib/store/react'
import { adresaKroku, prvyZapnutyKonfigurator, type CisloKroku } from './kroky'

/**
 * Kód prvého zapnutého konfigurátora v poradí modulov (z obchodu rozpočtu – zmení sa hneď po zapnutí / vypnutí);
 * žiadny zapnutý → `null`. Iba vnútri obchodu rozpočtu (obrazovky zákazky).
 */
export function usePrvyKonfigurator(): string | null {
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  return prvyZapnutyKonfigurator(moduly, poradie)
}

/** Adresa kroku zákazky (krok 3 „Skladanie“ = prvý zapnutý konfigurátor, bez neho krok 1) – pre spodnú lištu. */
export function useAdresaKroku(cislo: CisloKroku): string {
  return adresaKroku(cislo, usePrvyKonfigurator())
}
