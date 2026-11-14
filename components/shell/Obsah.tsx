import type { ReactNode } from 'react'

/** Cieľ odkazu „Preskočiť na obsah“. */
export const ID_OBSAHU = 'obsah'

/**
 * Stĺpec obsahu vpravo od bočného panela (pod 1 024 px pod hornou lištou) – cieľ „Preskočiť na obsah“, nedá sa naň
 * dostať Tabom. Vyplní zvyšok okna – obrazovka s krátkym obsahom má spodnú lištu (`SpodnaLista`, `mt-auto`) dole
 * v okne. Priame deti majú plnú šírku (`*:w-full`).
 */
export function Obsah({ children }: { children: ReactNode }) {
  return (
    <div id={ID_OBSAHU} tabIndex={-1} className="flex min-w-0 flex-1 flex-col *:w-full focus:outline-none">
      {children}
    </div>
  )
}
