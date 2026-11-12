'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui/cx'
import { TRASY, bezPosunuDokumentu } from '@/lib/moduly'

type Polozka = { text: string; href: string; aktivna: (cesta: string) => boolean; iba?: 'sprava' }

const podTrasou = (trasa: string) => (c: string) => c === trasa || c.startsWith(`${trasa}/`)

/**
 * Obrazovky v poradí dizajnu (Main:1476) doplnené o Ponuku a Správu (Koncept 2 §4, §5). „Rozcestník“ je aktívny iba
 * bez otvoreného modulu; „Správa“ vidí iba rola, ktorá vidí aspoň jednu obrazovku Správy (lib/pohlady/sprava.ts).
 */
export const POLOZKY_NAVIGACIE: readonly Polozka[] = [
  { text: 'Rozcestník', href: TRASY.rozcestnik, aktivna: (c) => c === TRASY.rozcestnik },
  { text: 'Výmery', href: TRASY.vymery, aktivna: (c) => c === TRASY.vymery },
  { text: 'Zhrnutie', href: TRASY.zhrnutie, aktivna: (c) => c === TRASY.zhrnutie },
  { text: 'Ponuka', href: TRASY.ponuka, aktivna: podTrasou(TRASY.ponuka) },
  { text: 'Zákazky', href: TRASY.zakazky, aktivna: podTrasou(TRASY.zakazky) },
  { text: 'Správa', href: TRASY.sprava, aktivna: podTrasou(TRASY.sprava), iba: 'sprava' },
  { text: 'Nový rozpočet', href: TRASY.novy, aktivna: (c) => c === TRASY.novy },
]

export type NavPillsProps = {
  /** `bar` = v hornej lište (Main:35); `below` = druhý riadok lišty s vodorovným posunom (Main:60). */
  placement: 'bar' | 'below'
  /** rola vidí Správu (`vidiSpravu`) */
  sprava: boolean
}

/** Navigácia medzi obrazovkami (skutočné odkazy, aktívna má `aria-current="page"`). */
export function NavPills({ placement, sprava }: NavPillsProps) {
  const cesta = usePathname()
  return (
    <nav
      aria-label="Obrazovky"
      className={placement === 'bar' ? 'hidden items-center gap-1 md:flex' : 'flex gap-1 overflow-x-auto px-4 pb-2 md:hidden'}
    >
      {POLOZKY_NAVIGACIE.filter((p) => p.iba !== 'sprava' || sprava).map((p) => {
        const zapnuta = p.aktivna(cesta)
        return (
          <Link
            key={p.href}
            href={p.href}
            scroll={bezPosunuDokumentu(cesta, p.href) ? false : undefined}
            aria-current={zapnuta ? 'page' : undefined}
            className={cx(
              'flex h-11 shrink-0 items-center rounded-xl px-2.5 text-[13px] font-medium',
              zapnuta ? 'bg-card text-ink elev-card' : 'text-ink-2 hover:bg-card',
            )}
          >
            {p.text}
          </Link>
        )
      })}
    </nav>
  )
}
