import type { ReactNode } from 'react'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { Obsah } from '@/components/shell/Obsah'
import { PaletaProvider } from '@/components/shell/PaletaProvider'
import { ShellProvider } from '@/components/shell/ShellProvider'
import { SkokNaObsah } from '@/components/shell/SkokNaObsah'
import { TopBar } from '@/components/shell/TopBar'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajShell } from '@/lib/pohlady/shell'

/**
 * Shell všetkých obrazoviek rozpočtu: horná lišta, príkazová paleta (Ctrl K), údaje zákazky.
 * Layout ostáva pripojený pri prechodoch medzi obrazovkami (lišta, stav palety, živé súčty).
 * Bez prihlásenia sa sem nikto nedostane: proxy presmeruje bez cookie, stráž overí reláciu na serveri.
 */
export default async function RozpocetLayout({ children }: { children: ReactNode }) {
  await vyzadujPouzivatela()
  const udaje = await nacitajShell()
  return (
    <ShellProvider udaje={udaje}>
      <PaletaProvider>
        <SkokNaObsah />
        <TopBar />
        <Obsah>{children}</Obsah>
        <CommandPalette />
      </PaletaProvider>
    </ShellProvider>
  )
}
