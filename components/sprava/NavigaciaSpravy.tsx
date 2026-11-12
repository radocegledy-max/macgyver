'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui/cx'
import { TRASY } from '@/lib/moduly'
import { klucZCesty, trasaSpravy, type KlucSpravy, type ObrazovkaSpravy } from '@/lib/pohlady/sprava'

export type NavigaciaSpravyProps = {
  /** obrazovky, ktoré rola vidí (`obrazovkySpravy(rola)`), v poradí zoznamu */
  obrazovky: readonly Pick<ObrazovkaSpravy, 'kluc' | 'nazov'>[]
}

/**
 * Bočná navigácia Správy: od 1 024 px stĺpec vľavo (lepí pod hornou lištou), pod 1 024 px vodorovný pás s posunom
 * – rovnaké „pilulky“ ako hlavná navigácia (aktívna = biela karta s tieňom, `aria-current="page"`). Prvá položka je
 * úvodná stránka Správy (prehľad kariet).
 */
export function NavigaciaSpravy({ obrazovky }: NavigaciaSpravyProps) {
  const cesta = usePathname()
  const aktivny = klucZCesty(cesta)
  const polozky = [
    { kluc: null, nazov: 'Prehľad', href: TRASY.sprava, zapnuta: cesta === TRASY.sprava },
    ...obrazovky.map((o) => ({ kluc: o.kluc, nazov: o.nazov, href: trasaSpravy(o.kluc as KlucSpravy), zapnuta: aktivny === o.kluc })),
  ]
  return (
    <nav
      aria-label="Správa"
      data-rz="navigacia-spravy"
      className="-mx-4 mb-6 md:-mx-6 lg:sticky lg:top-[88px] lg:mx-0 lg:mb-0 lg:self-start"
    >
      <p aria-hidden="true" className="hidden px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3 lg:block">
        Správa
      </p>
      <ul className="flex gap-1 overflow-x-auto px-4 pb-1 md:px-6 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
        {polozky.map((p) => (
          <li key={p.href} className="shrink-0">
            <Link
              href={p.href}
              aria-current={p.zapnuta ? 'page' : undefined}
              className={cx(
                'flex h-11 items-center rounded-xl px-3 text-sm font-medium',
                p.zapnuta ? 'bg-card text-ink elev-card' : 'text-ink-2 hover:bg-card',
              )}
            >
              {p.nazov}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
