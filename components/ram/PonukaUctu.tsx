'use client'

import { useMemo, useState } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { spustitInstalaciuPwa, useStavPwa } from '@/components/shell/PwaRegistracia'
import { useTema } from '@/components/shell/ThemeProvider'
import { PonukaAkcii } from '@/components/ui/PonukaAkcii'
import { NAZVY_ROL, type Rola } from '@/lib/auth/role'
import { odhlasitSa } from '@/lib/auth/klient'
import { TRASY } from '@/lib/moduly'
import { polozkyUctu } from '@/lib/paleta'
import { polozkySpravyVPalete } from '@/lib/pohlady/sprava'
import { inicialy } from './kroky'

export type PouzivatelRamu = { meno: string; rola: Rola }

/**
 * Ponuka účtu na spodku bočného panela (Vzhľad B §3, predloha: kruh 30 px s iniciálami a meno) – v zákazke aj mimo
 * nej. Otvorí sa nad tlačidlom: Môj účet, Tmavý režim (zapnuté / vypnuté, voľba sa uloží), Odhlásiť sa. Nad položkami
 * tichý riadok „Prihlásený: meno“ a pri role Len na čítanie aj rola. Prístupný názov tlačidla „Účet – meno“.
 */
export function PonukaUctu({ pouzivatel }: { pouzivatel: PouzivatelRamu }) {
  const { tema, prepni } = useTema()
  const { mozeInstalovat } = useStavPwa()
  const [odhlasuje, setOdhlasuje] = useState(false)
  return (
    <PonukaAkcii
      rz="ponuka-uctu"
      smer="hore"
      zarovnanie="vlavo"
      className="w-full"
      hlavicka={
        <>
          Prihlásený: <span className="font-bold text-ink">{pouzivatel.meno}</span>
          {pouzivatel.rola === 'citatel' && <span className="block font-bold text-warn-ink">{NAZVY_ROL.citatel}</span>}
        </>
      }
      tlacidlo={
        <>
          <span aria-hidden="true" className="grid size-[30px] shrink-0 place-items-center rounded-full bg-panel-line text-[11px] font-extrabold text-white">
            {inicialy(pouzivatel.meno)}
          </span>
          <span className="sr-only">Účet – </span>
          <span className="min-w-0 flex-1 truncate text-left">{pouzivatel.meno}</span>
        </>
      }
      triedaTlacidla="min-h-11 w-full gap-2.5 rounded-xl px-1 text-[14px] font-semibold text-panel-ink hover:bg-panel-aktivny hover:text-white focus-visible:outline-panel-accent aria-expanded:bg-panel-aktivny aria-expanded:text-white"
      polozky={[
        { druh: 'odkaz', text: 'Môj účet', href: TRASY.ucet, rz: 'moj-ucet' },
        { druh: 'prepinac', text: 'Tmavý režim', zapnuty: tema === 'dark', onClick: prepni, rz: 'tmavy-rezim' },
        ...(mozeInstalovat
          ? [
              {
                text: 'Nainštalovať aplikáciu',
                rz: 'nainstalovat-pwa',
                onClick: () => void spustitInstalaciuPwa(),
              },
            ]
          : []),
        { druh: 'oddelovac' },
        {
          text: odhlasuje ? 'Odhlasujem…' : 'Odhlásiť sa',
          disabled: odhlasuje,
          rz: 'odhlasit',
          onClick: () => {
            setOdhlasuje(true)
            void odhlasitSa()
          },
        },
      ]}
    />
  )
}

/** Môj účet, Odhlásiť sa a obrazovky Správy, ktoré rola vidí, v palete Ctrl K. */
export function PolozkyUctuVPalete({ pouzivatel }: { pouzivatel: PouzivatelRamu }) {
  const polozky = useMemo(
    () => [...polozkyUctu({ meno: pouzivatel.meno, odhlasit: () => void odhlasitSa() }), ...polozkySpravyVPalete(pouzivatel.rola)],
    [pouzivatel.meno, pouzivatel.rola],
  )
  usePolozkyPalety(polozky)
  return null
}
