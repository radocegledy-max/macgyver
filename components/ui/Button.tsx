import Link from 'next/link'
import type { ButtonHTMLAttributes, ComponentProps, Ref } from 'react'
import { cx } from './cx'

/**
 * Tlačidlá Vzhľadu B (§2 Tlačidlá, predloha `.ob`, hlavné v spodnej lište). Vzhľad = `variant` × `size`; písmo
 * 14 px / 700, polomer 10 px.
 *
 * | variant     | vzhľad                                                   | použitie                                       |
 * |-------------|----------------------------------------------------------|------------------------------------------------|
 * | `primary`   | plný akcent s bielym textom (tmavý režim: tmavý text)    | jediný hlavný čin obrazovky (Ďalej, Nová zákazka)|
 * | `secondary` | biele s rámikom #D5D8E6                                  | vedľajší čin (Pridať zostavu, Asistent, Zrušiť) |
 * | `quiet`     | iba text druhou farbou, pri prejdení tichá plocha        | tichý čin (Späť, Upraviť, + Vlastná položka)    |
 * | `link`      | text akcentom                                            | odkaz v texte alebo riadku („Iný spôsob…“)      |
 * | `pridat`    | čiarkovaný rámik #B9BED3, text akcentom 800              | „+ Pridať“ v riadku tabuľky                     |
 *
 * | size    | výška | kde                                                            |
 * |---------|-------|----------------------------------------------------------------|
 * | `md`    | 44 px | predvolené – tlačidlá v obsahu, riadkoch, dialógoch            |
 * | `lg`    | 48 px | hlavné tlačidlo spodnej lišty                                  |
 * | `sm`    | 44 px | ako `md`, menšie písmo (13 px) a odsadenie                     |
 * | `xl`    | 48 px | cez celú šírku (prihlásenie)                                   |
 * | `tight` | 44 px | textové tlačidlo bez odsadenia (Upraviť v riadku)              |
 * | `icon`  | 44 px | štvorcové tlačidlo s ikonou – vždy s `aria-label`              |
 *
 * Najviac jedno `primary` na obrazovke (§2). Neaktívne: `disabled` → polopriehľadné. Focus = globálny obrys 2 px
 * akcentom s odsadením 2 px. `className` iba dopĺňa (okraj, `w-full`, `ml-auto`).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'link' | 'pridat'
export type ButtonSize = 'lg' | 'md' | 'sm' | 'xl' | 'tight' | 'icon'

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent font-bold text-na-akcente hover:bg-accent-hover',
  secondary: 'bg-card font-bold text-ink ramik-pola hover:bg-card-2',
  quiet: 'font-bold text-ink-2 hover:bg-card-2 hover:text-ink',
  link: 'font-bold text-accent underline-offset-2 hover:underline',
  pridat: 'border border-dashed border-ramik-2 font-extrabold text-accent-ink hover:border-accent hover:bg-accent-soft',
}

const SIZE: Record<ButtonSize, string> = {
  lg: 'min-h-12 gap-2 rounded-xl px-5 text-[14px]',
  md: 'min-h-11 gap-2 rounded-xl px-4 text-[14px]',
  sm: 'min-h-11 gap-1.5 rounded-xl px-3 text-[13px]',
  xl: 'min-h-12 w-full gap-2 rounded-xl px-5 text-[14px]',
  tight: 'min-h-11 gap-1.5 rounded-xl px-2 text-[14px]',
  icon: 'size-11 shrink-0 rounded-xl',
}

export function buttonClass({
  variant = 'primary',
  size = 'md',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string | undefined } = {}): string {
  return cx(
    'ui-btn',
    `ui-btn-${size}`,
    'inline-flex items-center justify-center text-center leading-tight transition-colors duration-150 disabled:cursor-default disabled:opacity-50',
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

export function Button({ variant = 'primary', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...rest} />
}

export type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }

/** Odkaz (navigácia) vo vzhľade tlačidla – napr. „Ďalej“ v spodnej lište, „Otvoriť sprievodcu“. */
export function ButtonLink({ variant = 'primary', size = 'md', className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClass({ variant, size, className })} {...rest} />
}
