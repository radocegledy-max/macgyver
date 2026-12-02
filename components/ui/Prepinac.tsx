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
 * Prepínač zapnuté / vypnuté v štýle Apple Switch (iOS / macOS – Jozef pravidlo B):
 * `button role="switch"` s `aria-checked`, názov z viditeľného textu (`aria-labelledby`). Zelená zapnutá dráha
 * (`#34C759` svetlý / `#30D158` tmavý), jemná sivá vypnutá dráha bez tmavého obrysu a biely plávajúci kruh;
 * cieľ dotyku 44 × 44 px (na macOS myši sa dráha opticky zhustí na 38 × 22 px).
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
      className={cx('grid size-11 shrink-0 place-items-center rounded-xl disabled:cursor-default disabled:opacity-55', className)}
    >
      <span
        aria-hidden="true"
        data-ui="switch-track"
        data-on={zapnuty ? 'true' : undefined}
        className={cx(
          'relative h-[26px] w-[44px] rounded-full transition-colors duration-150',
          zapnuty ? 'bg-[#34C759] dark:bg-[#30D158]' : 'bg-ramik dark:bg-card-3',
        )}
      >
        <span
          data-ui="switch-thumb"
          className={cx(
            'absolute left-[2px] top-[2px] size-[22px] rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.22)] transition-transform duration-150',
            zapnuty && 'translate-x-[18px]',
          )}
        />
      </span>
    </button>
  )
}
