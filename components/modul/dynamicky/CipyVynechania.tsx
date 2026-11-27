'use client'

import { cx } from '@/components/ui/cx'
import { DOPLNOK_CIPU } from '@/components/ui/Volba'
import type { Dlazdica, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { prepniVynechanu } from '@/lib/konfigurator/dynamicky/akcie'
import { cipyVynechania, malym } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca, RiadokEditora } from './ParameterVolby'

/**
 * Čipy „Kde“ pri dlaždici s odvodeným množstvom (docs/KONFIGURATOR-PODLAHA.md §5 `CipyVynechania` – soklové lišty):
 * miestnosti, z ktorých sa ráta, s hodnotou („Obývačka 17,20 m“), všetky zapnuté; ťuk miestnosť vypne / zapne
 * (`prepniVynechanu` – Chodba bez líšt), počet sa prepočíta naživo. Čitateľ vidí čipy na čítanie.
 */
export function CipyVynechania({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, zmen, upravy } = useDynamicky()
  const cipy = cipyVynechania(z, dl, vysledok)
  if (cipy.length === 0) return null
  const zapnute = cipy.some((c) => c.zapnuta)
  return (
    <RiadokEditora popis="Kde" skupina rz="kde-vynechania">
      {cipy.map((c) => (
        <CipPrepinaca
          key={c.kod}
          kod={c.kod}
          zapnuty={c.zapnuta}
          disabled={!upravy}
          onClick={() => zmen(prepniVynechanu(konfig, dl.id, vyskyt.id, c.kod))}
          rz="kde-vynechania-miestnost"
        >
          <span>{c.nazov}</span>{' '}
          <span className={cx(DOPLNOK_CIPU, c.zapnuta && 'text-accent-ink')}>{c.hodnota}</span>
        </CipPrepinaca>
      ))}
      {upravy && (
        <p className="basis-full text-[13px] text-ink-2" data-rz="kde-vynechania-veta">
          {zapnute ? `Ťuknutím vypnete miestnosť, kde ${malym(dl.nazov)} netreba.` : 'Žiadna miestnosť – nič sa neráta.'}
        </p>
      )}
    </RiadokEditora>
  )
}
