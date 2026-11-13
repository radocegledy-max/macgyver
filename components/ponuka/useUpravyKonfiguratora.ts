'use client'

import { useCallback, useMemo } from 'react'
import { zapisBunku, type Operacia } from '@/lib/operacie'
import type { MoznostiVykonania } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'

export type UpravyKonfiguratora = {
  /** úpravy sú povolené (rozpracovaná najnovšia verzia a rola, ktorá smie meniť) */
  upravy: boolean
  /** zápis bunky konfigurátora (`note:<i>`, `pl:<i>`, `pu:<i>`, `mk:m`) – tie isté operácie ako v skladaní */
  zapis: (kluc: string, text: string, moznosti?: MoznostiVykonania) => void
  /** dávka operácií (jedno Vrátiť zmenu); prázdna dávka nič nerobí */
  vykonaj: (operacie: readonly Operacia[], moznosti?: MoznostiVykonania) => void
}

/**
 * Úpravy jedného konfigurátora mimo skladania (Ponuka – texty ponuky a prirážka): to isté, čo doteraz dával kontext
 * konfigurátora v module (`zapis` cez `zapisBunku`, `vykonaj` cez obchod rozpočtu), bez ostatného stavu skladania.
 */
export function useUpravyKonfiguratora(kod: string): UpravyKonfiguratora {
  const obchod = useObchod()
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const vykonaj = useCallback(
    (operacie: readonly Operacia[], moznosti?: MoznostiVykonania) => {
      if (operacie.length > 0) obchod.vykonaj(operacie, moznosti)
    },
    [obchod],
  )
  const zapis = useCallback(
    (kluc: string, text: string, moznosti?: MoznostiVykonania) => vykonaj(zapisBunku(obchod.stav().rozpocet, kod, kluc, text), moznosti),
    [obchod, kod, vykonaj],
  )
  return useMemo(() => ({ upravy, zapis, vykonaj }), [upravy, zapis, vykonaj])
}
