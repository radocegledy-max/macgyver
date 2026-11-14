import { cx } from '@/components/ui/cx'
import { TRIEDA_POLA } from '@/components/ui/Pole'

/**
 * Spoločné prvky obrazoviek Správy (Dodávatelia, Jednotky a miestnosti, Konfigurátory, História zmien): výber vo
 * vzhľade poľa, hlavička stĺpcov zoznamu a hlášky Zod podľa poľa (`chybyPoli`). Polia sú `Pole` / `TextovePole`
 * z components/ui.
 */

/** Výber (zákazka, konfigurátor, filter) vo vzhľade poľa. */
export const VYBER = cx(TRIEDA_POLA, 'w-auto max-w-full font-normal')

/**
 * Hlavička stĺpcov zoznamu mimo boxu (od `bp` px, inak skrytá – riadky majú vlastné popisy): štítky stĺpcov Vzhľadu B
 * (11 px / 800 verzálkami). Zoznam v boxe má hlavičku `TABULKA.hlavicka` (components/ui/Tabulka) – `ZoznamCiselnika`.
 */
export const HLAVICKA_STLPCOV = 'hidden items-end gap-x-3 px-1 pb-2 stitok-stlpca text-ink-2'

/** Hlášky Zod podľa poľa (prvá pre každé pole) – chyby pri poli z tých istých schém ako na serveri. */
export function chybyPoli(e: { issues: readonly { path: readonly PropertyKey[]; message: string }[] }): Record<string, string> {
  const out: Record<string, string> = {}
  for (const i of e.issues) {
    const pole = String(i.path[0] ?? '')
    if (!(pole in out)) out[pole] = i.message
  }
  return out
}
