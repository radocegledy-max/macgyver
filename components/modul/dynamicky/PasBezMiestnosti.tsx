'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { priradMiestnostiVyskytom } from '@/lib/konfigurator/dynamicky/akcie'
import { pasBezMiestnosti } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/**
 * Pás výskytov bez miestností (kolo k20 A3, vzhľad `PasNovejMiestnosti`): práce, ktoré skript alebo štart pridal
 * v zákazke bez miestností a pridanie miestností ich nedoplnilo – „Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4
 * nemajú miestnosti.“ a vedľajšie „Priradiť miestnosti“: jedna zmena priradí každej predvolené miestnosti jej dlaždice
 * (oznam s Vrátiť). Iba pri úpravách.
 */
export function PasBezMiestnosti() {
  const { z, konfig, zmen, upravy, definicia } = useDynamicky()
  const pas = useMemo(() => (upravy ? pasBezMiestnosti(z) : null), [upravy, z])
  const vetaRef = useZvyraznenie<HTMLSpanElement>('pas-bez-miestnosti', pas?.veta ?? '')
  if (!pas) return null
  const prirad = () => {
    if (!zmen(priradMiestnostiVyskytom(definicia, konfig, pas.ciele), { oznam: pas.oznam, fokus: '[data-rz="priradit-miestnosti"]' })) return
    // pás zmizol – focus na otázku kroku (nestratí sa na body)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true }))
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="pas-bez-miestnosti">
      <Icon name="domov" size={18} />
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1" data-rz="veta-bez-miestnosti">
        {pas.veta}
      </span>
      <Button variant="secondary" size="sm" onClick={prirad} data-rz="priradit-miestnosti">
        <Icon name="plus" size={16} />
        {pas.tlacidlo}
        <span className="sr-only"> – {pas.nazovPristupny}</span>
      </Button>
    </div>
  )
}
