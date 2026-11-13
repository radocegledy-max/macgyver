'use client'

import { Badge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import type { PohladHlavicky } from '@/lib/pohlady/rozcestnik'
import { LiveTotals } from './LiveTotals'

export const ID_NADPISU_MODULU = 'nadpis-modulu'

export type ModuleHeaderProps = {
  hlavicka: PohladHlavicky
  /**
   * Skok na ďalšiu položku s upozornením – bez ceny alebo bez množstva (Main:383–386, R52). S ním je stav
   * „N položiek bez ceny“ / „chýbajú množstvá“ tlačidlo so šípkou; bez neho iba štítok.
   */
  naDalsiuSUpozornenim?: () => void
}

/**
 * Hlavička konfigurátora (Main:374–406): ikona modulu na ploche skupiny, „Konfigurátor NN · skupina“,
 * názov (`h1`), stavový štítok a živé súčty modulu z enginu. Súčty sú pri všetkých 18 moduloch
 * (v dizajne iba pri Stavbe – zadanie ich chce všade); Zhrnutie (modul 19) ich nemá.
 * Koncept 3: tichá plocha ikony, nadpis 30 px, bez bodiek a tieňov (obrazovku prestavia ďalšie fázy).
 */
export function ModuleHeader({ hlavicka, naDalsiuSUpozornenim }: ModuleHeaderProps) {
  const { stav, sucty } = hlavicka
  return (
    // role="none": <header> mimo sekčného obsahu by bol druhý „banner“ vnorený v prekrytí (axe landmark-banner-is-top-level)
    <header data-rise role="none" className="mt-8 rounded-3xl bg-card p-5 elev-card @lap:flex @lap:items-center @lap:gap-8 @lap:p-6">
      <div className="flex min-w-0 flex-1 items-center gap-4 @tab:gap-6">
        <span className="relative block size-20 shrink-0 rounded-card bg-card-2 @tab:size-24">
          {/* eslint-disable-next-line @next/next/no-img-element -- izometrická ikona 512 px z public/assets, cieľ letiacej ikony */}
          <img
            data-rz="hdr-icon"
            src={hlavicka.ikona}
            alt=""
            width={512}
            height={512}
            decoding="async"
            className="absolute inset-0 m-auto size-[72px] object-contain"
          />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-2">{hlavicka.nadtitul}</p>
          {/* wrap-break-word: dlhé jednoslovné názvy („Elektrospotrebiče“) pri 390 px nepretečú z karty; kratšie bez zmeny */}
          <h1
            id={ID_NADPISU_MODULU}
            className="mt-1 text-[30px] font-bold leading-[1.2] tracking-[-0.01em] wrap-break-word"
          >
            {hlavicka.nazov}
          </h1>
          {stav && <Stav stav={stav} naDalsiuSUpozornenim={naDalsiuSUpozornenim} />}
        </div>
      </div>
      {sucty && <LiveTotals sucty={sucty} sadzbaDph={hlavicka.sadzbaDph} />}
    </header>
  )
}

function Stav({ stav, naDalsiuSUpozornenim }: { stav: NonNullable<PohladHlavicky['stav']>; naDalsiuSUpozornenim?: (() => void) | undefined }) {
  // prázdny konfigurátor (žiadna položka) nie je „Hotové“ – iba tichý stav ako na dlaždici rozcestníka; výška ako štítok
  if (stav.prazdny) {
    return (
      <p data-rz="stav-modulu" className="mt-3 inline-flex h-8 items-center gap-1.5 text-[13px] font-medium text-ink-3">
        <span aria-hidden="true" className="size-2 rounded-full border-[1.5px] border-current" />
        {stav.text}
      </p>
    )
  }
  if (stav.druh === 'upozornenie' && (stav.bezCeny > 0 || stav.bezMnozstva > 0) && naDalsiuSUpozornenim) {
    return (
      <button
        type="button"
        onClick={naDalsiuSUpozornenim}
        className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-warn-soft px-4 text-sm font-semibold text-warn-ink"
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
        {stav.text}
        <Icon name="sipkaDole" />
      </button>
    )
  }
  if (stav.druh === 'vypnuty') {
    return (
      <p className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-card-2 px-3 text-[13px] font-semibold text-ink-2">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {stav.text}
      </p>
    )
  }
  return (
    <Badge tone={stav.druh === 'hotove' ? 'profit' : 'warn'} size="md" as="p" className="mt-3">
      {stav.text}
    </Badge>
  )
}
