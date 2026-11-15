'use client'

import { SpodnaLista } from '@/components/ram/SpodnaLista'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { useAdresaKroku, usePrvyKonfigurator } from '@/components/ram/useKrokyZakazky'
import { TRASY } from '@/lib/moduly'

/**
 * Spodná lišta kroku 2 Výmery (Vzhľad B §3, §4.3): Späť → krok 1 (z konfigurátora späť do neho, na tú istú položku),
 * stav „Výmery môžete doplniť aj neskôr“, **Ďalej: Skladanie** (prvý zapnutý konfigurátor). Bez vybraného
 * konfigurátora vedie hlavné tlačidlo na krok 1 („Vybrať konfigurátory“) a stav povie prečo. Nad riadkom lišty je oznam
 * po pridaní alebo odobratí miestnosti s Vrátiť (`oznam`).
 */
export function SpodnaListaVymer({ spatDoKonfiguratora, oznam = null }: { spatDoKonfiguratora?: (() => void) | null; oznam?: Hlasenie | null }) {
  const prvy = usePrvyKonfigurator()
  const skladanie = useAdresaKroku(3)
  return (
    <SpodnaLista
      spat={spatDoKonfiguratora ? { onClick: spatDoKonfiguratora, rz: 'spat-kroku' } : { href: TRASY.konfiguratory, rz: 'spat-kroku' }}
      stav={prvy ? 'Výmery môžete doplniť aj neskôr' : 'Najprv vyberte aspoň jeden konfigurátor'}
      oznam={oznam}
      dalej={prvy ? { href: skladanie, text: 'Ďalej: Skladanie', rz: 'dalej-kroku' } : { href: TRASY.konfiguratory, text: 'Vybrať konfigurátory', rz: 'dalej-kroku' }}
    />
  )
}
