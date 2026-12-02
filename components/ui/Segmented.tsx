import type { ReactNode } from 'react'
import { cx } from './cx'

export type SegmentedOption<V extends string> = {
  value: V
  label: ReactNode
  /** Počet vpravo od textu (filter: „Všetky 18“). */
  count?: ReactNode
  disabled?: boolean
}

/**
 * Prepínač jednej z možností vo vzhľade Vzhľadu B (žiadne tiene):
 * - `raised`: tichá dráha `card-2` (v tmavom režime `card-3`), aktívny segment = biela plocha s rámikom (Spôsob založenia, Druh výmery, Režim
 *   ceny v detaile riadku, Termín Dohodou / Dátumy, Druh ceny, Obdobie spotreby AI) – každý prepínač dvoch či troch
 *   možností; plný akcent má iba hlavné tlačidlo;
 * - `filter`: biela dráha s rámikom poľa, zalamuje sa, aktívny = akcentová plocha, voliteľný počet (filtre zoznamov).
 */
export type SegmentedVariant = 'raised' | 'filter'

const DRAHA: Record<SegmentedVariant, string> = {
  // jedna jemná sivá dráha (Jozef Apple HIG): priehľadné nevybrané dieliky, vybraný ako čistá biela karta
  raised: 'flex gap-1 rounded-xl bg-card-2 p-1 dark:bg-card-3',
  filter: 'flex flex-wrap gap-1 rounded-xl bg-card-2 p-1 dark:bg-card-3',
}

function segment(variant: SegmentedVariant, zapnuty: boolean): string {
  switch (variant) {
    case 'raised':
      return cx(
        'flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-[14px] font-bold transition-[background-color,color,box-shadow] duration-150',
        zapnuty ? 'bg-card text-ink ramik' : 'text-ink-2 hover:text-ink',
      )
    case 'filter':
      return cx(
        'flex min-h-11 items-center whitespace-nowrap rounded-lg px-3.5 text-[13px] font-bold transition-[background-color,color,box-shadow] duration-150',
        zapnuty ? 'bg-card text-ink ramik' : 'text-ink-2 hover:text-ink',
      )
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
 * Prepínač jednej z možností (Apple HIG Segmented Control): `role="group"` a tlačidlá s `aria-pressed`
 * (každé je samostatná zastávka klávesu Tab).
 */
export function Segmented<V extends string>({ label, value, onChange, options, variant = 'raised', className }: SegmentedProps<V>) {
  return (
    <div role="group" aria-label={label} data-ui="seg" className={cx(DRAHA[variant], className)}>
      {options.map((o) => {
        const zapnuty = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            data-ui="seg-btn"
            aria-pressed={zapnuty}
            disabled={o.disabled}
            onClick={() => {
              if (!zapnuty) onChange(o.value)
            }}
            className={segment(variant, zapnuty)}
          >
            {o.label}
            {o.count !== undefined && <span className="ml-1.5 text-xs font-extrabold text-ink-2 num">{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
