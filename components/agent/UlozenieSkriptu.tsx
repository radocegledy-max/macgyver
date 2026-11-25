'use client'

/**
 * „Uložiť zákazku ako skript“ (docs/AGENT.md §3) – dialóg s prehľadom krokov zo zákazky, názvom a možnosťou vyhodiť
 * krok; uloží `ulozSkript(vstup, 'zakazka')`. Otvára ho panel agenta (riadok v zákazke aj príkaz „ulož ako skript“).
 * Územie vedúceho agenta – panel ho iba vykreslí s týmito vlastnosťami.
 */
export type UlozenieSkriptuProps = {
  otvoreny: boolean
  /** predvyplnený názov (z príkazu „ulož ako skript Kúpeľňa“); null = názov zo zákazky */
  nazov: string | null
  onZavri: () => void
  /** skript je uložený (panel obnoví zoznam skriptov a povie vetu) */
  onUlozene: (skript: { id: string; nazov: string }) => void
}

export function UlozenieSkriptu(props: UlozenieSkriptuProps) {
  void props
  return null
}
