'use client'

import { useId, useState, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'

export type RozbalenieProps = {
  /** text tlačidla („Viac filtrov“, „História cien“) */
  nazov: ReactNode
  /** tichý doplnok za názvom (počet: „3“, „1 zvolený“) */
  doplnok?: ReactNode
  /** otvorené pri prvom vykreslení */
  predvoleneOtvorene?: boolean
  /** riadené zvonka (napr. otvoriť po kliku na cenu v zozname) */
  otvorene?: boolean
  onZmena?: (otvorene: boolean) => void
  children: ReactNode
  className?: string
  /** triedy obsahu */
  triedaObsahu?: string
  rz?: string
}

/**
 * Tiché rozbalenie (vzor „disclosure“, Koncept 3 §1 – čo nie je k úlohe treba, je za jedným klikom): tiché tlačidlo
 * s názvom a šípkou (`aria-expanded`, `aria-controls`), pod ním obsah. Rozbalenie do 200 ms, pri obmedzenom pohybe
 * bez prechodu.
 */
export function Rozbalenie({ nazov, doplnok, predvoleneOtvorene = false, otvorene: zvonka, onZmena, children, className, triedaObsahu, rz }: RozbalenieProps) {
  const id = useId()
  const [vlastne, setVlastne] = useState(predvoleneOtvorene)
  const otvorene = zvonka ?? vlastne
  return (
    <div className={className} data-rz={rz}>
      <button
        type="button"
        aria-expanded={otvorene}
        aria-controls={`${id}-obsah`}
        onClick={() => {
          setVlastne(!otvorene)
          onZmena?.(!otvorene)
        }}
        className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[15px] font-semibold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
      >
        {nazov}
        {doplnok !== undefined && <span className="font-normal num">{doplnok}</span>}
        <Icon name="dole" size={18} className={cx('shrink-0 transition-transform duration-200 motion-reduce:transition-none', otvorene && 'rotate-180')} />
      </button>
      <div id={`${id}-obsah`} hidden={!otvorene} className={triedaObsahu}>
        {children}
      </div>
    </div>
  )
}
