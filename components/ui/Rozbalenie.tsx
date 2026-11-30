'use client'

import { useId, useState, type ReactNode } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type RozbalenieProps = {
  /** text tichého riadku (zároveň prístupný názov tlačidla), napr. „Vypnuté konfigurátory (2)“ */
  nazov: ReactNode
  /** tichý text vpravo od názvu (napr. „2 poznámky · dohodou“) – súčasť názvu tlačidla */
  popis?: ReactNode
  children: ReactNode
  /** riadené rozbalenie (spolu s `onPrepni`); bez neho si stav drží komponent */
  otvorene?: boolean
  onPrepni?: (otvorene: boolean) => void
  /** predvolený stav bez riadenia */
  predvolene?: boolean
  /** triedy obalu */
  className?: string
  /** triedy tlačidla navyše (napr. `text-base text-ink` pre riadok konfigurátora) */
  triedaTlacidla?: string
  /** triedy obsahu (odsadenie) */
  triedaObsahu?: string
  rz?: string
}

/**
 * Tichý zbalený riadok (Vzhľad B: „Viac výmer a úpravy“, „Texty ponuky“, vypnuté konfigurátory): tlačidlo 14 px / 700
 * so šípkou a `aria-expanded`, pod ním obsah. Obsah je v DOM aj zbalený (`hidden`), aby `aria-controls` vždy
 * ukazovalo na existujúci prvok. Rozbalenie bez animácie (Koncept 3 §2 – povolené do 200 ms, tu netreba).
 *
 * ```tsx
 * <Rozbalenie nazov="Vypnuté konfigurátory (2)">…</Rozbalenie>
 * <Rozbalenie nazov="Texty ponuky – úvod, poznámky, termíny a platby" otvorene={o} onPrepni={setO}>…</Rozbalenie>
 * ```
 */
export function Rozbalenie({ nazov, popis, children, otvorene, onPrepni, predvolene = false, className, triedaTlacidla, triedaObsahu, rz }: RozbalenieProps) {
  const id = useId()
  const [vlastne, setVlastne] = useState(predvolene)
  const otvorena = otvorene ?? vlastne
  const prepni = () => {
    const nove = !otvorena
    if (otvorene === undefined) setVlastne(nove)
    onPrepni?.(nove)
  }
  return (
    <div data-rz={rz} data-otvorene={otvorena || undefined} className={className}>
      <button
        type="button"
        aria-expanded={otvorena}
        aria-controls={`${id}-obsah`}
        onClick={prepni}
        className={cx(
          'flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left font-bold transition-colors duration-150 hover:bg-card-2',
          triedaTlacidla ?? 'text-[14px] text-ink-2 hover:text-ink',
        )}
      >
        <Icon name="chevron" size={16} strokeWidth={2.2} className={cx('shrink-0 transition-transform duration-200', otvorena ? '-rotate-90' : 'rotate-90')} />
        <span className="min-w-0 flex-1">
          {nazov}
          {popis && <span className="block text-sm font-medium text-ink-2 sm:ml-2 sm:inline">{popis}</span>}
        </span>
      </button>
      <div id={`${id}-obsah`} hidden={!otvorena} className={triedaObsahu}>
        {otvorena && children}
      </div>
    </div>
  )
}
