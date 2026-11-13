'use client'

import { useId, type ComponentProps, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { PoleDatumu } from '@/components/ui/PoleDatumu'

/**
 * Polia formulárov Cenníka – vzhľad polí Nastavení (`Pole` v components/nastavenia/spolocne.tsx: štítok `text-xs`,
 * box `h-11 rounded-xl bg-card-2`, jednotka vpravo, nápoveda pod poľom) doplnený o chybu pri poli: `aria-invalid`,
 * hláška `text-error` pod poľom a `aria-describedby` na ňu.
 */

const BOX =
  'mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus'
const BOX_CHYBA = 'ring-2 ring-error'
export const VYBER = 'mt-1 h-11 w-full min-w-0 rounded-xl bg-card-2 px-3 text-sm disabled:cursor-default disabled:opacity-60'
const STITOK = 'block text-xs text-ink-2'

function Popisy({ id, napoveda, chyba }: { id: string; napoveda?: ReactNode; chyba?: string | undefined }) {
  return (
    <>
      {chyba && (
        <p id={`${id}-ch`} className="mt-1 text-xs font-medium text-error">
          {chyba}
        </p>
      )}
      {napoveda && (
        <p id={`${id}-n`} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      )}
    </>
  )
}

const opisy = (id: string, napoveda: unknown, chyba: unknown) => [chyba ? `${id}-ch` : '', napoveda ? `${id}-n` : ''].filter(Boolean).join(' ') || undefined

export type PoleCennikaProps = Omit<ComponentProps<'input'>, 'className' | 'id'> & {
  popis: ReactNode
  jednotka?: ReactNode
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/** Textové / číselné pole so štítkom, jednotkou, nápovedou a chybou. */
export function PoleCennika({ popis, jednotka, napoveda, chyba, className, ...rest }: PoleCennikaProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className={STITOK}>
        {popis}
      </label>
      <span className={cx(BOX, chyba && BOX_CHYBA)}>
        <input
          id={id}
          autoComplete="off"
          aria-invalid={chyba ? true : undefined}
          aria-describedby={opisy(id, napoveda, chyba)}
          {...rest}
          className="w-full min-w-0 bg-transparent text-sm focus-visible:outline-none"
        />
        {jednotka !== undefined && <span className="shrink-0 text-sm text-ink-2">{jednotka}</span>}
      </span>
      <Popisy id={id} napoveda={napoveda} chyba={chyba} />
    </div>
  )
}

export type PoleDatumuCennikaProps = {
  popis: ReactNode
  /** `RRRR-MM-DD` alebo text, ktorý pole odovzdalo ako neplatný (overenie formulára ho odmietne) */
  value: string
  onChange: (hodnota: string) => void
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/**
 * Pole dátumu (D. M. RRRR s kalendárom – `PoleDatumu`) v boxe polí cenníka. Neplatný text ide do stavu formulára,
 * aby ho overenie (rovnaké ako na serveri) odmietlo – nikdy sa ticho nezmení na prázdne (= dnes).
 */
export function PoleDatumuCennika({ popis, value, onChange, napoveda, chyba, className }: PoleDatumuCennikaProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className={STITOK}>
        {popis}
      </label>
      <PoleDatumu
        id={id}
        value={value}
        onChange={onChange}
        onNeplatny={onChange}
        chyba={chyba}
        aria-describedby={napoveda ? `${id}-n` : undefined}
        className="mt-1 h-11 rounded-xl bg-card-2 pl-3"
        triedaChyby={BOX_CHYBA}
        triedaPola="text-sm"
      />
      {napoveda && (
        <p id={`${id}-n`} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      )}
    </div>
  )
}

export type VyberCennikaProps = Omit<ComponentProps<'select'>, 'className' | 'id'> & {
  popis: ReactNode
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/** Výber (select) v tom istom boxe ako pole. */
export function VyberCennika({ popis, napoveda, chyba, className, children, ...rest }: VyberCennikaProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className={STITOK}>
        {popis}
      </label>
      <select
        id={id}
        aria-invalid={chyba ? true : undefined}
        aria-describedby={opisy(id, napoveda, chyba)}
        {...rest}
        className={cx(VYBER, chyba && BOX_CHYBA)}
      >
        {children}
      </select>
      <Popisy id={id} napoveda={napoveda} chyba={chyba} />
    </div>
  )
}

export type TextCennikaProps = Omit<ComponentProps<'textarea'>, 'className' | 'id'> & {
  popis: ReactNode
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/** Viacriadkové pole (interná poznámka, materiál / popis) v štýle poznámky modulu. */
export function TextCennika({ popis, napoveda, chyba, className, ...rest }: TextCennikaProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className={STITOK}>
        {popis}
      </label>
      <textarea
        id={id}
        aria-invalid={chyba ? true : undefined}
        aria-describedby={opisy(id, napoveda, chyba)}
        rows={2}
        {...rest}
        className={cx('mt-1 block min-h-11 w-full resize-y rounded-xl bg-card-2 px-3 py-2.5 text-sm leading-5', chyba && BOX_CHYBA)}
      />
      <Popisy id={id} napoveda={napoveda} chyba={chyba} />
    </div>
  )
}

/** Nadpis bloku v paneli (ako nadpis karty Nastavení, o stupeň menší). */
export const NADPIS_BLOKU = 'font-display text-base font-bold tracking-tight'
