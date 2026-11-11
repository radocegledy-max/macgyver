'use client'

import { Badge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { useRoll } from '@/lib/anim/useRoll'
import { ikonaModulu } from '@/lib/assety'
import type { Cislo } from '@/lib/kalkulacia'
import { NB, prirazkaVPoli } from '@/lib/kalkulacia'
import { eurPretocenia as formatEur, pctPretocenia as formatPct, textBezCeny } from '@/lib/konfigurator/riadok'
import { useVysledok } from '@/lib/store/react'
import { useStavba } from './StavbaKontext'

function Hodnota({ hodnota, format, className }: { hodnota: Cislo | null; format: (x: number) => string; className: string }) {
  const ref = useRoll<HTMLElement>(hodnota ?? Number.NaN, format)
  return (
    <dd ref={ref} className={className}>
      {hodnota === null ? '—' : format(Number(hodnota))}
    </dd>
  )
}


/**
 * DOČASNÁ hlavička Stavby (Main:374–406), kým sa nezlúči rám konfigurátora (ModuleHeader z vetvy `rozcestnik`):
 * ikona, nadtitulok, názov, „N položiek bez ceny“ ↓ (ďalšia bez ceny) alebo „Hotové“ a živé súčty modulu, ktoré sa
 * pri zmene pretočia. Ukazuje, ako sa rám napojí na Stavbu: `useStavba().dalsiaBezCeny()` a súčty z `useVysledok`.
 * Pri zlúčení s rámom sa tento súbor zmaže.
 */
export function HlavickaStavbyDocasna({ nadtitulok }: { nadtitulok: string }) {
  const { kod, dalsiaBezCeny } = useStavba()
  const vm = useVysledok((v) => v.moduly[kod])
  if (!vm) return null
  return (
    <header data-rise className="mt-8 rounded-3xl bg-card p-5 elev-card @lap:flex @lap:items-center @lap:gap-8 @lap:p-6">
      <div className="flex min-w-0 flex-1 items-center gap-4 @tab:gap-6">
        <span className="relative block size-24 shrink-0 rounded-[20px] bg-(--g-soft) dots-g @tab:size-[132px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- dekoratívna ikona ako v dizajne (rám ju nahradí) */}
          <img
            src={ikonaModulu(1)}
            alt=""
            className="absolute -top-7 left-1/2 h-[128%] w-auto max-w-none -translate-x-1/2 object-contain drop-shadow-[0_14px_14px_rgb(22_26_45/0.18)]"
          />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-(--g-ink)">{nadtitulok}</p>
          <h1
            id="nadpis-modulu"
            className="mt-1 font-display text-[28px] font-extrabold leading-9 tracking-tight @tab:text-[34px] @tab:leading-[42px] @desk:text-[40px] @desk:leading-[48px]"
          >
            Stavba – práca
          </h1>
          {vm.bezCeny > 0 ? (
            <button
              type="button"
              onClick={() => dalsiaBezCeny()}
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-warn-soft px-4 text-sm font-semibold text-warn-ink"
            >
              <span aria-hidden="true" className="size-2 rounded-full bg-warn"></span>
              {textBezCeny(vm.bezCeny)}
              <Icon name="sipkaDole" />
            </button>
          ) : (
            <Badge tone="profit" size="md" as="p" className="mt-3">
              Hotové
            </Badge>
          )}
        </div>
      </div>
      <dl className="mt-5 grid shrink-0 grid-cols-2 gap-x-6 gap-y-3 @tab:grid-cols-3 @lap:mt-0 @lap:w-[380px] @desk:w-[460px]">
        <div className="col-span-2 @tab:col-span-3">
          <dt className="text-[13px] text-ink-2">Predaj bez DPH</dt>
          <Hodnota
            hodnota={vm.predaj.zaokruhlene}
            format={formatEur}
            className="font-display text-[34px] font-extrabold leading-10 tracking-tight num @tab:text-[44px] @tab:leading-[52px]"
          />
        </div>
        <div>
          <dt className="text-xs text-ink-2">Náklad</dt>
          <Hodnota hodnota={vm.naklad.zaokruhlene} format={formatEur} className="text-[15px] font-semibold num" />
        </div>
        <div>
          <dt className="text-xs text-ink-2">Zisk</dt>
          <Hodnota hodnota={vm.zisk.zaokruhlene} format={formatEur} className="text-[15px] font-semibold text-profit num" />
        </div>
        <div>
          <dt className="text-xs text-ink-2">S DPH {prirazkaVPoli(vm.dph.sadzba) + NB + '%'}</dt>
          <Hodnota hodnota={vm.dph.sDph} format={formatEur} className="text-[15px] font-semibold num" />
        </div>
        <div>
          <dt className="text-xs text-ink-2">Prirážka</dt>
          <Hodnota hodnota={vm.prirazka} format={formatPct} className="text-[15px] font-semibold num" />
        </div>
        <div>
          <dt className="text-xs text-ink-2">Marža</dt>
          <Hodnota hodnota={vm.marza} format={formatPct} className="text-[15px] font-semibold num" />
        </div>
      </dl>
    </header>
  )
}
