'use client'

import { createContext, use, useMemo, type ReactNode } from 'react'

type Ram = { email: string | null; vzor: boolean }

const KontextRamu = createContext<Ram | null>(null)

/**
 * Rám aplikácie (app/(rozpocet)/layout.tsx): prvý riadok obsahu (`RiadokRamu` v `HlavickaObrazovky`) kreslí nástroje
 * rámu (Agent, Vrátiť zmenu, Hľadať) iba v ňom – mimo rámu (prihlásenie, 404) iba tichý kontext. Panel agenta
 * a jeho počet sú v `AgentProvider` (components/agent/AgentKontext).
 *
 * `email` prihláseného zo servera (kolo k24 a-A3) – „Prihlásiť sa“ pri lište ho dá prihláseniu v novej karte, keď
 * relácia skončí. `vzor` = aktívna zákazka je vzor firmy (kolo k24 a-A2 – pás „Toto je vzor firmy …“ v hlavičke
 * obrazovky zákazky). Hodnoty sa po hydratácii nemenia bez činu používateľa (iná zákazka = nové načítanie rámu –
 * pravidlo kontextov rámu v docs/PRAVIDLA-VYVOJA.md).
 */
export function RamProvider({ email = null, vzor = false, children }: { email?: string | null; vzor?: boolean; children: ReactNode }) {
  const hodnota = useMemo(() => ({ email, vzor }), [email, vzor])
  return <KontextRamu value={hodnota}>{children}</KontextRamu>
}

/** Je komponent v ráme aplikácie (prihlásený, `app/(rozpocet)`)? Mimo neho (prihlásenie, 404) prvý riadok obsahu nie je. */
export function useVRame(): boolean {
  return use(KontextRamu) !== null
}

/** Aktívna zákazka rámu je vzor firmy (kolo k24 a-A2). */
export function useVzorRamu(): boolean {
  return use(KontextRamu)?.vzor ?? false
}

/** E-mail prihláseného používateľa rámu (mimo rámu `null`). */
export function useEmailRamu(): string | null {
  return use(KontextRamu)?.email ?? null
}
