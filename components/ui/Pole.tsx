import { useId, type ComponentProps, type ReactNode, type Ref } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

/**
 * Polia formulárov Konceptu 3 (predloha `.fld` a `.inp`): štítok 14 px / 600 nad poľom (`label for` – prístupný názov
 * je iba štítok, nápoveda a chyba sú popis cez `aria-describedby`), box 48 px, polomer 12 px,
 * biela plocha s rámikom #D9DCE3; chyba = rámik 2 px chybovou farbou a hláška pod poľom (`aria-invalid`,
 * `aria-describedby`). Nápoveda pod poľom je tichý text 14 px.
 *
 * ```tsx
 * <Pole popis="Názov zákazky" value={n} onChange={…} data-autofocus />
 * <Pole popis="Plocha stien" jednotka="m²" inputMode="decimal" … />
 * <VyberPola popis="Stav" value={s} onChange={…}><option …/></VyberPola>
 * <TextovePole popis="Poznámka" rows={3} … />
 * ```
 *
 * Box samostatne (pole bez štítku, napr. hľadanie): `TRIEDA_POLA` na `<input>` alebo `<select>`.
 */
export const TRIEDA_POLA =
  'min-h-12 w-full min-w-0 rounded-xl bg-card px-3.5 text-base text-ink ramik-pola transition-shadow duration-150 disabled:opacity-50 aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--color-error)]'

/** Štítok poľa (14 px / 600) – aj pre vlastné polia mimo `Pole`. */
export const TRIEDA_STITKU = 'text-sm font-semibold text-ink'

type SpolocnePolia = {
  /** viditeľný štítok nad poľom */
  popis: ReactNode
  /** tichá nápoveda pod poľom */
  napoveda?: ReactNode
  /** hláška chyby pod poľom (pole dostane `aria-invalid`) */
  chyba?: ReactNode
  /** triedy obalu (`label`), napr. `md:col-span-2` */
  className?: string
}

function Pomocne({ id, napoveda, chyba }: { id: string; napoveda?: ReactNode; chyba?: ReactNode }) {
  return (
    <>
      {napoveda && !chyba && (
        <span id={`${id}-napoveda`} className="text-sm font-normal text-ink-2">
          {napoveda}
        </span>
      )}
      {chyba && (
        <span id={`${id}-chyba`} className="text-sm font-medium text-error">
          {chyba}
        </span>
      )}
    </>
  )
}

function popisPola(id: string, napoveda: ReactNode, chyba: ReactNode, zvonka?: string): string | undefined {
  return [chyba ? `${id}-chyba` : napoveda ? `${id}-napoveda` : null, zvonka].filter(Boolean).join(' ') || undefined
}

export type PoleProps = Omit<ComponentProps<'input'>, 'className'> &
  SpolocnePolia & {
    /** jednotka vpravo v poli („m²“, „€“, „%“) */
    jednotka?: ReactNode
    ref?: Ref<HTMLInputElement>
  }

/** Textové pole so štítkom (aj číslo s jednotkou – vtedy `inputMode="decimal"`). */
export function Pole({ popis, napoveda, chyba, jednotka, className, id, ref, 'aria-describedby': zvonka, ...rest }: PoleProps) {
  const vlastne = useId()
  const idPola = id ?? vlastne
  return (
    <span className={cx('flex flex-col gap-1.5', TRIEDA_STITKU, className)}>
      <label htmlFor={idPola}>{popis}</label>
      <span className="relative flex items-center">
        <input
          ref={ref}
          id={idPola}
          autoComplete="off"
          aria-invalid={chyba ? true : undefined}
          aria-describedby={popisPola(idPola, napoveda, chyba, zvonka)}
          {...rest}
          className={cx(TRIEDA_POLA, 'font-normal read-only:bg-card-2', jednotka !== undefined && 'pr-12')}
        />
        {jednotka !== undefined && <span className="pointer-events-none absolute right-3.5 text-base font-normal text-ink-2">{jednotka}</span>}
      </span>
      <Pomocne id={idPola} napoveda={napoveda} chyba={chyba} />
    </span>
  )
}

export type VyberPolaProps = Omit<ComponentProps<'select'>, 'className'> & SpolocnePolia & { ref?: Ref<HTMLSelectElement> }

/** Výber (natívny `select`) so štítkom, vo vzhľade poľa so zobáčikom vpravo. */
export function VyberPola({ popis, napoveda, chyba, className, id, ref, children, 'aria-describedby': zvonka, ...rest }: VyberPolaProps) {
  const vlastne = useId()
  const idPola = id ?? vlastne
  return (
    <span className={cx('flex flex-col gap-1.5', TRIEDA_STITKU, className)}>
      <label htmlFor={idPola}>{popis}</label>
      <span className="relative flex items-center">
        <select
          ref={ref}
          id={idPola}
          aria-invalid={chyba ? true : undefined}
          aria-describedby={popisPola(idPola, napoveda, chyba, zvonka)}
          {...rest}
          className={cx(TRIEDA_POLA, 'appearance-none pr-10 font-normal')}
        >
          {children}
        </select>
        <Icon name="dole" className="pointer-events-none absolute right-3.5 text-ink-2" />
      </span>
      <Pomocne id={idPola} napoveda={napoveda} chyba={chyba} />
    </span>
  )
}

export type TextovePoleProps = Omit<ComponentProps<'textarea'>, 'className'> & SpolocnePolia & { ref?: Ref<HTMLTextAreaElement> }

/** Viacriadkové pole so štítkom (poznámka, texty ponuky). */
export function TextovePole({ popis, napoveda, chyba, className, id, ref, 'aria-describedby': zvonka, rows = 3, ...rest }: TextovePoleProps) {
  const vlastne = useId()
  const idPola = id ?? vlastne
  return (
    <span className={cx('flex flex-col gap-1.5', TRIEDA_STITKU, className)}>
      <label htmlFor={idPola}>{popis}</label>
      <textarea
        ref={ref}
        id={idPola}
        rows={rows}
        aria-invalid={chyba ? true : undefined}
        aria-describedby={popisPola(idPola, napoveda, chyba, zvonka)}
        {...rest}
        className={cx(TRIEDA_POLA, 'py-3 font-normal leading-6 read-only:bg-card-2')}
      />
      <Pomocne id={idPola} napoveda={napoveda} chyba={chyba} />
    </span>
  )
}
