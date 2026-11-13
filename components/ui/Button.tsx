import Link from 'next/link'
import type { ButtonHTMLAttributes, ComponentProps, Ref } from 'react'
import { cx } from './cx'

/**
 * Tlačidlá Konceptu 3 (§2 Tlačidlá, predloha `.btn`, `.btn-p`, `.btn-s`, `.btn-q`). Vzhľad = `variant` × `size`.
 *
 * | variant     | vzhľad                                              | použitie                                         |
 * |-------------|-----------------------------------------------------|--------------------------------------------------|
 * | `primary`   | čierne s bielym textom (tmavý režim naopak)         | jediný hlavný čin obrazovky (Ďalej, Nová zákazka)|
 * | `secondary` | biele s rámikom #D9DCE3                             | vedľajší čin (Pridať, Odoslať klientovi, Zrušiť) |
 * | `quiet`     | iba text druhou farbou, pri prejdení tichá plocha   | tichý čin (Späť, Upraviť, Vrátiť zmenu, ikony)   |
 * | `link`      | text akcentom                                       | odkaz v texte alebo riadku („Iný spôsob…“)       |
 *
 * Staršie názvy z prototypu ostávajú ako aliasy, kým ich obrazovky nevymenia: `plain` a `raised` = `secondary`,
 * `ghost` = `quiet`.
 *
 * | size    | výška | kde                                                            |
 * |---------|-------|----------------------------------------------------------------|
 * | `lg`    | 48 px | predvolené – samostatné tlačidlá, spodná lišta, dialóg          |
 * | `md`    | 44 px | husté riadky (zoznam, karta položky, tabuľka)                   |
 * | `sm`    | 44 px | ako `md`, menšie písmo a odsadenie                              |
 * | `xl`    | 48 px | cez celú šírku                                                  |
 * | `tight` | 44 px | textové tlačidlo bez odsadenia (Upraviť v riadku)               |
 * | `icon`  | 44 px | štvorcové tlačidlo s ikonou – vždy s `aria-label`               |
 *
 * Najviac jedno `primary` na obrazovke (§2). Neaktívne: `disabled` → polopriehľadné. Focus = globálny obrys 2 px
 * akcentom. `className` iba dopĺňa (okraj, `w-full`, `ml-auto`).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'link' | 'plain' | 'raised' | 'ghost'
export type ButtonSize = 'lg' | 'md' | 'sm' | 'xl' | 'tight' | 'icon'

const VEDLAJSIE = 'bg-card font-semibold text-ink ramik-pola hover:bg-card-2'
const TICHE = 'font-semibold text-ink-2 hover:bg-card-2 hover:text-ink'

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-ink font-semibold text-bg hover:bg-ink/85',
  secondary: VEDLAJSIE,
  quiet: TICHE,
  link: 'font-semibold text-accent underline-offset-2 hover:underline',
  plain: VEDLAJSIE,
  raised: VEDLAJSIE,
  ghost: TICHE,
}

const SIZE: Record<ButtonSize, string> = {
  lg: 'min-h-12 gap-2 rounded-xl px-[22px] text-base',
  md: 'min-h-11 gap-2 rounded-xl px-4 text-[15px]',
  sm: 'min-h-11 gap-2 rounded-xl px-3 text-sm',
  xl: 'min-h-12 w-full gap-2 rounded-xl px-5 text-base',
  tight: 'min-h-11 gap-1.5 rounded-xl px-2 text-[15px]',
  icon: 'size-11 shrink-0 rounded-xl',
}

export function buttonClass({
  variant = 'primary',
  size = 'lg',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string | undefined } = {}): string {
  return cx(
    'inline-flex items-center justify-center text-center transition-colors duration-150 disabled:cursor-default disabled:opacity-50',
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

/** Odkaz (navigácia) vo vzhľade tlačidla – napr. „Ďalej“ v spodnej lište, „Otvoriť sprievodcu“. */
export function ButtonLink({ variant, size, className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClass({ variant, size, className })} {...rest} />
}
