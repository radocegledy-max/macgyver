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
 * Prepínač jednej z možností v tichom vzhľade Konceptu 3 (žiadne tiene):
 * - `raised`: sivá dráha `card-2`, aktívny segment = biela plocha s rámikom (Interné / Pre klienta, Dohodou / Dátumy);
 * - `solid`: biela dráha s rámikom, aktívny = čierny (Režim ceny v detaile riadku);
 * - `filter`: biela dráha s rámikom poľa, zalamuje sa, aktívny = čierny, voliteľný počet (filtre zoznamov). Počet je
 *   stlmený na 80 % (na bielej stále ≥ 4,5 : 1).
 */
export type SegmentedVariant = 'raised' | 'solid' | 'filter'

const DRAHA: Record<SegmentedVariant, string> = {
  raised: 'flex gap-1 rounded-xl bg-card-2 p-1',
  solid: 'flex flex-wrap gap-1 rounded-xl bg-card p-1 ramik',
  filter: 'flex flex-wrap gap-1 rounded-xl bg-card p-1 ramik-pola',
}

function segment(variant: SegmentedVariant, zapnuty: boolean): string {
  switch (variant) {
    case 'raised':
      return cx(
        'flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold transition-colors duration-150',
        zapnuty ? 'bg-card text-ink ramik' : 'text-ink-2 hover:text-ink',
      )
    case 'solid':
      return cx(
        'flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors duration-150',
        zapnuty ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2',
      )
    case 'filter':
      return cx('flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium transition-colors duration-150', zapnuty ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2')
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
