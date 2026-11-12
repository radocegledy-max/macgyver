import { permanentRedirect } from 'next/navigation'
import { trasaSpravy } from '@/lib/pohlady/sprava'

/** Stará adresa Nastavení (do Konceptu 2) → Správa · Firma a ponuka (AI je v Správe · AI). Oprávnenie overí cieľ. */
export function GET(): never {
  permanentRedirect(trasaSpravy('firma'))
}
