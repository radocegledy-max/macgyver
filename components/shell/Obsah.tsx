import type { ReactNode } from 'react'

/** Cieľ odkazu „Preskočiť na obsah“. */
export const ID_OBSAHU = 'obsah'

/** Obal obsahu pod hornou lištou (cieľ „Preskočiť na obsah“, nedá sa naň dostať Tabom). */
export function Obsah({ children }: { children: ReactNode }) {
  return (
    <div id={ID_OBSAHU} tabIndex={-1} className="focus:outline-none">
      {children}
    </div>
  )
}
