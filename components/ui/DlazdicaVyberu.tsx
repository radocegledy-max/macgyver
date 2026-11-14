import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type DlazdicaVyberuProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-pressed'> & {
  /** názov (14 px / 600, zarovnaný na stred) */
  nazov: ReactNode
  /** ilustrácia 72 × 72 px (adresa obrázka z `public/assets/ikony`); dekorácia – `alt=""` */
  obrazok?: string
  /** tichý riadok pod názvom, napr. „5 položiek“ */
  popis?: ReactNode
  /** vybraná: modrý rámik 2 px, plocha `accent-soft`, fajka vpravo hore; `aria-pressed` */
  vybrana: boolean
  ref?: Ref<HTMLButtonElement>
}

/**
 * Dlaždica výberu (krok 1 Konfigurátory, predloha `.tile` a `.ck`): tlačidlo s `aria-pressed`, ilustrácia 72 px,
 * názov a voliteľný tichý popis. Nevybraná = biela s rámikom 1 px, vybraná = rámik 2 px akcentom, plocha
 * `accent-soft` a fajka v kruhu vpravo hore (rámik je `inset` – výber neposunie rozloženie). Mriežka dlaždíc:
 * `grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3`.
 *
 * ```tsx
 * <DlazdicaVyberu nazov="Podlaha" obrazok={ikona} popis="5 položiek" vybrana={on} onClick={prepni} />
 * ```
 */
export function DlazdicaVyberu({ nazov, obrazok, popis, vybrana, className, type = 'button', ref, ...rest }: DlazdicaVyberuProps) {
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={vybrana}
      className={cx(
        'relative flex flex-col items-center gap-2 rounded-card px-2.5 pb-3 pt-3.5 text-center text-sm font-semibold leading-[1.3] text-ink transition-[background-color,box-shadow] duration-150 disabled:cursor-default disabled:opacity-50',
        vybrana ? 'bg-accent-soft ramik-vybrany' : 'bg-card ramik hover:bg-pas',
        className,
      )}
      {...rest}
    >
      {obrazok && (
        // ilustrácia z public/assets (nie next/image – malé statické WebP)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={obrazok} alt="" width={72} height={72} loading="lazy" decoding="async" className="size-[72px] object-contain" />
      )}
      <span>{nazov}</span>
      {popis && <span className="-mt-1 text-[13px] font-medium text-ink-2">{popis}</span>}
      <span
        aria-hidden="true"
        className={cx(
          'absolute right-2 top-2 grid size-[22px] place-items-center rounded-full bg-accent text-bg transition-opacity duration-150',
          vybrana ? 'opacity-100' : 'opacity-0',
        )}
      >
        <Icon name="fajka" size={13} />
      </span>
    </button>
  )
}
