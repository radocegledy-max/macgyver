import { permanentRedirect } from 'next/navigation'
import { TRASY } from '@/lib/moduly'
import { OBRAZOVKY_SPRAVY, trasaSpravy, type KlucSpravy } from '@/lib/pohlady/sprava'

/**
 * Ostatné staré adresy Nastavení (`/nastavenia/ai`, `/nastavenia/firma` …) → obrazovka Správy s tým istým kľúčom,
 * inak Správa (úvod presmeruje na prvú obrazovku, ktorú rola vidí). Oprávnenie overí cieľ.
 */
export async function GET(_: Request, { params }: { params: Promise<{ cesta: string[] }> }): Promise<never> {
  const [prvy] = (await params).cesta
  const zhoda = OBRAZOVKY_SPRAVY.find((o) => o.kluc === prvy)
  permanentRedirect(zhoda ? trasaSpravy(zhoda.kluc as KlucSpravy) : TRASY.sprava)
}
