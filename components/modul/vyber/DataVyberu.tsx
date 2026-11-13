'use client'

import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import type { CennikModulu, PolozkaKonfiguratora } from '@/lib/sprava/typy'

/** Dáta pohľadu Konfigurátor zo servera (stránka modulu) – cenník modulu, merné jednotky a čo smie používateľ. */
export type DataVyberu = {
  /** cenník modulu (`cennikModulu`); null = bez prístupu (Čitateľ) alebo chyba – vidno iba vybrané položky */
  cennik: CennikModulu | null
  /** značky merných jednotiek z číselníka (vlastná položka); prázdne = voľný text */
  merneJednotky: readonly string[]
  /**
   * aktívne miestnosti zo Správy → Číselníky („1.01 Chodba“) – návrhy v poli Miestnosť položky (pole ostáva voľné,
   * deaktivovaná miestnosť sa neponúka, ale položky, ktoré ju majú, ju majú ďalej); vynechané = bez návrhov
   */
  miestnosti?: readonly string[]
  /** id verzie rozpočtu („Uložiť do cenníka“) */
  verziaId: string
  /** ponúknuť „Uložiť do cenníka“ (Admin, Rozpočtár) – pri odpovedi `pristup` sa akcia skryje */
  ulozitDoCennika: boolean
  /** odkaz „Doplniť cenník“ do Správy (Admin) */
  spravaCennika: boolean
}

export type HodnotaVyberu = DataVyberu & {
  /** všetky položky cenníka modulu podľa id */
  cennikPodlaId: ReadonlyMap<string, PolozkaKonfiguratora>
  /** server zápis do cenníka odmietol (`pristup`) – akcia sa už neponúka */
  bezPravaCennika: boolean
  nastavBezPravaCennika: () => void
}

const Kontext = createContext<HodnotaVyberu | null>(null)

const PRAZDNE: DataVyberu = { cennik: null, merneJednotky: [], verziaId: '', ulozitDoCennika: false, spravaCennika: false }

export function DataVyberuProvider({ data, children }: { data: DataVyberu | undefined; children: ReactNode }) {
  const d = data ?? PRAZDNE
  const [bezPrava, setBezPrava] = useState(false)
  const cennikPodlaId = useMemo(
    () => new Map((d.cennik?.sekcie ?? []).flatMap((s) => s.polozky.map((p) => [p.id, p] as const))),
    [d.cennik],
  )
  const hodnota = useMemo<HodnotaVyberu>(
    () => ({ ...d, cennikPodlaId, bezPravaCennika: bezPrava, nastavBezPravaCennika: () => setBezPrava(true) }),
    [d, cennikPodlaId, bezPrava],
  )
  return <Kontext value={hodnota}>{children}</Kontext>
}

/** Dáta výberu z cenníka; mimo poskytovateľa prázdne (bez cenníka). */
export function useDataVyberu(): HodnotaVyberu {
  const h = use(Kontext)
  return h ?? { ...PRAZDNE, cennikPodlaId: new Map(), bezPravaCennika: true, nastavBezPravaCennika: () => {} }
}
