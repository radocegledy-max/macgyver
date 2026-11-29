'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { doplnKusyPodlaNavrhu, priradMiestnostiVyskytom } from '@/lib/konfigurator/dynamicky/akcie'
import { pasBezKusov, pasBezMiestnosti, vyskytyBezMiestnosti } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

const PAS = 'flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink'

/**
 * Pás prác na kusy s 0 ks (kolo k20, fáza C – hneď pod pásom bez miestností, ten istý vzhľad): skript alebo štart
 * v zákazke bez miestností dal prácam s návrhom („podľa okien“, „podľa miestností“) 0 ks a pridanie miestností počet
 * nezmení – „Parapety, Špalety a parapety okien a Interiérové dvere majú 0 ks.“ a „Doplniť podľa návrhu“: jedna zmena
 * nastaví každej počet jej návrhu (oznam s Vrátiť). Nič sa nedopĺňa samo. Iba pri úpravách.
 */
export function PasBezKusov() {
  const { z, konfig, zmen, upravy } = useDynamicky()
  const pas = useMemo(() => (upravy ? pasBezKusov(z) : null), [upravy, z])
  const vetaRef = useZvyraznenie<HTMLSpanElement>('pas-bez-kusov', pas?.veta ?? '')
  if (!pas) return null
  const dopln = () => {
    if (!zmen(doplnKusyPodlaNavrhu(konfig, pas.ciele), { oznam: pas.oznam, fokus: '[data-rz="doplnit-kusy"]' })) return
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true }))
  }
  return (
    <div className={PAS} data-rz="pas-bez-kusov">
      <Icon name="okno" size={18} />
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1" data-rz="veta-bez-kusov">
        {pas.veta}
      </span>
      <Button variant="secondary" size="sm" onClick={dopln} data-rz="doplnit-kusy">
        <Icon name="plus" size={16} />
        {pas.tlacidlo}
        <span className="sr-only"> – {pas.nazovPristupny}</span>
      </Button>
    </div>
  )
}

/**
 * Pás výskytov bez miestností (kolo k20 A3, vzhľad `PasNovejMiestnosti`): práce, ktoré skript alebo štart pridal
 * v zákazke bez miestností a pridanie miestností ich nedoplnilo – „Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4
 * nemajú miestnosti.“ a vedľajšie „Priradiť miestnosti“: jedna zmena priradí každej predvolené miestnosti jej dlaždice
 * (oznam s Vrátiť). Iba pri úpravách.
 *
 * Do pásu patria iba výskyty, ktoré boli bez miestností pri otvorení konfigurátora alebo pri poslednom pridaní či
 * odobratí miestnosti zákazky. Keď rozpočtár sám odoberie výskytu všetky miestnosti (napr. „Všetky“), pás sa pod rukou
 * neukáže – obsah pod ním by poskočil.
 */
export function PasBezMiestnosti() {
  const { z, konfig, zmen, upravy, definicia } = useDynamicky()
  const kody = z.miestnosti.map((m) => m.kod).join(' ')
  const [zaklad, setZaklad] = useState(() => ({ kody, vyskyty: idVyskytov(z) }))
  if (zaklad.kody !== kody) setZaklad({ kody, vyskyty: idVyskytov(z) })
  const pas = useMemo(() => (upravy ? pasBezMiestnosti(z, zaklad.vyskyty) : null), [upravy, z, zaklad.vyskyty])
  const vetaRef = useZvyraznenie<HTMLSpanElement>('pas-bez-miestnosti', pas?.veta ?? '')
  if (!pas) return null
  const prirad = () => {
    if (!zmen(priradMiestnostiVyskytom(definicia, konfig, pas.ciele), { oznam: pas.oznam, fokus: '[data-rz="priradit-miestnosti"]' })) return
    // pás zmizol – focus na otázku kroku (nestratí sa na body)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true }))
  }
  return (
    <div className={PAS} data-rz="pas-bez-miestnosti">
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

/** Id výskytov, ktoré sú teraz bez miestností (`vyskytyBezMiestnosti`). */
function idVyskytov(z: Parameters<typeof vyskytyBezMiestnosti>[0]): ReadonlySet<string> {
  return new Set(vyskytyBezMiestnosti(z).map((c) => c.vyskyt))
}
