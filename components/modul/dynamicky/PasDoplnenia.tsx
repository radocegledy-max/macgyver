'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { nicNiePridane } from '@/lib/kalkulacia/konfigurator'
import { doplnPodlaZakazky } from '@/lib/konfigurator/dynamicky/akcie'
import { doplnenieZakazky } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/** „A, B a C“. */
const zoznam = (casti: readonly string[]) => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/**
 * Pás doplnenia podľa zákazky (docs/KONFIGURATOR-REZIA.md §2.1.4, kolo k17 U11 – vzhľad `PasPrepojenia`): keď modul už
 * niečo má a väzba niektorej dlaždice na obsah zákazky platí, hoci ju modul nikdy nemal – „Podľa zákazky ešte chýba:
 * Osádzanie okien (okná) · 2 hod.“ a jedno vedľajšie tlačidlo „Pridať · 70 €“ (`doplnPodlaZakazky` – iba pridáva, jedna
 * zmena, oznam s Vrátiť). Odobratú dlaždicu znova neponúkne. Kým nie je nič pridané, sú tu rýchle štarty. Iba pri úpravách.
 */
export function PasDoplnenia() {
  const { z, konfig, zmen, akcia, upravy, definicia } = useDynamicky()
  const pas = useMemo(() => (upravy && !nicNiePridane(definicia, konfig) ? doplnenieZakazky(z) : null), [upravy, definicia, konfig, z])
  const vetaRef = useZvyraznenie<HTMLSpanElement>('pas-doplnenia', pas?.veta ?? '')
  if (!pas) return null
  const pridaj = () => {
    const r = doplnPodlaZakazky(akcia, konfig)
    if (r.pridane.length === 0) return
    const nazvy = r.pridane.flatMap((id) => definicia.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === id)?.nazov ?? [])
    zmen(r.konfig, { oznam: `Pridané: ${zoznam(nazvy)}`, fokus: '[data-rz="nadpis-kroku"]' })
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true }))
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="pas-doplnenia">
      <Icon name="prepoj" size={18} />
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1 num" data-rz="veta-doplnenia">
        {pas.veta}
      </span>
      <Button variant="secondary" size="sm" className="max-md:whitespace-normal max-md:text-left" onClick={pridaj} data-rz="doplnit-podla-zakazky">
        <Icon name="plus" size={16} />
        {pas.tlacidlo}
        <span className="sr-only"> – {pas.nazovPristupny}</span>
      </Button>
    </div>
  )
}
