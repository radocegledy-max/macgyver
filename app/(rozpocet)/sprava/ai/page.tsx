import { permanentRedirect } from 'next/navigation'
import { STARE_ADRESY_SPRAVY } from '@/lib/pohlady/sprava'

/**
 * Stará adresa Správa → AI (do kola k10): AI je záložka „AI a kredit“ obrazovky Agent – `/sprava/agent?zalozka=ai`.
 * Oprávnenie overí cieľ (Rozpočtár a Čitateľ tam uvidia „Nemáte oprávnenie“).
 */
export default function StaraAdresaAi(): never {
  permanentRedirect(STARE_ADRESY_SPRAVY.ai as string)
}
