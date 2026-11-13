'use client'

import Link from 'next/link'
import { cx } from '@/components/ui/cx'
import { MAKETA } from '@/lib/assety'
import { useNaklopenie } from './useNaklopenie'

export type PonukaTileProps = {
  href: string
  /** „12 konfigurátorov v ponuke“ / „Zatiaľ nič v ponuke“ */
  stav: string
  /** zatiaľ nič v ponuke – tichší stav (prázdna bodka ako „Nič nevybrané“ na dlaždici) */
  prazdna: boolean
  /** pri hoveri/focuse zruší zvýraznenie skupiny v 3D (ponuka = celý byt) */
  onZrusZvyraznenie: () => void
}

/**
 * Dlaždica-akcia „Ponuka pre klienta“ na konci rozcestníka (Koncept 2 §7.1) – bez súm: názov, jedna veta a tichý stav,
 * koľko konfigurátorov ponuka obsahuje. Obrázok = maketa bytu (výsledok, ktorý dostane klient). Plocha skupiny Réžia
 * a súhrn s bodkami ako plocha ikony konfigurátora. Odkaz na obrazovku Ponuka (nie je v prekrytí – bez zdieľaného
 * prechodu). Od 768 px cez celý riadok, od 1 024 px cez tri a od 1 280 px cez dva stĺpce (vedľa Zhrnutia).
 */
export function PonukaTile({ href, stav, prazdna, onZrusZvyraznenie }: PonukaTileProps) {
  const { ref, ...udalosti } = useNaklopenie<HTMLAnchorElement>({
    skupina: 'rezia',
    farbaCisla: false,
    onZvyrazni: onZrusZvyraznenie,
  })
  return (
    <div data-bunka className="relative md:col-span-2 lg:col-span-3 xl:col-span-2">
      <Link ref={ref} href={href} data-tile="ponuka" data-g="rezia" {...udalosti} className="relative block h-full w-full rounded-3xl text-left [perspective:1000px]">
        <span data-tilt className="relative flex h-full min-h-[300px] flex-col justify-between rounded-3xl bg-card p-2 elev-card [transform-style:preserve-3d] md:min-h-[260px]">
          <span data-plate className="absolute inset-2 rounded-[20px] bg-(--g-soft) dots-g [transform-style:preserve-3d]" />
          <span data-float className="absolute -top-6 right-2 block h-[130px] [transform-style:preserve-3d] md:right-5 md:h-[190px]">
            {/* eslint-disable-next-line @next/next/no-img-element -- pôvodný WebP makety z dizajnu (ten istý ako v hlavičke) */}
            <img
              data-icon
              src={MAKETA.obrazok}
              alt=""
              width={1168}
              height={880}
              loading="lazy"
              decoding="async"
              className="h-full w-auto max-w-none object-contain drop-shadow-[0_14px_16px_rgb(22_26_45/0.18)]"
            />
          </span>
          <span data-num className="relative block px-4 pt-4 font-display text-sm font-bold text-(--g-ink)">
            Výstup zákazky
          </span>
          <span className="relative block max-w-[20rem] px-4 pb-4">
            <span className="block font-display text-[30px] font-extrabold leading-10 tracking-tight md:text-[36px] md:leading-[44px]">Ponuka pre klienta</span>
            <span className="mt-1 block text-sm text-ink-2">Náhľad, kontrola pred odoslaním a PDF.</span>
            <span data-stav className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
              <span aria-hidden="true" className={cx('size-2 shrink-0 rounded-full', prazdna ? 'border-[1.5px] border-current' : 'bg-(--g)')} />
              {stav}
            </span>
          </span>
        </span>
      </Link>
    </div>
  )
}
