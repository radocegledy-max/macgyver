'use client'

import { useRouter } from 'next/navigation'
import type { Skupina } from '@/lib/moduly'
import { jeObycajnyKlik } from './ModuleTile'
import { useNaklopenie } from './useNaklopenie'

export type SummaryTileProps = {
  href: string
  ikona: string
  /** obyčajný klik a Enter – otvorí Zhrnutie zdieľaným prechodom z dlaždice („modul 19“) */
  onOtvor: (zdroj: HTMLElement) => void
  onZvyrazni: (skupina: Skupina | null) => void
}

/**
 * Tmavá dlaždica-akcia Zhrnutie (Main:182–200) bez súm (Koncept 2 §7.1): „Súhrn zákazky“, názov a jedna veta, čo
 * v Zhrnutí je. Od 1 024 px cez dva stĺpce. Odkaz s prístupným názvom z viditeľného textu (R44, WCAG 2.5.3);
 * zdieľaný prechod dlaždica → prekrytie ostáva.
 */
export function SummaryTile({ href, ikona, onOtvor, onZvyrazni }: SummaryTileProps) {
  const router = useRouter()
  const { ref, ...udalosti } = useNaklopenie<HTMLAnchorElement>({
    skupina: 'rezia',
    farbaCisla: false,
    onZvyrazni,
    onZaujem: () => router.prefetch(href),
  })
  return (
    <div data-bunka className="relative lg:col-span-2">
      <a
        ref={ref}
        href={href}
        data-tile="19"
        data-g="rezia"
        onClick={(e) => {
          if (!jeObycajnyKlik(e)) return
          e.preventDefault()
          onOtvor(e.currentTarget)
        }}
        {...udalosti}
        className="relative block h-full w-full rounded-3xl text-left [perspective:1000px]"
      >
        <span data-tilt className="relative flex h-full min-h-[260px] flex-col justify-between rounded-3xl bg-night p-6 text-night-ink elev-card [transform-style:preserve-3d]">
          <span data-plate className="absolute inset-0 rounded-3xl opacity-25 dots-g [transform-style:preserve-3d]" />
          <span data-float className="absolute -top-9 right-3 block h-[190px] [transform-style:preserve-3d] md:right-6 md:h-[230px]">
            {/* eslint-disable-next-line @next/next/no-img-element -- izometrická ikona 512 px z public/assets (R15) */}
            <img
              data-icon
              src={ikona}
              alt=""
              width={512}
              height={512}
              loading="lazy"
              decoding="async"
              className="h-full w-auto max-w-none object-contain drop-shadow-[0_14px_16px_rgb(0_0_0/0.35)]"
            />
          </span>
          <span data-num className="relative block font-display text-sm font-bold opacity-80">
            Súhrn zákazky
          </span>
          <span className="relative block max-w-[17rem]">
            <span className="block font-display text-[30px] font-extrabold leading-10 tracking-tight md:text-[36px] md:leading-[44px]">Zhrnutie</span>
            <span className="mt-1 block text-sm opacity-80">Celá zákazka po konfigurátoroch a skupinách, DPH a exporty.</span>
          </span>
        </span>
      </a>
    </div>
  )
}
