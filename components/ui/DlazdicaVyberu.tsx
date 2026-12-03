import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type DlazdicaVyberuProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-pressed'> & {
  /** názov (14 px / 700, zarovnaný na stred) */
  nazov: ReactNode
  /** ilustrácia 72 × 72 px (adresa obrázka z `public/assets/ikony`); dekorácia – `alt=""` */
  obrazok?: string
  /** tichý riadok pod názvom, napr. „5 položiek“ */
  popis?: ReactNode
  /** vybraná: rámik 2 px akcentom, plocha `vybrany`, zaškrtnutie vpravo hore; `aria-pressed` */
  vybrana: boolean
  ref?: Ref<HTMLButtonElement>
}

/**
 * Dlaždica výberu (krok 1 Konfigurátory, Vzhľad B §4.2): tlačidlo s `aria-pressed`, ilustrácia 72 px, názov a voliteľný
 * tichý popis („5 položiek“). Nevybraná = biely box s rámikom 1 px a prázdnym zaškrtnutím vpravo hore, vybraná = rámik
 * 2 px akcentom, plocha `vybrany` (#F5F5FF) a plné zaškrtnutie s fajkou (rámik je `inset` – výber neposunie
 * rozloženie). Mriežka dlaždíc: `grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3`.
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
        'relative flex flex-col items-center gap-2 rounded-card px-3 pb-3.5 pt-4 text-center text-[14px] font-bold leading-[1.3] text-ink transition-[background-color,box-shadow] duration-150 disabled:cursor-default disabled:opacity-50',
        vybrana ? 'bg-vybrany ramik-vybrany' : 'bg-card ramik hover:shadow-[inset_0_0_0_1px_var(--color-ramik-2)]',
        className,
      )}
      {...rest}
    >
      {obrazok && (
        <span
          aria-hidden="true"
          className={cx(
            'grid size-[78px] place-items-center rounded-[14px] border p-1.5 transition-colors duration-150 sm:size-[84px]',
            vybrana ? 'border-accent/20 bg-card' : 'border-line/70 bg-card-2/85',
          )}
        >
          {/* ilustrácia z public/assets (nie next/image – malé statické WebP) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={obrazok} alt="" width={72} height={72} loading="lazy" decoding="async" className="size-[66px] object-contain sm:size-[72px]" />
        </span>
      )}
      <span>{nazov}</span>
      {popis && <span className="-mt-1 text-[13px] font-medium text-ink-2">{popis}</span>}
      <span
        aria-hidden="true"
        className={cx(
          'absolute right-2.5 top-2.5 grid size-[22px] place-items-center rounded-[7px] transition-colors duration-150',
          vybrana ? 'bg-accent text-na-akcente' : 'bg-card shadow-[inset_0_0_0_1.5px_var(--color-zaskrtnutie)]',
        )}
      >
        {vybrana && <Icon name="fajka" size={13} strokeWidth={3.2} />}
      </span>
    </button>
  )
}
