import type { ReactNode } from 'react'

/** Cieľ odkazu „Preskočiť na obsah“. */
export const ID_OBSAHU = 'obsah'

/**
 * Obal obsahu pod hornou lištou a pásom krokov (cieľ „Preskočiť na obsah“, nedá sa naň dostať Tabom). Je to stĺpec,
 * ktorý vyplní zvyšok okna – obrazovka s krátkym obsahom má spodnú lištu (`SpodnaLista`, `mt-auto`) dole v okne.
 * Priame deti majú plnú šírku (`*:w-full`) – obal obrazovky s `mx-auto max-w-…` sa tak v stĺpci nezúži na obsah.
 */
export function Obsah({ children }: { children: ReactNode }) {
  return (
    <div id={ID_OBSAHU} tabIndex={-1} className="flex flex-1 flex-col *:w-full focus:outline-none">
      {children}
    </div>
  )
}
