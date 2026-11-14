'use client'

import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'

export type SkokVModule = {
  /**
   * Skok na riadok (`jumpTo`, Main:1672) v module `kod`: otvorí modul (ak nie je otvorený), sekciu riadku, prepne na
   * Interné, odroluje a zvýrazní riadok. `fokus` = aj focus do Nákup / MJ (pod 1 280 px otvorí detail) – „Doplniť cenu“.
   */
  skocNaPolozku: (kod: string, id: string, moznosti?: { fokus?: boolean; vymery?: boolean }) => void
}

/**
 * Skok na položku ľubovoľného modulu odkiaľkoľvek (paleta Ctrl K, Výmery zákazky). Ak modul nie je otvorený, otvorí
 * jeho trasu (prelínanie) a žiadosť sa vykoná po otvorení (`lib/konfigurator/skoky.ts`). Krok 1 a bočný panel
 * otvárajú konfigurátor odkazom; žiadosť pre už otvorený modul ide cez `poziadajModul`.
 */
export function useSkokVModule(): SkokVModule {
  const router = useRouter()
  return useMemo(() => {
    return {
      skocNaPolozku: (kod, id, { fokus = false, vymery = false } = {}) => {
        if (!poziadajModul(kod, { druh: 'polozka', id, fokus, ...(vymery ? { vymery } : {}) })) router.push(TRASY.modul(kod), { scroll: false })
      },
    }
  }, [router])
}
