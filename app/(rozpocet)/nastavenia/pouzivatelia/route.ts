import { permanentRedirect } from 'next/navigation'
import { trasaSpravy } from '@/lib/pohlady/sprava'

/** Stará adresa Používateľov (do Konceptu 2) → Správa · Používatelia. Oprávnenie overí cieľ. */
export function GET(): never {
  permanentRedirect(trasaSpravy('pouzivatelia'))
}
