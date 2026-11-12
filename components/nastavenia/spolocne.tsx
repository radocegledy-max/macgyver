import { useId, type ComponentProps, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

/**
 * Spoločné prvky obrazoviek správy (Nastavenia, Používatelia – R20) poskladané z prvkov dizajnu: karta
 * `rounded-3xl bg-card elev-card` (Main:220), nadpis karty ako „Poznámky“ (Main:582), pole so štítkom zo Sprievodcu
 * (Main:298–303), viacriadkové pole ako poznámka modulu (Main:585) a nápoveda `text-xs text-ink-2`.
 */

export const KARTA_SPRAVY = 'rounded-3xl bg-card p-5 elev-card md:p-6'
export const NADPIS_KARTY = 'font-display text-lg font-bold tracking-tight'
export const NADPIS_STRANKY = 'mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]'

/** Box poľa; focus sa kreslí okolo celého boxu (ako polia Môj účet), nie okolo vnútorného `input`. */
const BOX =
  'mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus'

/** Pole so štítkom, jednotkou vpravo a nápovedou (nápoveda je `aria-describedby`). */
export function Pole({
  popis,
  jednotka,
  napoveda,
  className,
  ...rest
}: Omit<ComponentProps<'input'>, 'className' | 'id'> & { popis: ReactNode; jednotka?: ReactNode; napoveda?: ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs text-ink-2">
        {popis}
      </label>
      <span className={BOX}>
        <input id={id} autoComplete="off" aria-describedby={napoveda ? `${id}-n` : undefined} {...rest} className="w-full min-w-0 bg-transparent text-sm focus-visible:outline-none" />
        {jednotka !== undefined && <span className="shrink-0 text-sm text-ink-2">{jednotka}</span>}
      </span>
      {napoveda && (
        <p id={`${id}-n`} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      )}
    </div>
  )
}

/** Viacriadkové pole (adresa) v štýle poznámky modulu. */
export function PoleTextu({
  popis,
  napoveda,
  className,
  ...rest
}: Omit<ComponentProps<'textarea'>, 'className' | 'id'> & { popis: ReactNode; napoveda?: ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs text-ink-2">
        {popis}
      </label>
      <textarea
        id={id}
        aria-describedby={napoveda ? `${id}-n` : undefined}
        {...rest}
        className="mt-1 block min-h-11 w-full resize-none rounded-xl bg-card-2 px-3 py-2.5 text-sm leading-5"
      />
      {napoveda && (
        <p id={`${id}-n`} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      )}
    </div>
  )
}

/** Riadok „popis – hodnota“ v stave AI (ako súčty v karte Zhrnutia, Main:729). */
export function RiadokUdaja({ popis, children, className }: { popis: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-2.5 last:border-b-0', className)}>
      <dt className="text-sm text-ink-2">{popis}</dt>
      <dd className="text-sm font-semibold">{children}</dd>
    </div>
  )
}

/** Tiché upozornenie `warn-soft` (R28, R42) – napr. chýbajúce údaje firmy, AI vypnutá. */
export function Upozornenie({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium text-warn-ink', className)}>{children}</div>
}
