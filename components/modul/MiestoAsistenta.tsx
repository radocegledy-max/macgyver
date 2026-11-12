'use client'

import type { ReactNode } from 'react'

/**
 * Miesto pre asistenta modulu v slote `plavajuce` prekrytia (Main:743–832): AssistantFab a AssistantPanel sú ukotvené
 * k prekrytiu (mimo posúvanej časti). Asistent ostáva pripojený aj v zobrazení Pre klienta (zachová výsledok príkazu
 * a hľadanie cien) – tlačidlo a panel sa vtedy skryjú samy (`useKonfigurator().zobrazenie`, Main:1859). Stav modulu
 * (skoky na riadok, zobrazenie) má asistent cez `useKonfigurator()`, návrhy cez obchod (`pridajNavrh` → duchové riadky
 * a rozdiel).
 */
export function MiestoAsistenta({ children }: { children?: ReactNode }) {
  return children
}
