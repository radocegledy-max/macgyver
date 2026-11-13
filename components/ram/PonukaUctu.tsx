'use client'

import { useMemo, useState } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { useTema } from '@/components/shell/ThemeProvider'
import { Icon } from '@/components/ui/Icon'
import { PonukaAkcii } from '@/components/ui/PonukaAkcii'
import { NAZVY_ROL, type Rola } from '@/lib/auth/role'
import { odhlasitSa } from '@/lib/auth/klient'
import { TRASY } from '@/lib/moduly'
import { polozkyUctu } from '@/lib/paleta'
import { polozkySpravyVPalete } from '@/lib/pohlady/sprava'

export type PouzivatelRamu = { meno: string; rola: Rola }

/**
 * Ponuka účtu v hornej lište mimo zákazky (Koncept 3 §3): tlačidlo s menom (na mobile ikona postavy) → Môj účet,
 * Tmavý režim (zapnuté / vypnuté, voľba sa uloží), Odhlásiť sa. Nad položkami tichý riadok „Prihlásený: meno“
 * a pri role Len na čítanie aj rola. Nahrádza pätičku „Prihlásený: …“ a prepínač témy v lište.
 */
export function PonukaUctu({ pouzivatel }: { pouzivatel: PouzivatelRamu }) {
  const { tema, prepni } = useTema()
  const [odhlasuje, setOdhlasuje] = useState(false)
  return (
    <PonukaAkcii
      rz="ponuka-uctu"
      hlavicka={
        <>
          Prihlásený: <span className="font-semibold text-ink">{pouzivatel.meno}</span>
          {pouzivatel.rola === 'citatel' && <span className="block font-semibold text-warn-ink">{NAZVY_ROL.citatel}</span>}
        </>
      }
      tlacidlo={
        <>
          <Icon name="pouzivatel" className="md:hidden" />
          <span className="sr-only">Účet – </span>
          <span className="sr-only md:not-sr-only md:max-w-44 md:truncate">{pouzivatel.meno}</span>
          <Icon name="dole" className="hidden md:block" />
        </>
      }
      triedaTlacidla="min-h-11 min-w-11 justify-center gap-1.5 rounded-xl px-2.5 text-[15px] font-semibold text-ink-2 hover:bg-card-2 hover:text-ink md:px-3"
      polozky={[
        { druh: 'odkaz', text: 'Môj účet', href: TRASY.ucet, rz: 'moj-ucet' },
        { druh: 'prepinac', text: 'Tmavý režim', zapnuty: tema === 'dark', onClick: prepni, rz: 'tmavy-rezim' },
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

/** Môj účet, Odhlásiť sa a obrazovky Správy, ktoré rola vidí, v palete Ctrl K (vždy – aj v zákazke, kde ponuka účtu nie je). */
export function PolozkyUctuVPalete({ pouzivatel }: { pouzivatel: PouzivatelRamu }) {
  const polozky = useMemo(
    () => [...polozkyUctu({ meno: pouzivatel.meno, odhlasit: () => void odhlasitSa() }), ...polozkySpravyVPalete(pouzivatel.rola)],
    [pouzivatel.meno, pouzivatel.rola],
  )
  usePolozkyPalety(polozky)
  return null
}
