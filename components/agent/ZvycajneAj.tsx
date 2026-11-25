'use client'

/**
 * „Zvyčajne aj“ v Skladaní (docs/AGENT.md §5) – riadky prijatých pravidiel zo zvyklostí v časti Súvislosti panela
 * agenta: „K ‚Obklad stien‘ zvyčajne pridávate ‚Silikónovanie‘ (v 5 zo 6 ponúk).“ + „Pridať“ (bez AI, jedno Vrátiť).
 * Územie vedúceho agenta – panel ho vykreslí v časti Súvislosti konfigurátora `kod`. Vráti aj počet riadkov
 * (`onPocet`) pre tlačidlo Agent.
 */
export type ZvycajneAjProps = { kod: string; onPocet?: (pocet: number) => void }

export function ZvycajneAj(props: ZvycajneAjProps) {
  void props
  return null
}
