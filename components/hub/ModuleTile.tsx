'use client'

import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/Badge'
import { eur, pct } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, type Skupina } from '@/lib/moduly'
import type { PohladDlazdice } from '@/lib/pohlady/rozcestnik'
import { cx } from '@/components/ui/cx'
import { useNaklopenie } from './useNaklopenie'

export type ModuleTileProps = {
  dlazdica: PohladDlazdice
  /** klik, Enter, medzerník – otvorí modul (zdieľaný prechod z tejto dlaždice) */
  onOtvor: (dlazdica: PohladDlazdice, zdroj: HTMLElement) => void
  /** zvýraznenie skupiny v 3D makete pri hoveri/focuse; null = zrušiť */
  onZvyrazni: (skupina: Skupina | null) => void
  /** zapnutie vypnutého modulu (R31) – akcia príde z dátovej vrstvy; bez nej je tlačidlo neaktívne */
  onZapnut?: ((kod: string) => void) | undefined
  /** obrázok ikony až pri priblížení k výrezu (dlaždice pod ohybom) */
  lenivo?: boolean
}

/**
 * Dlaždica konfigurátora (Main:163–180): pod 768 px naležato (plocha 112 × 112 vľavo), od 768 px na výšku
 * s ikonou prečnievajúcou nad plochu. Stav: „N bez ceny“ / „chýbajú množstvá“ (jantárový), „Hotové“
 * (zelený), vypnutý modul (R31) stlmený s tlačidlom „Zapnúť“. Dlaždica skrytá v Správe → Konfigurátory, ktorá má
 * v zákazke položky, sa ukáže s tichým označením „skrytá v Správe“.
 *
 * Prístupný názov je viditeľný text dlaždice v jeho poradí („01 13,4 % zákazky Stavba – práca 8 893,58 € 4 bez ceny“),
 * nie `aria-label` z dizajnu, ktorý viditeľný text neobsahoval (R44, WCAG 2.5.3). Ikona má prázdny `alt`.
 */
export function ModuleTile({ dlazdica: d, onOtvor, onZvyrazni, onZapnut, lenivo = true }: ModuleTileProps) {
  const router = useRouter()
  const vypnuty = d.stav === 'vypnuty'
  const { ref, ...udalosti } = useNaklopenie<HTMLButtonElement>({
    skupina: d.skupina,
    farbaCisla: true,
    onZvyrazni,
    onZaujem: () => router.prefetch(d.href),
  })

  const tlacidlo = (
    <button
      ref={ref}
      type="button"
      data-tile={d.cislo}
      data-g={d.skupina}
      onClick={(e) => onOtvor(d, e.currentTarget)}
      {...udalosti}
      className="relative block w-full rounded-3xl text-left [perspective:1000px]"
    >
      <span data-tilt className="relative flex h-full items-stretch rounded-3xl bg-card p-2 elev-card [transform-style:preserve-3d] md:block md:pb-0">
        <span
          data-plate
          className={cx(
            'relative block min-h-[112px] w-[112px] shrink-0 rounded-[20px] bg-(--g-soft) dots-g [transform-style:preserve-3d] md:h-[124px] md:w-auto',
            vypnuty && 'opacity-60 grayscale',
          )}
        >
          <span data-float className="absolute inset-x-0 -bottom-1 -top-3 flex items-center justify-center [transform-style:preserve-3d] md:-bottom-3 md:-top-8">
            {/* eslint-disable-next-line @next/next/no-img-element -- izometrická ikona 512 px z public/assets (R15) */}
            <img
              data-icon
              src={d.ikona}
              alt=""
              width={512}
              height={512}
              loading={lenivo ? 'lazy' : 'eager'}
              decoding="async"
              className="h-full w-auto max-w-none object-contain drop-shadow-[0_12px_12px_rgb(22_26_45/0.16)]"
            />
          </span>
        </span>
        <span className="block min-w-0 flex-1 px-3 py-2 md:pb-5 md:pt-6">
          <span className="flex items-baseline justify-between gap-2">
            <span data-num className="font-display text-sm font-bold text-ink-3 num">
              {cisloNaDveMiesta(d.cislo)}
            </span>
            <span className="text-xs font-medium text-ink-3 num">{pct(d.podiel)} zákazky</span>
          </span>
          <span className={cx('mt-1 block text-[15px] font-semibold leading-5 md:min-h-10', vypnuty && 'text-ink-2')}>{d.nazov}</span>
          <span className={cx('mt-1 block font-display text-[22px] font-bold leading-7 tracking-tight num md:mt-2', vypnuty && 'text-ink-2')}>
            {eur(d.predaj)}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-1.5 md:mt-3">
            {vypnuty ? (
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-card-2 px-2.5 text-xs font-semibold text-ink-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                {d.stavText}
              </span>
            ) : (
              <Badge tone={d.stav === 'hotove' ? 'profit' : 'warn'}>{d.stavText}</Badge>
            )}
            {d.skryta && (
              <span data-rz="skryta" className="inline-flex h-7 items-center rounded-full px-1 text-xs font-medium text-ink-2">
                skrytá v Správe
              </span>
            )}
          </span>
        </span>
      </span>
    </button>
  )

  if (!vypnuty) return tlacidlo
  return (
    <div className="relative">
      {tlacidlo}
      <button
        type="button"
        onClick={() => onZapnut?.(d.kod)}
        disabled={!onZapnut}
        aria-label={`Zapnúť ${d.nazov}`}
        className="absolute bottom-3 right-5 inline-flex h-11 items-center rounded-xl bg-ink px-3.5 text-[13px] font-semibold text-bg disabled:opacity-50"
      >
        Zapnúť
      </button>
    </div>
  )
}
