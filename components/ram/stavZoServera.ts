'use client'

import { useSyncExternalStore } from 'react'
import type { OsobaNaZakazke, ZamknutieVerzie } from '@/lib/store'

/**
 * Čo rám vie zo servera o otvorenej zákazke mimo obchodu rozpočtu (kolo k23 a-A3, a-B6) – kto ju pred chvíľou upravoval
 * a ako bola uzamknutá verzia, v ktorej rozpočtár práve pracoval. Plní ho `SynchronizaciaZakazky` pri prechode,
 * návrate do karty a odpovedi „uzamknutá“; číta hlavička zákazky (bočný panel, horná lišta) a oznam pri lište.
 *
 * Register mimo hodnoty kontextu (`useSyncExternalStore`): hodnota kontextu rámu sa po hydratácii nesmie meniť bez
 * činu používateľa (docs/PRAVIDLA-VYVOJA.md). Na serveri ostáva prázdny.
 */
export type StavZoServera = {
  /** zákazka, ku ktorej údaje patria (iná zákazka ich neukáže) */
  zakazkaId: string | null
  upravovali: readonly OsobaNaZakazke[]
  /** verzia obchodu, ktorú server odmietol ako uzamknutú: kto ju odoslal a ktorá je novšia */
  zamknutie: (ZamknutieVerzie & { verziaId: string; zakazkaId: string }) | null
}

const PRAZDNY: StavZoServera = { zakazkaId: null, upravovali: [], zamknutie: null }

let stav: StavZoServera = PRAZDNY
const posluchaci = new Set<() => void>()

/** Doplní / prepíše časť stavu a oznámi to čitateľom. */
export function nastavStavZoServera(zmena: Partial<StavZoServera>): void {
  stav = { ...stav, ...zmena }
  for (const p of [...posluchaci]) p()
}

function prihlas(p: () => void): () => void {
  posluchaci.add(p)
  return () => posluchaci.delete(p)
}

export function useStavZoServera(): StavZoServera {
  return useSyncExternalStore(
    prihlas,
    () => stav,
    () => PRAZDNY,
  )
}
