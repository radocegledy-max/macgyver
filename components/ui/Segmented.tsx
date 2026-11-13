import type { ReactNode } from 'react'
import { cx } from './cx'

export type SegmentedOption<V extends string> = {
  value: V
  label: ReactNode
  /** Počet vpravo od textu (filtre rozcestníka: „Všetky 18“). */
  count?: ReactNode
  disabled?: boolean
}

/**
 * - `raised`: sivá dráha, aktívny segment = biela karta s tieňom – Interné / Pre klienta, Dohodou / Dátumy
 *   (Main:418, 591, trieda `seg` Main:1729);
 * - `solid`: biela dráha, aktívny = tmavý – Režim ceny v detaile riadku (Main:542, `mb` Main:1796);
 * - `filter`: biela dráha s tieňom, zalamuje sa, aktívny = tmavý, voliteľný počet – filtre zoznamov (stav zákaziek,
 *   dodávatelia; Main:140, `fCls` Main:1502). Počet je stlmený na 80 % (prototyp 75 % dával na bielej 4,27 : 1 – pod
 *   WCAG AA; 80 % dá 4,9 : 1); na sivej dráhe ostatných variantov sa nestlmuje.
 */
export type SegmentedVariant = 'raised' | 'solid' | 'filter'

const DRAHA: Record<SegmentedVariant, string> = {
  raised: 'flex gap-1 rounded-2xl bg-card-2 p-1',
  solid: 'flex flex-wrap gap-1 rounded-2xl bg-card p-1',
  filter: 'flex flex-wrap gap-1 rounded-2xl bg-card p-1 elev-card',
}

function segment(variant: SegmentedVariant, zapnuty: boolean): string {
  switch (variant) {
    case 'raised':
      return cx(
        'flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold',
        zapnuty ? 'bg-card text-ink elev-card' : 'text-ink-2',
      )
    case 'solid':
      return cx(
        'flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-[13px] font-semibold',
        zapnuty ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2',
      )
    case 'filter':
      return cx('flex h-11 items-center rounded-xl px-3.5 text-sm font-medium', zapnuty ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2')
  }
}

export type SegmentedProps<V extends string> = {
  /** Názov skupiny pre čítačky (`aria-label`): „Zobrazenie“, „Režim ceny“, „Filter konfigurátorov“ … */
  label: string
  value: V
  onChange: (value: V) => void
  options: readonly SegmentedOption<V>[]
  variant?: SegmentedVariant
  /** Doplnky dráhy, napr. `ml-auto` (Zobrazenie), `mt-3` (Termín). */
  className?: string
}

/**
 * Prepínač jednej z možností. Ako v dizajne: `role="group"` a tlačidlá s `aria-pressed`
 * (každé je samostatná zastávka klávesu Tab).
 */
export function Segmented<V extends string>({ label, value, onChange, options, variant = 'raised', className }: SegmentedProps<V>) {
  return (
    <div role="group" aria-label={label} className={cx(DRAHA[variant], className)}>
      {options.map((o) => {
        const zapnuty = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={zapnuty}
            disabled={o.disabled}
            onClick={() => {
              if (!zapnuty) onChange(o.value)
            }}
            className={segment(variant, zapnuty)}
          >
            {o.label}
            {o.count !== undefined && <span className={cx('ml-1.5 text-xs font-semibold num', variant === 'filter' && 'opacity-80')}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
