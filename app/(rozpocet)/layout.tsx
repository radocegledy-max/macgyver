import type { ReactNode } from 'react'
import { AgentProvider } from '@/components/agent/AgentKontext'
import { BocnyPanel } from '@/components/ram/BocnyPanel'
import { FocusPoPrechode } from '@/components/ram/FocusPoPrechode'
import { HornaListaMobil } from '@/components/ram/HornaListaMobil'
import { PolozkyUctuVPalete } from '@/components/ram/PonukaUctu'
import { RamAplikacie } from '@/components/ram/RamAplikacie'
import { RamProvider } from '@/components/ram/RamKontext'
import { StavUkladaniaRamu } from '@/components/ram/RiadokRamu'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { ObchodRozpoctu } from '@/components/shell/ObchodRozpoctu'
import { Obsah } from '@/components/shell/Obsah'
import { PaletaProvider } from '@/components/shell/PaletaProvider'
import { ShellProvider } from '@/components/shell/ShellProvider'
import { SkokNaObsah } from '@/components/shell/SkokNaObsah'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { jeVzorFirmy } from '@/lib/data/vzor'
import { nacitajShell } from '@/lib/pohlady/shell'
import { skupinySpravy, vidiSpravu } from '@/lib/pohlady/sprava'
import type { RezimUprav } from '@/lib/store'

/**
 * Rám všetkých obrazoviek aplikácie (Vzhľad B §3): vľavo tmavý bočný panel (od 1 024 px; mimo zákazky Zákazky
 * a Správa s jej obrazovkami, v zákazke kroky a konfigurátory, dole Zákazka spolu a účet), pod 1 024 px horná lišta so
 * zásuvkou a pásom krokov; vpravo obsah obrazovky (prvý riadok s kontextom a nástrojmi kreslí `HlavickaObrazovky`,
 * obrazovka kroku 1 – 3 si na koniec vloží spodnú lištu `SpodnaLista`), panel Agent (`AgentProvider`) a príkazová paleta (Ctrl K). Údaje zákazky
 * a obchod rozpočtu sú jeden stav pre panel (sumy konfigurátorov a zákazky naživo), prvý riadok (Vrátiť zmenu) aj
 * všetky kroky. Layout ostáva pripojený pri prechodoch medzi obrazovkami. „Správa“ v paneli a palete iba pre rolu,
 * ktorá vidí niektorú jej obrazovku. Bez prihlásenia sa sem nikto nedostane: proxy presmeruje bez cookie, stráž overí
 * reláciu na serveri.
 */
export default async function RozpocetLayout({ children }: { children: ReactNode }) {
  const pouzivatel = await vyzadujPouzivatela()
  // aktívny rozpočet sa načíta raz za požiadavku (React cache) – zdieľa ho aj nacitajShell
  const [udaje, aktivny] = await Promise.all([nacitajShell(), nacitajAktivnyRozpocetAkJe()])
  // odoslaná verzia je uzamknutá, staršia verzia je iba na prezretie; rola Len na čítanie úpravy nepovolí
  const sprava = vidiSpravu(pouzivatel.rola)
  const menuSpravy = skupinySpravy(pouzivatel.rola).map((s) => ({ kluc: s.kluc, nazov: s.nazov, obrazovky: s.obrazovky.map(({ kluc, nazov }) => ({ kluc, nazov })) }))
  const panel = {
    sprava: menuSpravy,
    pouzivatel: { meno: pouzivatel.meno, rola: pouzivatel.rola },
    zakazka: aktivny ? { id: aktivny.zakazka.id, cislo: aktivny.zakazka.cislo } : null,
  }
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
          // firma zákazky je platiteľ DPH (odoslaná verzia podľa snímky) – súčty bez DPH u neplatiteľa
          platitelDph={aktivny?.platitelDph ?? true}
          // definície dynamických konfigurátorov – skoky na výskyt a dlaždice v palete Ctrl K
          konfiguratory={aktivny && { definicie: aktivny.definicie, aktivne: aktivny.aktivneDefinicie }}
        >
          {/* e-mail pre „Prihlásiť sa“ pri lište, keď relácia skončí (kolo k24 a-A3); vzor firmy – pás v hlavičke (a-A2) */}
          <RamProvider email={pouzivatel.email} vzor={jeVzorFirmy(aktivny?.zakazka.id)}>
            {/* Agent na každej obrazovke rámu: tlačidlo v prvom riadku obsahu a jeden panel (vnútri obchodu – skripty a pravidlá menia zákazku) */}
            <AgentProvider rola={pouzivatel.rola}>
              <RamAplikacie>
                <SkokNaObsah />
                <BocnyPanel {...panel} />
                <HornaListaMobil {...panel} />
                <Obsah>{children}</Obsah>
              </RamAplikacie>
              <FocusPoPrechode />
              <PolozkyUctuVPalete pouzivatel={panel.pouzivatel} />
              <StavUkladaniaRamu />
              <CommandPalette sprava={sprava} novy={pouzivatel.rola !== 'citatel'} />
            </AgentProvider>
          </RamProvider>
        </ObchodRozpoctu>
      </PaletaProvider>
    </ShellProvider>
  )
}
