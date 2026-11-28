'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useAgentAkJe } from '@/components/agent/AgentKontext'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { jeTrasaZakazky } from './kroky'

/**
 * Obal rámu aplikácie (Vzhľad B §3): pod 1 024 px stĺpec (horná lišta, obsah), od 1 024 px riadok (bočný panel,
 * obsah). `data-rz="ram"` a `data-stav` (`zakazka` / `mimo`) sú pre testy a ďalšie obrazovky – v zákazke je bočný panel
 * s krokmi, mimo nej Zákazky a Správa.
 *
 * Otvorený panel Agent (`data-agent="otvoreny"`, kolo k18 R5) pri 768 – 1 279 px obsah neprekrýva: rám mu uvoľní miesto
 * vpravo (šírka panela + 12 px okraj) a obsah aj spodná lišta sa zúžia. Od 1 024 px sa pritom bočný panel skryje (kým je
 * panel Agent otvorený – inak by obsahu ostalo 280 px), pod 1 024 px je panel užší (najviac 460 px, obsahu ostane aspoň
 * 396 px). Od 1 280 px miesto uvoľňuje obrazovka sama (Skladanie – stĺpec rozpočtu), pod 768 px je panel modálny cez
 * celé okno – oboje bez zmeny.
 */
export function RamAplikacie({ children }: { children: ReactNode }) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const agent = useAgentAkJe()?.otvoreny ?? false
  return (
    <div
      data-rz="ram"
      data-stav={jeTrasaZakazky(cesta) && zakazka !== null ? 'zakazka' : 'mimo'}
      data-agent={agent ? 'otvoreny' : undefined}
      className={`group/ram flex min-h-dvh flex-col lg:flex-row ${PANEL_AGENTA}`}
    >
      {children}
    </div>
  )
}

/**
 * Miesto pre otvorený panel Agent pri 768 – 1 279 px: 768 – 1 023 px panel `min(460 px, 100vw − 408 px)` a obsah o neho
 * + 12 px užší, 1 024 – 1 279 px panel 460 px a obsah o 472 px užší (bočný panel skrytý – `BocnyPanel`). Šírka panela sa
 * nastavuje z rámu (panel je súrodenec rámu v `body`), aby rám a panel mali vždy tú istú mieru.
 */
const PANEL_AGENTA = [
  'md:max-lg:data-[agent=otvoreny]:pr-[calc(min(460px,100vw_-_408px)_+_12px)]',
  'md:max-lg:[&[data-agent=otvoreny]~[data-rz=agent-panel]]:w-[min(460px,100vw_-_408px)]',
  'lg:max-xl:data-[agent=otvoreny]:pr-[472px]',
].join(' ')
