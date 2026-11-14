'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useId, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { klucZCesty, trasaSpravy, type KlucSpravy, type SkupinaSpravy } from '@/lib/pohlady/sprava'

export type SkupinaMenuSpravy = { kluc: SkupinaSpravy; nazov: string; obrazovky: readonly { kluc: string; nazov: string }[] }

export type NavigaciaSpravyProps = {
  /** skupiny menu s obrazovkami, ktoré rola vidí (`skupinySpravy(rola)`) */
  skupiny: readonly SkupinaMenuSpravy[]
}

/**
 * Menu Správy (Koncept 3 §4.7) v troch tichých skupinách – Cenník · Konfigurátory · Firma. Od 1 024 px stĺpec vľavo
 * (lepí sa pri posúvaní), pod 1 024 px jedno tlačidlo s názvom aktuálnej obrazovky, ktoré menu rozbalí nad obsahom
 * (vzor „disclosure“: `aria-expanded`, výber obrazovky menu zbalí). Aktuálna obrazovka má `aria-current="page"`.
 */
export function NavigaciaSpravy({ skupiny }: NavigaciaSpravyProps) {
  const id = useId()
  const cesta = usePathname()
  const aktivny = klucZCesty(cesta)
  const [otvorene, setOtvorene] = useState(false)
  const nazovAktualnej = skupiny.flatMap((s) => s.obrazovky).find((o) => o.kluc === aktivny)?.nazov ?? 'Správa'

  return (
    <nav aria-label="Správa" data-rz="navigacia-spravy" className="mb-8 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
      <button
        type="button"
        aria-expanded={otvorene}
        aria-controls={`${id}-menu`}
        onClick={() => setOtvorene((o) => !o)}
        data-rz="menu-spravy"
        className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-card px-3.5 text-left text-base ramik-pola transition-colors duration-150 hover:bg-card-2 lg:hidden"
      >
        <span className="text-ink-2">Správa:</span>
        <span className="min-w-0 flex-1 truncate font-semibold text-ink">{nazovAktualnej}</span>
        <Icon name="dole" className={cx('shrink-0 text-ink-2 transition-transform duration-200 motion-reduce:transition-none', otvorene && 'rotate-180')} />
      </button>
      <div id={`${id}-menu`} className={cx('max-lg:mt-2 max-lg:rounded-card max-lg:bg-card max-lg:px-2 max-lg:pb-2 max-lg:ramik lg:block', otvorene ? 'block' : 'hidden')}>
        {skupiny.map((s) => (
          <div key={s.kluc} className="pt-4 first:pt-2 lg:pt-6 lg:first:pt-0">
            <p id={`${id}-${s.kluc}`} className="px-3 pb-1.5 text-[13px] font-semibold text-ink-2">
              {s.nazov}
            </p>
            <ul aria-labelledby={`${id}-${s.kluc}`}>
              {s.obrazovky.map((o) => {
                const zapnuta = o.kluc === aktivny
                return (
                  <li key={o.kluc}>
                    <Link
                      href={trasaSpravy(o.kluc as KlucSpravy)}
                      aria-current={zapnuta ? 'page' : undefined}
                      onClick={() => setOtvorene(false)}
                      className={cx(
                        'flex min-h-11 items-center rounded-lg px-3 text-[15px] transition-colors duration-150',
                        zapnuta ? 'bg-card-2 font-semibold text-ink' : 'font-medium text-ink-2 hover:bg-card-2 hover:text-ink',
                      )}
                    >
                      {o.nazov}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  )
}
