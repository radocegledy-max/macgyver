'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { zapniDlazdicu } from '@/lib/konfigurator/dynamicky/akcie'
import { krokDlazdice, odporucaniaKroku } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/**
 * Odporúčania kroku (predloha `.odp`): „K búraniu sa hodí kontajner na odpad · **230,40 €**“ – odhad ceny z enginu
 * (`odhadVolieb`) – a vedľajšie „Pridať“ (zapne dlaždicu, aj v inom kroku; oznam s Vrátiť). Iba pri úpravách.
 */
export function Odporucania({ krok }: { krok: Krok }) {
  const { z, konfig, zmen, akcia, definicia, upravy } = useDynamicky()
  const odporucania = useMemo(() => (upravy ? odporucaniaKroku(z, krok) : []), [z, krok, upravy])
  if (odporucania.length === 0) return null
  return (
    <div className="flex flex-col gap-2" data-rz="odporucania">
      {odporucania.map((o) => {
        const ciel = definicia.kroky.find((k) => k.id === krokDlazdice(definicia, konfig, o.dlazdica))
        const nazov = ciel?.dlazdice.find((d) => d.id === o.dlazdica)?.nazov ?? o.dlazdica
        return (
          <div key={o.dlazdica} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="odporucanie" data-dlazdica={o.dlazdica}>
            <Icon name="ziarovka" size={18} />
            <span className="min-w-0 flex-1 basis-56">
              {o.text} · <b className="font-extrabold num">{o.odhad}</b>
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                zmen(zapniDlazdicu(akcia, konfig, o.dlazdica).konfig, {
                  oznam: `Pridané: ${nazov}${ciel && ciel.id !== krok.id ? ` (krok ${ciel.nazov})` : ''}`,
                  fokus: `[data-rz="odporucanie"][data-dlazdica="${CSS.escape(o.dlazdica)}"] button`,
                })
              }
              data-rz="pridat-odporucanie"
            >
              <Icon name="plus" size={16} />
              Pridať<span className="sr-only">: {nazov}</span>
            </Button>
          </div>
        )
      })}
    </div>
  )
}
