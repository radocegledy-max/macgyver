'use client'

import { useId } from 'react'
import { cx } from '@/components/ui/cx'
import { CIP, CIP_VOLNY } from '@/components/ui/Volba'
import { fcislo, parseNum } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavVykonNaM3 } from '@/lib/konfigurator/dynamicky/akcie'
import { vykonKroku } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { useDynamicky } from './KontextDynamicky'
import { PoleCisla } from './PoleCisla'

/**
 * „Potrebný výkon na m³“ (kolo k25, R7 – docs/KOLO-K25.md): raz pre celý konfigurátor, pri kroku s vecou s pásmami
 * výkonu. Pole s hodnotou z definície (predvolená, nie predoznačená voľba) a čipy návrhov „novostavba 25 · zateplený 35
 * · nezateplený 45“ – klik vloží číslo, jeden krok Vrátiť (oznam). Typ pridaných radiátorov sa nemení samo – veta pri
 * radiátore ponúkne „Zmeniť na …“.
 */
export function PoleVykonu({ krok }: { krok: Krok }) {
  const { z, konfig, zmen, upravy } = useDynamicky()
  const id = useId()
  const v = vykonKroku(z, krok)
  if (!v) return null
  const w = (x: string) => fcislo(x, 0, 3)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-card bg-card px-[18px] py-3.5 ramik" data-rz="vykon-na-m3">
      <div>
        <h3 id={id} className="text-[15px] font-extrabold">
          Potrebný výkon na m³
        </h3>
        <p className="text-[13px] text-ink-2">Platí pre celý konfigurátor. Radiátor sa navrhne podľa objemu miestnosti × W na m³.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PoleCisla
          hodnota={w(v.hodnota)}
          onPotvrd={(t) => {
            const c = parseNum(t)
            if (c !== null && d(c).gt(0) && vRozsahu(c, 'mnozstvo')) zmen(nastavVykonNaM3(konfig, c))
          }}
          jednotka="W/m³"
          nazov="Potrebný výkon na m³ vo W"
          sirka="w-[64px]"
          disabled={!upravy}
          upravene={v.upravene}
          rz="pole-vykonu"
        />
        {upravy &&
          v.navrhy.map((n) => (
            <button
              key={n.hodnota}
              type="button"
              onClick={() => zmen(nastavVykonNaM3(konfig, n.hodnota), { oznam: `Potrebný výkon: ${n.popis} ${w(n.hodnota)} W na m³` })}
              className={cx(CIP, CIP_VOLNY)}
              data-rz="navrh-vykonu"
            >
              {n.popis} {w(n.hodnota)}
            </button>
          ))}
      </div>
      <p className="text-[13px] text-ink-2 num" data-rz="vykon-predvolene">
        {v.upravene ? `Predvolené zo Správy je ${w(v.predvolene)} W na m³.` : 'Predvolené zo Správy.'}
      </p>
    </section>
  )
}
