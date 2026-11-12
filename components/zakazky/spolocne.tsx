import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

/**
 * Spoločné prvky obrazoviek Prehľad zákaziek a verzií (nad rámec dizajnu) poskladané z prvkov dizajnu:
 * pole so štítkom (Sprievodca, Main:298–303), tichý riadok stavu (R42) a štítok (Výmery, Main:223).
 */

/** Box poľa ako v Sprievodcovi: `h-11 rounded-xl bg-card-2 px-3` (Main:300). */
export const BOX_POLA = 'mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3'

export function PoleFormulara({
  popis,
  jednotka,
  className,
  ...rest
}: Omit<ComponentProps<'input'>, 'className'> & { popis: ReactNode; jednotka?: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="block text-xs text-ink-2">{popis}</span>
      <span className={BOX_POLA}>
        <input autoComplete="off" {...rest} className="w-full min-w-0 bg-transparent text-sm" />
        {jednotka !== undefined && <span className="shrink-0 text-sm text-ink-2">{jednotka}</span>}
      </span>
    </label>
  )
}

export type Hlasenie = { druh: 'ok' | 'chyba' | 'pracuje'; text: string; akcia?: { text: string; onClick: () => void } }

const BOX = 'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm font-medium'
const AKCIA = 'ml-auto inline-flex min-h-11 items-center rounded-xl px-2 text-[13px] font-semibold underline underline-offset-2'

/** Tichý riadok `role="status"` (R42) v štýle StavUkladania: pracuje / hotovo tichým textom, chyba `error-soft`. */
export function RiadokStavu({ hlasenie, className }: { hlasenie: Hlasenie | null; className?: string }) {
  return (
    <div role="status" className={className}>
      {hlasenie &&
        (hlasenie.druh === 'chyba' ? (
          <p className={`${BOX} bg-error-soft text-error`}>
            <span className="min-w-0 flex-1">{hlasenie.text}</span>
            {hlasenie.akcia && (
              <button type="button" onClick={hlasenie.akcia.onClick} className={AKCIA}>
                {hlasenie.akcia.text}
              </button>
            )}
          </p>
        ) : hlasenie.akcia ? (
          <p className={`${BOX} bg-card-2 text-ink-2`}>
            <span className="min-w-0 flex-1">{hlasenie.text}</span>
            <button type="button" onClick={hlasenie.akcia.onClick} className={AKCIA}>
              {hlasenie.akcia.text}
            </button>
          </p>
        ) : (
          <p className="mt-2 px-1 text-[13px] text-ink-3">{hlasenie.text}</p>
        ))}
    </div>
  )
}

const TONY = {
  neutralny: 'bg-card-2 text-ink-2',
  skupina: 'bg-(--g-soft) text-(--g-ink)',
  profit: 'bg-profit-soft text-profit',
} as const

/** Štítok ako „zadaná / odvodená“ na Výmerách (Main:223); `skupina` = farby čipu výmery, `profit` = Hotové. */
export function Stitok({ children, ton = 'neutralny' }: { children: ReactNode; ton?: keyof typeof TONY }) {
  return <span className={cx('inline-flex h-6 shrink-0 items-center rounded-md px-1.5 text-xs font-medium', TONY[ton])}>{children}</span>
}
