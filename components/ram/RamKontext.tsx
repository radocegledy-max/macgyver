'use client'

import { createContext, use, type ReactNode } from 'react'

const KontextRamu = createContext<boolean>(false)

/**
 * Rám aplikácie (app/(rozpocet)/layout.tsx): prvý riadok obsahu (`RiadokRamu` v `HlavickaObrazovky`) kreslí nástroje
 * rámu (Agent, Vrátiť zmenu, Hľadať) iba v ňom – mimo rámu (prihlásenie, 404) iba tichý kontext. Panel agenta
 * a jeho počet sú v `AgentProvider` (components/agent/AgentKontext).
 */
export function RamProvider({ children }: { children: ReactNode }) {
  return <KontextRamu value={true}>{children}</KontextRamu>
}

/** Je komponent v ráme aplikácie (prihlásený, `app/(rozpocet)`)? Mimo neho (prihlásenie, 404) prvý riadok obsahu nie je. */
export function useVRame(): boolean {
  return use(KontextRamu)
}
