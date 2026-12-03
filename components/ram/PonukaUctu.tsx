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
 * Ponuka účtu v štýle Geppetto (`shop-account-menu`):
 * - v bočnom paneli (predvolené): iniciály v tónovanom kruhu, meno, podtitul `Účet · <rola>`, otvára sa nahor;
 * - v mobilnej hornej lište (`mobil`): kompaktný chip vpravo (max 156 px) s menom, rolou a zobáčikom, otvára sa nadol.
 */
export function PonukaUctu({ pouzivatel, mobil = false }: { pouzivatel: PouzivatelRamu; mobil?: boolean }) {
  const { tema, prepni } = useTema()
  const { mozeInstalovat } = useStavPwa()
  const [odhlasuje, setOdhlasuje] = useState(false)
  const nazovRoly = NAZVY_ROL[pouzivatel.rola]
  return (
    <PonukaAkcii
      rz={mobil ? 'ponuka-uctu-mobil' : 'ponuka-uctu'}
      smer={mobil ? 'dole' : 'hore'}
      zarovnanie={mobil ? 'vpravo' : 'vlavo'}
      className={mobil ? 'max-w-[164px]' : 'w-full'}
      hlavicka={
        <>
          Prihlásený: <span className="font-bold text-ink">{pouzivatel.meno}</span>
          <span className="block text-xs font-medium text-ink-2">{nazovRoly}</span>
        </>
      }
      tlacidlo={
        mobil ? (
          <>
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className="block truncate text-[13px] font-bold text-panel-ink">{pouzivatel.meno}</span>
              <span className="mt-0.5 block truncate text-[10.5px] font-medium text-panel-ink-2">Účet · {nazovRoly}</span>
            </span>
            <span className="sr-only">Účet – {pouzivatel.meno}</span>
            <span aria-hidden="true" className="shrink-0 text-[10px] text-panel-ink-2">
              ▾
            </span>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="grid size-[32px] shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-extrabold text-accent-ink">
              {inicialy(pouzivatel.meno)}
            </span>
            <span className="sr-only">Účet – </span>
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className="block truncate text-[13.5px] font-bold text-panel-ink">{pouzivatel.meno}</span>
              <span className="mt-0.5 block truncate text-[11.5px] font-medium text-panel-ink-2">Účet · {nazovRoly}</span>
            </span>
          </>
        )
      }
      triedaTlacidla={
        mobil
          ? 'min-h-11 max-w-[164px] gap-1.5 rounded-[10px] border border-panel-line bg-card px-2.5 py-1.5 text-panel-ink hover:bg-panel-aktivny aria-expanded:border-accent-2 aria-expanded:bg-accent-soft'
          : 'min-h-11 w-full gap-2.5 rounded-[10px] px-2 py-1.5 text-panel-ink hover:bg-panel-aktivny aria-expanded:bg-panel-aktivny'
      }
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
