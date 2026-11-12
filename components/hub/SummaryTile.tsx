'use client'

import { useRouter } from 'next/navigation'
import { eur } from '@/lib/kalkulacia/format'
import type { Skupina } from '@/lib/moduly'
import type { SumyRozcestnika } from '@/lib/pohlady/rozcestnik'
import { useNaklopenie } from './useNaklopenie'

export type SummaryTileProps = {
  sumy: SumyRozcestnika
  href: string
  ikona: string
  onOtvor: (zdroj: HTMLElement) => void
  onZvyrazni: (skupina: Skupina | null) => void
}

/**
 * Tmavá dlaždica Zhrnutie (Main:182–200), od 1 024 px cez dva stĺpce. Prístupný názov = viditeľný text v jeho poradí
 * („Súhrn zákazky Zhrnutie Spolu bez DPH …“), bez `aria-label` z dizajnu (R44, WCAG 2.5.3).
 */
export function SummaryTile({ sumy, href, ikona, onOtvor, onZvyrazni }: SummaryTileProps) {
  const router = useRouter()
  const { ref, ...udalosti } = useNaklopenie<HTMLButtonElement>({
    skupina: 'rezia',
    farbaCisla: false,
    onZvyrazni,
    onZaujem: () => router.prefetch(href),
  })
  return (
    <button
      ref={ref}
      type="button"
      data-tile="19"
      data-g="rezia"
      onClick={(e) => onOtvor(e.currentTarget)}
      {...udalosti}
      className="relative block w-full rounded-3xl text-left [perspective:1000px] lg:col-span-2"
    >
      <span data-tilt className="relative flex h-full min-h-[300px] flex-col justify-between rounded-3xl bg-night p-6 text-night-ink elev-card [transform-style:preserve-3d]">
        <span data-plate className="absolute inset-0 rounded-3xl opacity-25 dots-g [transform-style:preserve-3d]" />
        <span data-float className="absolute -top-9 right-3 block h-[210px] [transform-style:preserve-3d] md:right-6 md:h-[250px]">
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
        <span className="relative block">
          <span data-num className="font-display text-sm font-bold opacity-80">
            Súhrn zákazky
          </span>
          <span className="mt-1 block font-display text-[26px] font-bold tracking-tight">Zhrnutie</span>
        </span>
        <span className="relative block">
          <span className="block text-sm opacity-80">Spolu bez DPH</span>
          <span className="block font-display text-[30px] font-extrabold leading-10 tracking-tight num md:text-[36px]">{eur(sumy.bezDph)}</span>
          <span className="mt-1 block text-sm num">
            s DPH {eur(sumy.sDph)} · zisk {eur(sumy.zisk)}
          </span>
        </span>
      </span>
    </button>
  )
}
