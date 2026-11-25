import type { Ref } from 'react'
import { cx } from './cx'

export type PrepinacProps = {
  /** zapnuté / vypnuté (`aria-checked`) */
  zapnuty: boolean
  onPrepni: (zapnuty: boolean) => void
  /** id prvku s viditeľným názvom (`aria-labelledby`) – napr. „Špárovanie“ v riadku súčasti */
  oznacenie?: string
  /** prístupný názov, keď viditeľný názov nie je (inak `oznacenie`) */
  nazov?: string
  /** id prvku s vysvetľujúcou vetou (`aria-describedby`) – napr. čo vypnutie znamená */
  popis?: string
  disabled?: boolean
  id?: string
  rz?: string
  className?: string
  ref?: Ref<HTMLButtonElement>
}

/**
 * Prepínač zapnuté / vypnuté (predloha dynamického konfigurátora `.prep`; docs/KONFIGURATOR-DYNAMICKY.md §6.6):
 * `button role="switch"` s `aria-checked`, názov z viditeľného textu (`aria-labelledby`). Dráha 34 × 20 px (vypnutá
 * `zaskrtnutie` – 3 : 1 voči ploche, zapnutá akcent), guľa 16 px; cieľ dotyku 44 × 44 px. Medzera aj Enter ho
 * prepnú (natívne tlačidlo). Pohyb gule a farba dráhy do 150 ms, pri obmedzenom pohybe bez prechodu.
 *
 * ```tsx
 * <Prepinac zapnuty={zap} onPrepni={(z) => …} oznacenie="sucast-spar-nazov" />
 * ```
 */
export function Prepinac({ zapnuty, onPrepni, oznacenie, nazov, popis, disabled, id, rz, className, ref }: PrepinacProps) {
  return (
    <button
      ref={ref}
      id={id}
      type="button"
      role="switch"
      aria-checked={zapnuty}
      aria-labelledby={oznacenie}
      aria-label={oznacenie ? undefined : nazov}
      aria-describedby={popis}
      disabled={disabled}
      data-rz={rz}
      onClick={() => onPrepni(!zapnuty)}
      className={cx('grid size-11 shrink-0 place-items-center rounded-xl disabled:cursor-default disabled:opacity-60', className)}
    >
      <span aria-hidden="true" className={cx('relative h-5 w-[34px] rounded-full transition-colors duration-150', zapnuty ? 'bg-accent' : 'bg-zaskrtnutie')}>
        <span className={cx('absolute left-0.5 top-0.5 size-4 rounded-full bg-card transition-transform dark:bg-ink duration-150', zapnuty && 'translate-x-[14px]')} />
      </span>
    </button>
  )
}
