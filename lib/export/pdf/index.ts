/**
 * PDF ponuka pre klienta: `PonukaPreKlienta` → HTML šablóna → Chromium → PDF (A4).
 */
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { nacitajPisma } from './pisma'
import { vykresliPdf } from './prehliadac'
import { htmlPonuky } from './sablona'

export { ChybaPdf, HLASKY_PDF, stavPdf, zatvorPrehliadac } from './prehliadac'
export { htmlPonuky, type PismaPdf, type RezPisma } from './sablona'
export { nazovSuboruPdf } from '../subor'

/** Vytvorí PDF ponuky (písma vložené, bez sieťových požiadaviek a bez JavaScriptu). */
export async function vytvorPdfPonuky(ponuka: PonukaPreKlienta): Promise<Buffer> {
  return vykresliPdf(htmlPonuky(ponuka, await nacitajPisma()))
}
