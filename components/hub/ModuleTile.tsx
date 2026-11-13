'use client'

import Link from 'next/link'
import { cx } from '@/components/ui/cx'
import { cisloNaDveMiesta } from '@/lib/moduly'
import type { PohladDlazdice } from '@/lib/pohlady/rozcestnik'

export type ModuleTileProps = {
  dlazdica: PohladDlazdice
  /** zapnutie vypnutého modulu (R31) – akcia príde z dátovej vrstvy; bez nej (iba na čítanie) je tlačidlo neaktívne */
  onZapnut?: ((kod: string) => void) | undefined
  /** obrázok ikony až pri priblížení k výrezu (dlaždice pod ohybom) */
  lenivo?: boolean
}

/**
 * Dlaždica konfigurátora na rozcestníku (DOČASNE, kým ďalšia fáza nepostaví krok 1 s `DlazdicaVyberu`): biela plocha
 * s rámikom, ilustrácia 72 px, číslo, názov, krátky popis a tichý stav „Nič nevybrané“ / „N položiek v ponuke“.
 * Celá dlaždica je odkaz do konfigurátora; prístupný názov je viditeľný text v jeho poradí. Vypnutý modul (R31) je
 * stlmený s tlačidlom „Zapnúť“; skrytá dlaždica s položkami má tiché „skrytá v Správe“; Admin má tichú skratku
 * „Nastaviť“. „Zapnúť“ aj „Nastaviť“ sú súrodenci odkazu (nie vnorené – platné HTML, vlastné miesto v poradí Tab).
 */
export function ModuleTile({ dlazdica: d, onZapnut, lenivo = true }: ModuleTileProps) {
  const vypnuty = d.stav === 'vypnuty'

  return (
    <div data-bunka className="relative">
      <Link
        href={d.href}
        data-tile={d.cislo}
        className="flex h-full w-full items-stretch gap-3 rounded-card bg-card p-3 text-left ramik transition-colors duration-150 hover:bg-pas"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ilustrácia z public/assets (R15) */}
        <img
          data-icon
          src={d.ikona}
          alt=""
          width={72}
          height={72}
          loading={lenivo ? 'lazy' : 'eager'}
          decoding="async"
          className={cx('size-[72px] shrink-0 object-contain', vypnuty && 'opacity-60 grayscale')}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span data-num className="text-[13px] font-semibold text-ink-2 num">
            {cisloNaDveMiesta(d.cislo)}
          </span>
          <span className={cx('block text-[15px] font-semibold leading-5', vypnuty && 'text-ink-2')}>{d.nazov}</span>
          <span data-rz="popis" className="mt-1 line-clamp-2 text-[13px] leading-5 text-ink-2">
            {d.popis}
          </span>
          <span className="mt-auto flex min-h-7 flex-wrap items-center gap-x-2.5 gap-y-1 pt-2">
            <span data-stav={d.stav} className={cx('inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2')}>
              {!vypnuty && <span aria-hidden="true" className={cx('size-2 shrink-0 rounded-full', d.stav === 'vybrane' ? 'bg-accent' : 'border-[1.5px] border-current')} />}
              {d.stavText}
            </span>
            {d.skryta && (
              <span data-rz="skryta" className="text-xs font-medium text-ink-2">
                skrytá v Správe
              </span>
            )}
          </span>
        </span>
      </Link>
      {d.nastavenie && (
        <Link
          href={d.nastavenie}
          prefetch={false}
          data-rz="nastavit"
          aria-label={`Nastaviť ${d.nazov}`}
          className="absolute right-2 top-2 inline-flex min-h-8 items-center rounded-lg px-2 text-xs font-semibold text-ink-2 hover:bg-card-2 hover:text-ink"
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
          className="absolute bottom-2 right-2 inline-flex min-h-11 items-center rounded-xl bg-card px-3.5 text-sm font-semibold text-ink ramik-pola hover:bg-card-2 disabled:opacity-50"
        >
          Zapnúť
        </button>
      )}
    </div>
  )
}
