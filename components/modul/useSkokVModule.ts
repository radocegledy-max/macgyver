'use client'

import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { skokNaPolozku } from '@/lib/konfigurator/ciel'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'
import { useObchod } from '@/lib/store/react'

export type SkokVModule = {
  /**
   * Skok na riadok (`jumpTo`, Main:1672) v module `kod`: otvorí modul (ak nie je otvorený), sekciu riadku, prepne na
   * Interné, odroluje a zvýrazní riadok. `fokus` = aj focus do Nákup / MJ (pod 1 280 px otvorí detail) – „Doplniť cenu“.
   * V dynamickom konfigurátore (`lib/konfigurator/ciel.ts`) vedie generovaný riadok na výskyt (s `fokus` do poľa ceny)
   * a pôvodná položka do tabuľkového pohľadu.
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
  const obchod = useObchod()
  const konfiguratory = useKonfiguratoryZakazky()
  return useMemo(() => {
    return {
      skocNaPolozku: (kod, id, { fokus = false, vymery = false } = {}) => {
        // návrat z Výmer zákazky („z výmery“) patrí riadku klasického skladania – generovaný riadok väzbu nemá
        const skok = vymery ? null : skokNaPolozku(obchod.stav().rozpocet, kod, id, konfiguratory, fokus ? { pole: 'cena' } : {})
        if (skok && skok.druh !== 'skladanie') {
          if (!poziadajModul(kod, skok.ziadost)) router.push(skok.adresa, { scroll: false })
          return
        }
        if (!poziadajModul(kod, { druh: 'polozka', id, fokus, ...(vymery ? { vymery } : {}) })) router.push(TRASY.modul(kod), { scroll: false })
      },
    }
  }, [router, obchod, konfiguratory])
}
