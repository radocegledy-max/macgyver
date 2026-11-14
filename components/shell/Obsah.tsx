import type { ReactNode } from 'react'

/** Cieľ odkazu „Preskočiť na obsah“. */
export const ID_OBSAHU = 'obsah'

/**
 * Stĺpec obsahu vpravo od bočného panela (pod 1 024 px pod hornou lištou) – cieľ „Preskočiť na obsah“, nedá sa naň
 * dostať Tabom. Vyplní zvyšok okna – obrazovka s krátkym obsahom má spodnú lištu (`SpodnaLista`, `mt-auto`) dole
 * v okne. Priame deti majú plnú šírku (`*:w-full`).
 *
 * Otvorený panel asistenta (nemodálny, pevný pri pravom okraji – 460 px + 12 px okraj) od 1 280 px obsahu **uvoľní
 * miesto**: stĺpec sa zúži o šírku panela, takže panel neprekrýva tabuľku položiek ani spodnú lištu (tabuľka sa
 * prispôsobí cez container queries – stĺpce Nákup / MJ a Zisk sa podľa šírky boxu skryjú). Pod 1 280 px panel
 * obsah prekrýva a zatvára sa krížikom alebo Esc.
 */
export function Obsah({ children }: { children: ReactNode }) {
  return (
    <div id={ID_OBSAHU} tabIndex={-1} className="flex min-w-0 flex-1 flex-col *:w-full focus:outline-none xl:has-[[data-rz=asst]]:pr-[472px]">
      {children}
    </div>
  )
}
