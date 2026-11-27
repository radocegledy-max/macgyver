'use client'

import { useMemo } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajPodlaPrepojenia } from '@/lib/konfigurator/dynamicky/akcie'
import { nazovVolbyKarty, pasPrepojenia } from '@/lib/konfigurator/dynamicky/pohlad'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator'
import { useDynamicky } from './KontextDynamicky'
import { selBloku } from './EditorKarty'

/** „A, B a C“. */
const zoznam = (casti: readonly string[]) => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/**
 * Pás návrhu z iného konfigurátora (docs/KONFIGURATOR-PODLAHA.md §5 `PasPrepojenia`, vzhľad `Odporucania` a pásu
 * zvyčajných počtov 04): „V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba
 * a Chodba (53,24 m²).“ a jedno vedľajšie tlačidlo („Laminát do tých istých miestností“) – `pridajPodlaPrepojenia` jadra
 * jednou zmenou, oznam „Laminát HOME Classic: Obývačka, Spálňa, Detská izba a Chodba“ s Vrátiť, otvorí sa blok pridanej
 * podlahy. Hovorí iba o miestnostiach, ktoré ešte podlahu nemajú; keď ju majú všetky (alebo iný konfigurátor nič
 * nenavrhuje), pás nie je. Iba pri úpravách.
 */
export function PasPrepojenia({ krok }: { krok: Krok }) {
  const { z, konfig, zmen, akcia, upravy, otvor, definicia } = useDynamicky()
  const pas = useMemo(() => (upravy ? pasPrepojenia(z, krok) : null), [upravy, z, krok])
  const vetaRef = useZvyraznenie<HTMLSpanElement>(`pp:${krok.id}`, pas?.veta ?? '')
  if (!pas) return null
  const pridaj = () => {
    const r = pridajPodlaPrepojenia(akcia, konfig, pas.dlazdica)
    if (r.pridane.length === 0) return
    const dl = najdiDlazdicu(definicia, pas.dlazdica)
    const mena = new Map(akcia.miestnosti.map((m) => [m.kod, m.nazov]))
    const oznam = r.pridane
      .map((p) => {
        const v = r.konfig.dlazdice[pas.dlazdica]?.vyskyty.find((x) => x.id === p.vyskyt)
        const nazov = dl && v ? nazovVolbyKarty(r.konfig, dl, v) : p.volba
        return `${nazov}: ${zoznam(p.kody.map((k) => mena.get(k) ?? k))}`
      })
      .join('; ')
    const posledny = r.pridane.at(-1)?.vyskyt ?? null
    flushSync(() => {
      if (zmen(r.konfig, { oznam, fokus: '[data-rz="nadpis-kroku"]' })) otvor(posledny)
    })
    // pás zmizol – focus na hlavičku otvoreného bloku (nestratí sa na body)
    if (posledny) document.querySelector<HTMLElement>(`${selBloku(posledny)} [data-rz="riadok-vyskytu"]`)?.focus({ preventScroll: true })
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="pas-prepojenia" data-dlazdica={pas.dlazdica}>
      <Icon name="prepoj" size={18} />
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1 num" data-rz="veta-prepojenia">
        {pas.veta}
      </span>
      <Button variant="secondary" size="sm" className="max-md:whitespace-normal max-md:text-left" onClick={pridaj} data-rz="pridat-prepojenie">
        <Icon name="plus" size={16} />
        {pas.tlacidlo}
      </Button>
    </div>
  )
}
