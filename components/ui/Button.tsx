import Link from 'next/link'
import type { ButtonHTMLAttributes, ComponentProps, Ref } from 'react'
import { cx } from './cx'

/**
 * Tlačidlá z Main.dc.html. Vzhľad = `variant` (farba, váha písma) × `size` (výška, rádius, odsadenie).
 * Kombinácie použité v dizajne:
 *
 * | variant + size        | kde (Main)                                                        |
 * |-----------------------|-------------------------------------------------------------------|
 * | primary + md          | Prijať, Spustiť (530, 765, 776, 795)                              |
 * | primary + sm          | Doplniť cenu (1773)                                               |
 * | primary + lg          | + Nový rozpočet v Prehľade zákaziek (265)                         |
 * | primary + xl          | Vytvoriť AI plán, Založiť rozpočet – cez celú šírku (311, 353)    |
 * | secondary + md        | Zamietnuť (531, 777)                                              |
 * | plain + md            | Zamietnuť na sivom podklade návrhu (796)                          |
 * | link + tight          | Ukázať riadok, Prijať všetky (786, 797)                           |
 * | ghost + icon          | Zavrieť panel, ⋯ detail položky (516, 755) – vždy s `aria-label`  |
 * | raised + …            | biela karta s tieňom (Rozcestník Esc, Hľadať v lište)             |
 *
 * Neaktívne: `disabled` → `opacity-50`, kurzor bez ruky (Main:530). Focus = globálny 3 px obrys.
 * `className` iba dopĺňa (okraj, `w-full`, `shrink-0`, `ml-auto`); jednorazové tvary z dizajnu,
 * ktoré do tabuľky nepatria, píš priamo triedami z Main.dc.html.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'raised' | 'link' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl' | 'tight' | 'icon'

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-ink font-semibold text-bg',
  secondary: 'bg-card-2 font-semibold',
  plain: 'bg-card font-semibold',
  raised: 'bg-card font-medium elev-card',
  link: 'font-semibold text-(--g-ink)',
  ghost: 'text-ink-2 hover:bg-card-2',
}

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-11 gap-2 rounded-xl px-3.5 text-[13px]',
  md: 'h-11 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-11 gap-2 rounded-2xl px-5 text-sm',
  xl: 'h-12 w-full gap-2 rounded-2xl px-5 text-sm',
  tight: 'h-11 gap-1.5 rounded-xl px-2 text-sm',
  icon: 'size-11 rounded-xl',
}

export function buttonClass({
  variant = 'primary',
  size = 'md',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string | undefined } = {}): string {
  return cx(
    'inline-flex items-center justify-center disabled:cursor-default disabled:opacity-50',
    SIZE[size],
    VARIANT[variant],
    className,
  )
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  ref?: Ref<HTMLButtonElement>
}

export function Button({ variant, size, className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...rest} />
}

export type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }

/** Odkaz (navigácia) vo vzhľade tlačidla – napr. „+ Nový rozpočet“ → /novy. */
export function ButtonLink({ variant, size, className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClass({ variant, size, className })} {...rest} />
}
