/**
 * „Späť“ po založení rozpočtu podľa plánu (iba prehliadač). Sprievodca po úspešnom `pouziPlan` odloží inverzné
 * operácie plánu a prejde na rozcestník; tam ich hláška „Rozpočet založený podľa plánu“ jedným krokom vykoná
 * v obchode novej zákazky (`obchod.vykonaj(inverzne)` – jedno Späť, nová zákazka ostane prázdna).
 *
 * Stav žije v pamäti stránky (klientská navigácia /novy → /); obnovenie stránky ho zahodí – hláška je iba
 * nenápadná pomoc hneď po založení, nie história.
 */
import { useSyncExternalStore } from 'react'
import type { Operacia } from '@/lib/operacie'

export type OdlozeneVratenie = {
  /** verzia rozpočtu novej zákazky – hláška sa ukáže iba nad ňou */
  verziaId: string
  inverzne: Operacia[]
  /**
   * texty hlášky pre iný zdroj než plán sprievodcu (Nová zákazka so skriptom – kolo k10): veta po založení, text
   * tlačidla a veta po vrátení; vynechané = texty plánu
   */
  texty?: { zalozene: string; akcia: string; vratene: string; nevratene: string }
}

let aktualne: OdlozeneVratenie | null = null
const posluchaci = new Set<() => void>()

function oznam() {
  for (const p of posluchaci) p()
}

export function odlozVratenie(v: OdlozeneVratenie): void {
  aktualne = v
  oznam()
}

export function zrusVratenie(): void {
  if (aktualne === null) return
  aktualne = null
  oznam()
}

export function vratenie(): OdlozeneVratenie | null {
  return aktualne
}

function prihlas(p: () => void): () => void {
  posluchaci.add(p)
  return () => posluchaci.delete(p)
}

/** Odložené vrátenie plánu (null = žiadne). Na serveri vždy null. */
export function useVratenie(): OdlozeneVratenie | null {
  return useSyncExternalStore(prihlas, vratenie, () => null)
}
