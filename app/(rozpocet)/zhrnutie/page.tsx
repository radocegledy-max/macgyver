import { permanentRedirect } from 'next/navigation'
import { TRASY } from '@/lib/moduly'

/**
 * Zhrnutie zaniklo (Koncept 3 §4.5, §5): súčty po konfigurátoroch, DPH, réžia a exporty sú na obrazovke Ponuka,
 * interné údaje (náklad, zisk, prirážka, marža) pod jej prepínačom „Zobraziť náklad a zisk“. Stará adresa (záložky,
 * história prehliadača) trvalo presmeruje na `/ponuka`.
 */
export default function ZhrnutieStranka(): never {
  permanentRedirect(TRASY.ponuka)
}
