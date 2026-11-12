import type { ReactNode } from 'react'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { ObchodRozpoctu } from '@/components/shell/ObchodRozpoctu'
import { Obsah } from '@/components/shell/Obsah'
import { PaletaProvider } from '@/components/shell/PaletaProvider'
import { PataShellu } from '@/components/shell/PataShellu'
import { ShellProvider } from '@/components/shell/ShellProvider'
import { SkokNaObsah } from '@/components/shell/SkokNaObsah'
import { TopBar } from '@/components/shell/TopBar'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { nacitajShell } from '@/lib/pohlady/shell'
import type { RezimUprav } from '@/lib/store'

/**
 * Shell všetkých obrazoviek rozpočtu: horná lišta, príkazová paleta (Ctrl K), údaje zákazky a obchod rozpočtu
 * (jeden stav pre lištu, rozcestník pod prekrytím, konfigurátory aj Výmery), pod obsahom pätička s účtom
 * (Môj účet, Nastavenia pre Admina, Odhlásiť sa – R20).
 * Layout ostáva pripojený pri prechodoch medzi obrazovkami (lišta, stav palety, živé súčty, obchod a jeho história).
 * Bez prihlásenia sa sem nikto nedostane: proxy presmeruje bez cookie, stráž overí reláciu na serveri.
 */
export default async function RozpocetLayout({ children }: { children: ReactNode }) {
  const pouzivatel = await vyzadujPouzivatela()
  // aktívny rozpočet sa načíta raz za požiadavku (React cache) – zdieľa ho aj nacitajShell
  const [udaje, aktivny] = await Promise.all([nacitajShell(), nacitajAktivnyRozpocetAkJe()])
  // odoslaná verzia je uzamknutá, staršia verzia je iba na prezretie; rola Len na čítanie úpravy nepovolí
  const rezim: RezimUprav | null =
    aktivny &&
    (aktivny.verzia.uzamknuta ? 'zamknute' : !aktivny.verzia.posledna ? 'stara' : aktivny.smieUpravovat ? 'uprava' : 'iba-citanie')
  return (
    <ShellProvider udaje={udaje}>
      <PaletaProvider>
        {/* bez aktívnej zákazky (prázdna databáza) obchod nie je – /zakazky a /novy ho nepotrebujú */}
        <ObchodRozpoctu
          pociatocny={
            aktivny && rezim && { rozpocet: aktivny.rozpocet, verziaRozpoctuId: aktivny.verzia.id, verzie: aktivny.verzieRiadkov, rezim }
          }
          minimalnaPrirazka={aktivny?.minimalnaPrirazka ?? null}
        >
          <SkokNaObsah />
          <TopBar />
          <Obsah>{children}</Obsah>
          <PataShellu pouzivatel={{ meno: pouzivatel.meno, rola: pouzivatel.rola }} />
          <CommandPalette />
        </ObchodRozpoctu>
      </PaletaProvider>
    </ShellProvider>
  )
}
