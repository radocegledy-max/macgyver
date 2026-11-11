'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui/cx'
import { TRASY, bezPosunuDokumentu } from '@/lib/moduly'

type Polozka = { text: string; href: string; aktivna: (cesta: string) => boolean }

/** Obrazovky v poradí dizajnu (Main:1476). „Rozcestník“ je aktívny iba bez otvoreného modulu. */
const POLOZKY: readonly Polozka[] = [
  { text: 'Rozcestník', href: TRASY.rozcestnik, aktivna: (c) => c === TRASY.rozcestnik },
  { text: 'Výmery', href: TRASY.vymery, aktivna: (c) => c === TRASY.vymery },
  { text: 'Zhrnutie', href: TRASY.zhrnutie, aktivna: (c) => c === TRASY.zhrnutie },
  { text: 'Zákazky', href: TRASY.zakazky, aktivna: (c) => c === TRASY.zakazky || c.startsWith(`${TRASY.zakazky}/`) },
  { text: 'Nový rozpočet', href: TRASY.novy, aktivna: (c) => c === TRASY.novy },
]

export type NavPillsProps = {
  /**
   * `bar` = v hornej lište od 768 px (Main:35); `below` = druhý riadok lišty pod 768 px
   * s vodorovným posunom (Main:60).
   */
  placement: 'bar' | 'below'
}

/** Navigácia medzi obrazovkami (skutočné odkazy, aktívna má `aria-current="page"`). */
export function NavPills({ placement }: NavPillsProps) {
  const cesta = usePathname()
  return (
    <nav
      aria-label="Obrazovky"
      className={placement === 'bar' ? 'hidden items-center gap-1 md:flex' : 'flex gap-1 overflow-x-auto px-4 pb-2 md:hidden'}
    >
      {POLOZKY.map((p) => {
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
