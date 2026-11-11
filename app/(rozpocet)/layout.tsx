import type { ReactNode } from 'react'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { Obsah } from '@/components/shell/Obsah'
import { PaletaProvider } from '@/components/shell/PaletaProvider'
import { ShellProvider } from '@/components/shell/ShellProvider'
import { SkokNaObsah } from '@/components/shell/SkokNaObsah'
import { TopBar } from '@/components/shell/TopBar'
import { nacitajShell } from '@/lib/pohlady/shell'

/**
 * Shell všetkých obrazoviek rozpočtu: horná lišta, príkazová paleta (Ctrl K), údaje zákazky.
 * Layout ostáva pripojený pri prechodoch medzi obrazovkami (lišta, stav palety, živé súčty).
 */
export default async function RozpocetLayout({ children }: { children: ReactNode }) {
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
