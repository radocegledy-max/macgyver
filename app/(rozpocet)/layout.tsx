import type { ReactNode } from 'react'
import { HornaLista } from '@/components/ram/HornaLista'
import { PasKrokov } from '@/components/ram/PasKrokov'
import { RamProvider } from '@/components/ram/RamKontext'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { ObchodRozpoctu } from '@/components/shell/ObchodRozpoctu'
import { Obsah } from '@/components/shell/Obsah'
import { PaletaProvider } from '@/components/shell/PaletaProvider'
import { ShellProvider } from '@/components/shell/ShellProvider'
import { SkokNaObsah } from '@/components/shell/SkokNaObsah'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { nacitajShell } from '@/lib/pohlady/shell'
import { vidiSpravu } from '@/lib/pohlady/sprava'
import type { RezimUprav } from '@/lib/store'

/**
 * Rám všetkých obrazoviek aplikácie (Koncept 3 §3): horná lišta (mimo zákazky / v zákazke), pod ňou na obrazovkách
 * zákazky pás krokov, potom obsah obrazovky (obrazovka kroku 1 – 3 si na koniec vloží spodnú lištu `SpodnaLista`),
 * príkazová paleta (Ctrl K). Údaje zákazky a obchod rozpočtu sú jeden stav pre lištu (suma zákazky, Vrátiť zmenu),
 * pás krokov (Skladanie) aj všetky kroky. Layout ostáva pripojený pri prechodoch medzi obrazovkami.
 * „Správa“ v lište a palete iba pre rolu, ktorá vidí niektorú jej obrazovku. Bez prihlásenia sa sem nikto nedostane:
 * proxy presmeruje bez cookie, stráž overí reláciu na serveri.
 */
export default async function RozpocetLayout({ children }: { children: ReactNode }) {
  const pouzivatel = await vyzadujPouzivatela()
  // aktívny rozpočet sa načíta raz za požiadavku (React cache) – zdieľa ho aj nacitajShell
  const [udaje, aktivny] = await Promise.all([nacitajShell(), nacitajAktivnyRozpocetAkJe()])
  // odoslaná verzia je uzamknutá, staršia verzia je iba na prezretie; rola Len na čítanie úpravy nepovolí
  const sprava = vidiSpravu(pouzivatel.rola)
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
          <RamProvider>
            <div className="flex min-h-dvh flex-col">
              <SkokNaObsah />
              <HornaLista sprava={sprava} pouzivatel={{ meno: pouzivatel.meno, rola: pouzivatel.rola }} zakazkaId={aktivny?.zakazka.id ?? null} />
              <PasKrokov />
              <Obsah>{children}</Obsah>
            </div>
            <CommandPalette sprava={sprava} novy={pouzivatel.rola !== 'citatel'} />
          </RamProvider>
        </ObchodRozpoctu>
      </PaletaProvider>
    </ShellProvider>
  )
}
