import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { Pole, TextovePole, TRIEDA_POLA } from '@/components/ui/Pole'

/**
 * Spoločné prvky obrazoviek Správy (Dodávatelia, Jednotky a miestnosti, Konfigurátory, História zmien) v pokojnom
 * vzhľade Konceptu 3: pole a viacriadkové pole so štítkom a hláškou pri poli (`Pole` / `TextovePole` z
 * components/ui), výber a hlavička stĺpcov zoznamu. Hlášky Zod podľa poľa (`chybyPoli`).
 *
 * `PoleSpravy` a `TextSpravy` používa aj „Uložiť ako zostavu“ v konfigurátore – meno a tvar ostávajú.
 */

/** Výber (zákazka, konfigurátor, filter) vo vzhľade poľa. */
export const VYBER = cx(TRIEDA_POLA, 'w-auto max-w-full font-normal')

/** Výber v hustom riadku (rovnaký vzhľad – v Koncepte 3 sa polia na sivom nerozlišujú). */
export const VYBER_V_KARTE = VYBER

/** Hlavička stĺpcov zoznamu (od `bp` px, inak skrytá – riadky majú vlastné popisy): malý sivý text. */
export const HLAVICKA_STLPCOV = 'hidden items-end gap-x-3 px-1 pb-2 text-[13px] font-medium text-ink-2'

type SpolocnePolia = {
  popis: ReactNode
  napoveda?: ReactNode
  chyba?: string | null
  /** nepoužíva sa (Koncept 3 má jeden vzhľad poľa) – ostáva kvôli tvaru volaní */
  naSivom?: boolean
  className?: string
}

/** Pole so štítkom, jednotkou, nápovedou a hláškou pri poli (`chyba`). */
export function PoleSpravy({ chyba, naSivom, ...rest }: Omit<ComponentProps<'input'>, 'className' | 'id'> & SpolocnePolia & { jednotka?: ReactNode }) {
  void naSivom
  return <Pole chyba={chyba ?? undefined} {...rest} />
}

/** Viacriadkové pole (poznámka, texty ponuky) s hláškou pri poli. */
export function TextSpravy({ chyba, naSivom, rows = 3, ...rest }: Omit<ComponentProps<'textarea'>, 'className' | 'id'> & SpolocnePolia) {
  void naSivom
  return <TextovePole chyba={chyba ?? undefined} rows={rows} {...rest} />
}

/** Hlášky Zod podľa poľa (prvá pre každé pole) – chyby pri poli z tých istých schém ako na serveri. */
export function chybyPoli(e: { issues: readonly { path: readonly PropertyKey[]; message: string }[] }): Record<string, string> {
  const out: Record<string, string> = {}
  for (const i of e.issues) {
    const pole = String(i.path[0] ?? '')
    if (!(pole in out)) out[pole] = i.message
  }
  return out
}
