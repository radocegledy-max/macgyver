import Link from 'next/link'
import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type ZoznamRiadkovProps = HTMLAttributes<HTMLUListElement> & {
  /** prístupný názov zoznamu (napr. „Zákazky“) */
  'aria-label'?: string
}

/** Zoznam riadkov (predloha Zákaziek): `ul` s linkou pod posledným riadkom; riadky sú `RiadokZoznamu`. */
export function ZoznamRiadkov({ className, ...rest }: ZoznamRiadkovProps) {
  return <ul className={cx('border-b border-line', className)} {...rest} />
}

type Spolocne = {
  /** názov riadku (600) */
  nazov: ReactNode
  /** tichý riadok pod názvom (14 px, `ink-2`), napr. „2026-003 · Jana Nováková · rozpracovaná“ */
  popis?: ReactNode
  /** vpravo pred šípkou, napr. suma bez DPH (600, tabulárne číslice) */
  vpravo?: ReactNode
  /** akcie riadku vedľa (napr. `<PonukaAkcii …/>`) – súrodenec tlačidla, nie vnorené */
  akcie?: ReactNode
  /** atribúty `li` (napr. `data-zakazka`) */
  liProps?: HTMLAttributes<HTMLLIElement> & Record<`data-${string}`, string | undefined>
  /** `aria-current` hlavného činu (napr. otvorená zákazka) */
  aktualny?: boolean
  className?: string
}

export type RiadokZoznamuProps = Spolocne & ({ href: string; onClick?: never; disabled?: never } | { href?: never; onClick: () => void; disabled?: boolean })

const HLAVNY =
  'flex min-h-11 min-w-0 flex-1 items-center gap-4 px-1 py-[18px] text-left text-ink transition-colors duration-150 hover:bg-pas disabled:cursor-progress disabled:opacity-60'

/**
 * **Doterajší prvok – Vzhľad B má zoznamy ako `Tabulka` v boxe.** Ostáva pre obrazovky, ktoré ho ešte používajú.
 *
 * Riadok zoznamu (predloha `.zr` – Zákazky): celý riadok je jeden čin (odkaz `href` alebo tlačidlo `onClick`), vľavo
 * názov a pod ním tichý riadok, vpravo hodnota a šípka; linka nad riadkom. Akcie riadku (⋯) sú vedľa ako súrodenec.
 * Prístupný názov činu = viditeľný text riadku.
 *
 * ```tsx
 * <ZoznamRiadkov aria-label="Zákazky">
 *   <RiadokZoznamu nazov={z.nazov} popis="2026-003 · Jana Nováková · rozpracovaná" vpravo="1 160,83 €"
 *     onClick={() => otvor(z.id)} akcie={<PonukaAkcii nazov={`Ďalšie akcie – ${z.nazov}`} polozky={…} />} />
 * </ZoznamRiadkov>
 * ```
 */
export function RiadokZoznamu({ nazov, popis, vpravo, akcie, liProps, aktualny, className, ...cin }: RiadokZoznamuProps) {
  const obsah = (
    <>
      <span className="min-w-0 flex-[1_1_260px]">
        <span className="block font-bold wrap-break-word">{nazov}</span>
        {popis && <span className="block text-sm text-ink-2">{popis}</span>}
      </span>
      {vpravo !== undefined && <span className="shrink-0 font-bold num">{vpravo}</span>}
      <Icon name="chevron" size={20} strokeWidth={2} className="shrink-0 text-ink-2" />
    </>
  )
  return (
    <li {...liProps} className={cx('flex items-center gap-1 border-t border-line', className, liProps?.className)}>
      {cin.href !== undefined ? (
        <Link href={cin.href} aria-current={aktualny ? 'true' : undefined} className={HLAVNY}>
          {obsah}
        </Link>
      ) : (
        <button type="button" onClick={cin.onClick} disabled={cin.disabled} aria-current={aktualny ? 'true' : undefined} className={HLAVNY}>
          {obsah}
        </button>
      )}
      {akcie}
    </li>
  )
}
