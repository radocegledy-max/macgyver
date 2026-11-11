import type { ReactNode } from 'react'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { ObchodRozpoctu } from '@/components/shell/ObchodRozpoctu'
import { Obsah } from '@/components/shell/Obsah'
import { PaletaProvider } from '@/components/shell/PaletaProvider'
import { ShellProvider } from '@/components/shell/ShellProvider'
import { SkokNaObsah } from '@/components/shell/SkokNaObsah'
import { TopBar } from '@/components/shell/TopBar'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocet } from '@/lib/data/rozpocet'
import { nacitajShell } from '@/lib/pohlady/shell'
import type { RezimUprav } from '@/lib/store'

/**
 * Shell všetkých obrazoviek rozpočtu: horná lišta, príkazová paleta (Ctrl K), údaje zákazky a obchod rozpočtu
 * (jeden stav pre lištu, rozcestník pod prekrytím, konfigurátory aj Výmery).
 * Layout ostáva pripojený pri prechodoch medzi obrazovkami (lišta, stav palety, živé súčty, obchod a jeho história).
 * Bez prihlásenia sa sem nikto nedostane: proxy presmeruje bez cookie, stráž overí reláciu na serveri.
 */
export default async function RozpocetLayout({ children }: { children: ReactNode }) {
  const pouzivatel = await vyzadujPouzivatela()
  const [udaje, aktivny, smie] = await Promise.all([nacitajShell(), nacitajAktivnyRozpocet(), smieUpravovat(pouzivatel)])
  // odoslaná verzia je uzamknutá; rola Len na čítanie (alebo dátová vrstva) úpravy nepovolí
  const rezim: RezimUprav = aktivny.verzia.uzamknuta ? 'zamknute' : aktivny.smieUpravovat && smie ? 'uprava' : 'iba-citanie'
  return (
    <ShellProvider udaje={udaje}>
      <PaletaProvider>
        <ObchodRozpoctu
          pociatocny={{ rozpocet: aktivny.rozpocet, verziaRozpoctuId: aktivny.verzia.id, verzie: aktivny.verzieRiadkov, rezim }}
        >
          <SkokNaObsah />
          <TopBar />
          <Obsah>{children}</Obsah>
          <CommandPalette />
        </ObchodRozpoctu>
      </PaletaProvider>
    </ShellProvider>
  )
}
