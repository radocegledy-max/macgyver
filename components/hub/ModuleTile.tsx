'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { MouseEvent } from 'react'
import { cx } from '@/components/ui/cx'
import { cisloNaDveMiesta, type Skupina } from '@/lib/moduly'
import type { PohladDlazdice } from '@/lib/pohlady/rozcestnik'
import { useNaklopenie } from './useNaklopenie'

export type ModuleTileProps = {
  dlazdica: PohladDlazdice
  /** klik a Enter – otvorí modul (zdieľaný prechod z tejto dlaždice) */
  onOtvor: (dlazdica: PohladDlazdice, zdroj: HTMLElement) => void
  /** zvýraznenie skupiny v 3D makete pri hoveri/focuse; null = zrušiť */
  onZvyrazni: (skupina: Skupina | null) => void
  /** zapnutie vypnutého modulu (R31) – akcia príde z dátovej vrstvy; bez nej (iba na čítanie) je tlačidlo neaktívne */
  onZapnut?: ((kod: string) => void) | undefined
  /** obrázok ikony až pri priblížení k výrezu (dlaždice pod ohybom) */
  lenivo?: boolean
}

/** Klik, ktorý má otvoriť modul v aplikácii (nie nový panel či okno – to nechá prehliadaču). */
export function jeObycajnyKlik(e: MouseEvent<HTMLElement>): boolean {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
}

/**
 * Dlaždica konfigurátora na rozcestníku = výber konfigurátora (Main:163–180, Koncept 2 §7.1): ikona na ploche skupiny,
 * číslo, názov, krátky popis (čo sa v konfigurátore skladá) a tichý stav „Nič nevybrané“ / „N položiek v ponuke“.
 * Žiadna suma ani percento. Pod 768 px naležato (plocha 112 × 112 vľavo), od 768 px na výšku s ikonou prečnievajúcou
 * nad plochu; stav je vždy dole, takže dlaždice v rade majú rovnakú výšku aj pri dvojriadkovom názve a popise.
 *
 * Celá dlaždica je odkaz do konfigurátora (`<a href>` – nový panel funguje, obyčajný klik otvorí prekrytie so
 * zdieľaným prechodom). Prístupný názov je viditeľný text v jeho poradí (R44, WCAG 2.5.3). Vypnutý modul (R31) je
 * stlmený s tlačidlom „Zapnúť“; skrytá dlaždica s položkami má tiché „skrytá v Správe“. Admin má tichú skratku
 * „Nastaviť“ (→ nastavenia konfigurátora). „Zapnúť“ aj „Nastaviť“ sú súrodenci odkazu (nie vnorené – platné HTML,
 * vlastné miesto v poradí Tab) položení nad dlaždicu; nástup animuje celú bunku `[data-bunka]`, aby išli s ňou.
 */
export function ModuleTile({ dlazdica: d, onOtvor, onZvyrazni, onZapnut, lenivo = true }: ModuleTileProps) {
  const router = useRouter()
  const vypnuty = d.stav === 'vypnuty'
  const { ref, ...udalosti } = useNaklopenie<HTMLAnchorElement>({
    skupina: d.skupina,
    farbaCisla: true,
    onZvyrazni,
    onZaujem: () => router.prefetch(d.href),
  })

  return (
    <div data-bunka className="relative">
      <a
        ref={ref}
        href={d.href}
        data-tile={d.cislo}
        data-g={d.skupina}
        onClick={(e) => {
          if (!jeObycajnyKlik(e)) return
          e.preventDefault()
          onOtvor(d, e.currentTarget)
        }}
        {...udalosti}
        className="relative block h-full w-full rounded-3xl text-left [perspective:1000px]"
      >
        <span data-tilt className="relative flex h-full items-stretch rounded-3xl bg-card p-2 elev-card [transform-style:preserve-3d] md:flex-col md:pb-0">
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
          <span className="flex min-w-0 flex-1 flex-col px-3 py-2 md:pb-5 md:pt-6">
            <span data-num className="font-display text-sm font-bold leading-5 text-ink-3 num">
              {cisloNaDveMiesta(d.cislo)}
            </span>
            <span className={cx('mt-1 block text-[15px] font-semibold leading-5', vypnuty && 'text-ink-2')}>{d.nazov}</span>
            <span data-rz="popis" className="mt-1 line-clamp-2 text-[13px] leading-5 text-ink-2 md:min-h-10">
              {d.popis}
            </span>
            <span className="mt-auto flex min-h-7 flex-wrap items-center gap-x-2.5 gap-y-1 pt-3">
              {vypnuty ? (
                <span data-stav={d.stav} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-card-2 px-2.5 text-xs font-semibold text-ink-2">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  {d.stavText}
                </span>
              ) : (
                <span data-stav={d.stav} className={cx('inline-flex items-center gap-1.5 text-[13px] font-medium', d.stav === 'vybrane' ? 'text-ink-2' : 'text-ink-3')}>
                  <span aria-hidden="true" className={cx('size-2 shrink-0 rounded-full', d.stav === 'vybrane' ? 'bg-(--g)' : 'border-[1.5px] border-current')} />
                  {d.stavText}
                </span>
              )}
              {d.skryta && (
                <span data-rz="skryta" className="text-xs font-medium text-ink-2">
                  skrytá v Správe
                </span>
              )}
            </span>
          </span>
        </span>
      </a>
      {d.nastavenie && (
        <Link
          href={d.nastavenie}
          prefetch={false}
          data-rz="nastavit"
          aria-label={`Nastaviť ${d.nazov}`}
          className="absolute right-3 top-3 inline-flex h-7 items-center rounded-lg px-2 text-xs font-semibold text-ink-2 hover:bg-card-2 hover:text-ink md:top-[152px]"
        >
          Nastaviť
        </Link>
      )}
      {vypnuty && (
        <button
          type="button"
          onClick={() => onZapnut?.(d.kod)}
          disabled={!onZapnut}
          aria-label={`Zapnúť ${d.nazov}`}
          className="absolute bottom-3 right-5 inline-flex h-11 items-center rounded-xl bg-ink px-3.5 text-[13px] font-semibold text-bg disabled:opacity-50"
        >
          Zapnúť
        </button>
      )}
    </div>
  )
}
