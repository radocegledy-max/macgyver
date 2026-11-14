import Link from 'next/link'
import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type OdkazSpatProps = {
  /** viditeľný text („Zákazky“, „Konfigurátory“, „Späť na ponuku“) */
  text: ReactNode
  /** cieľ (odkaz); bez neho tlačidlo s `onClick` (napr. prepnutie pohľadu) */
  href?: string
  onClick?: () => void
  /** prístupný názov, ak má byť dlhší než text (musí ho obsahovať – WCAG 2.5.3), napr. „Späť na zákazky“ */
  nazov?: string
  rz?: string
  className?: string
}

/** Tichý odkaz späť – ten istý ako „‹ Zákazky“ v bočnom paneli (šípka 14 px, 13 px / 600, cieľ 44 px). */
const TRIEDA =
  '-ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-[13px] font-semibold text-ink-2 underline-offset-2 transition-colors duration-150 hover:text-ink hover:underline'

/**
 * Tichý odkaz späť v prvom riadku obsahu (Vzhľad B §3 – „‹ Zákazky“): údaje zákazky, sprievodca, nastavenie
 * konfigurátora, tabuľkový pohľad (Späť na skladanie), náhľad pre klienta (Späť na ponuku). Jeden vzhľad v celej
 * aplikácii – rovnaký ako odkaz „‹ Zákazky“ v bočnom paneli.
 *
 * ```tsx
 * <HlavickaObrazovky nadtitul={<OdkazSpat href={TRASY.zakazky} text="Zákazky" />} nadpis={z.nazov} />
 * <OdkazSpat text="Späť na skladanie" onClick={() => prejdi({ pohlad: 'skladanie' })} rz="spat-na-skladanie" />
 * ```
 */
export function OdkazSpat({ text, href, onClick, nazov, rz, className }: OdkazSpatProps) {
  const obsah = (
    <>
      <Icon name="chevron" size={14} strokeWidth={2.4} className="rotate-180" />
      {text}
    </>
  )
  if (href)
    return (
      <Link href={href} aria-label={nazov} data-rz={rz} onClick={onClick} className={cx(TRIEDA, className)}>
        {obsah}
      </Link>
    )
  return (
    <button type="button" aria-label={nazov} data-rz={rz} onClick={onClick} className={cx(TRIEDA, className)}>
      {obsah}
    </button>
  )
}
