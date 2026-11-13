'use client'

import { SpodnaLista } from '@/components/ram/SpodnaLista'
import { useAdresaKroku } from '@/components/ram/useKrokyZakazky'

/** Spodná lišta kroku 2 Výmery (Koncept 3 §3, predloha): Späť → krok 1, stav, Ďalej → Skladanie (prvý zapnutý konfigurátor). */
export function SpodnaListaVymer() {
  const skladanie = useAdresaKroku(3)
  const konfiguratory = useAdresaKroku(1)
  return <SpodnaLista spat={{ href: konfiguratory, rz: 'spat-kroku' }} stav="Výmery môžete doplniť aj neskôr" dalej={{ href: skladanie, rz: 'dalej-kroku' }} />
}
