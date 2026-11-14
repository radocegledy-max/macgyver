'use client'

import { useId } from 'react'
import { EditorMiestnosti, SuhrnMiestnosti } from '@/components/miestnosti/EditorMiestnosti'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import type { Operacia } from '@/lib/operacie'
import { useRozpocet } from '@/lib/store/react'

/**
 * Box **Miestnosti** v kroku 2 nad výmerami (docs/KONFIGURATOR-DYNAMICKY.md §6.4): hlavička „Miestnosti“ so súhrnom
 * („7 miestností · **68,4 m²** podlahy · **195 m²** stien“) a zdieľaný `EditorMiestnosti` rozbalený. Miestnosti
 * zákazky sa zadávajú raz a počítajú z nich všetky konfigurátory s definíciou.
 */
export function MiestnostiZakazky({ sablona, upravy, onZmena }: { sablona: SablonaMiestnosti[]; upravy: boolean; onZmena: (ops: Operacia[], znacka?: string) => void }) {
  const id = useId()
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti)
  const vypocet = useRozpocet((s) => s.rozpocet.vypocetMiestnosti)
  return (
    <section aria-labelledby={`${id}-n`} data-rz="miestnosti-zakazky" className="mt-6 rounded-card bg-card px-5 py-4 ramik md:px-6">
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
          Miestnosti
        </h2>
        <SuhrnMiestnosti miestnosti={miestnosti} vypocet={vypocet} />
      </div>
      <div className="mt-3">
        <EditorMiestnosti miestnosti={miestnosti} vypocet={vypocet} sablona={sablona} upravy={upravy} onZmena={onZmena} />
      </div>
    </section>
  )
}
