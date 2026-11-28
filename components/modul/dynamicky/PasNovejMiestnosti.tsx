'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { doplnMiestnostiVyskytov } from '@/lib/konfigurator/dynamicky/akcie'
import { pasNovejMiestnosti } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/**
 * Pás novej miestnosti (kolo k19 A5, vzhľad `PasPrepojenia`): miestnosť pridaná neskôr, ktorá nie je v žiadnej práci
 * konfigurátora, kým iná práca má všetky ostatné miestnosti (pred pridaním „celý byt“) – „Šatník zatiaľ nie je v: Stará
 * omietka, Stierkovanie a Maľba.“ a vedľajšie „Pridať“: jedna zmena pridá miestnosť do tých výskytov (oznam s Vrátiť).
 * Úmyselne vynechanú miestnosť (je v inej práci) nehlási. Iba pri úpravách.
 */
export function PasNovejMiestnosti() {
  const { z, konfig, zmen, upravy, definicia } = useDynamicky()
  const pas = useMemo(() => (upravy ? pasNovejMiestnosti(z) : null), [upravy, z])
  const vetaRef = useZvyraznenie<HTMLSpanElement>('pas-novej-miestnosti', pas?.veta ?? '')
  if (!pas) return null
  const pridaj = () => {
    if (!zmen(doplnMiestnostiVyskytov(definicia, konfig, pas.ciele, pas.kody), { oznam: pas.oznam, fokus: '[data-rz="pridat-novu-miestnost"]' })) return
    // pás zmizol – focus na otázku kroku (nestratí sa na body)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true }))
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="pas-novej-miestnosti">
      <Icon name="domov" size={18} />
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1" data-rz="veta-novej-miestnosti">
        {pas.veta}
      </span>
      <Button variant="secondary" size="sm" onClick={pridaj} data-rz="pridat-novu-miestnost">
        <Icon name="plus" size={16} />
        {pas.tlacidlo}
        <span className="sr-only"> – {pas.nazovPristupny}</span>
      </Button>
    </div>
  )
}
