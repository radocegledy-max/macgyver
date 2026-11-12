'use client'

import { plural } from '@/lib/kalkulacia/format'
import { useVysledok } from '@/lib/store/react'
import { useKonfigurator } from './KonfiguratorKontext'

/**
 * „Prirážka pod minimom“ (R30, R42 – dizajn ju nemá) pod lištou prirážky: tichý riadok `warn-soft` s vetou enginu
 * („Prirážka modulu je 20,0 %, minimum je 25,0 %.“) a počtom položiek s vlastnou prirážkou pod minimom. Minimum
 * nastavuje admin v Nastaveniach; bez neho engine nič nehlási a riadok je prázdny.
 */
export function UpozorneniePrirazky() {
  const { kod } = useKonfigurator()
  const modul = useVysledok((v) => v.moduly[kod]?.upozornenia.find((u) => u.kod === 'prirazkaModuluPodMinimom')?.sprava ?? null)
  const polozky = useVysledok((v) => v.moduly[kod]?.upozornenia.filter((u) => u.kod === 'prirazkaPolozkyPodMinimom').length ?? 0)
  const casti = [
    modul,
    polozky > 0 ? `Pod minimom je aj vlastná prirážka ${plural(polozky, 'položky', 'položiek', 'položiek')}.` : null,
  ].filter(Boolean)
  return (
    <div role="status" data-rz="prirazka-pod-minimom">
      {casti.length > 0 && <p className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium text-warn-ink">{casti.join(' ')}</p>}
    </div>
  )
}
