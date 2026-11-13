import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { Pole as PoleUi, TextovePole } from '@/components/ui/Pole'

/**
 * Spoločné prvky obrazoviek Firma a ponuka, AI a Používatelia v pokojnom vzhľade Konceptu 3: nadpis časti, pole
 * a viacriadkové pole (components/ui), riadok „popis – hodnota“ a tiché upozornenie.
 */

/** Časť stránky bez karty – medzera nad časťou (Koncept 3: dlhé stránky delia nadpisy častí, nie karty). */
export const KARTA_SPRAVY = 'mt-10 first:mt-0'
/** Nadpis časti (18 px / 700). */
export const NADPIS_KARTY = 'text-lg font-bold leading-7 text-ink'
/** Nadpis obrazovky (30 px / 700) – ako `HlavickaObrazovky`. */
export const NADPIS_STRANKY = 'mt-2 text-[30px] font-bold leading-[1.2] tracking-[-0.01em]'

/** Pole so štítkom, jednotkou vpravo a nápovedou. */
export function Pole(props: Omit<ComponentProps<'input'>, 'className' | 'id'> & { popis: ReactNode; jednotka?: ReactNode; napoveda?: ReactNode; className?: string }) {
  return <PoleUi {...props} />
}

/** Viacriadkové pole (adresa). */
export function PoleTextu({ rows = 3, ...props }: Omit<ComponentProps<'textarea'>, 'className' | 'id'> & { popis: ReactNode; napoveda?: ReactNode; className?: string }) {
  return <TextovePole rows={rows} {...props} />
}

/** Riadok „popis – hodnota“ (stav AI, súhrny) s linkou pod sebou. */
export function RiadokUdaja({ popis, children, className }: { popis: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-3 last:border-b-0', className)}>
      <dt className="text-sm text-ink-2">{popis}</dt>
      <dd className="text-[15px] font-semibold text-ink">{children}</dd>
    </div>
  )
}

/** Tiché upozornenie (chýbajúce údaje firmy, AI vypnutá) – plocha upozornenia, tmavý text. */
export function Upozornenie({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink', className)}>{children}</div>
}
