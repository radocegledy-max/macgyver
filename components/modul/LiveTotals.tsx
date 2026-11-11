'use client'

import { useRoll } from '@/lib/anim/useRoll'
import { eur, pct } from '@/lib/kalkulacia/format'
import type { Cislo } from '@/lib/kalkulacia/typy'
import type { SuctyModulu } from '@/lib/pohlady/rozcestnik'

export type LiveTotalsProps = {
  sucty: SuctyModulu
  /** „23 %“ pre „S DPH 23 %“ (sadzba zákazky, R21) */
  sadzbaDph: string
}

/**
 * Živé súčty modulu v hlavičke konfigurátora (Main:396–405): predaj bez DPH, náklad, zisk, s DPH,
 * prirážka, marža – všetko z enginu. Pri zmene sa čísla pretočia a zasvietia farbou skupiny (§6.3).
 */
export function LiveTotals({ sucty, sadzbaDph }: LiveTotalsProps) {
  return (
    <dl className="mt-5 grid shrink-0 grid-cols-2 gap-x-6 gap-y-3 @tab:grid-cols-3 @lap:mt-0 @lap:w-[380px] @desk:w-[460px]">
      <div className="col-span-2 @tab:col-span-3">
        <dt className="text-[13px] text-ink-2">Predaj bez DPH</dt>
        <Hodnota
          hodnota={sucty.predaj}
          formatuj={eur}
          className="font-display text-[34px] font-extrabold leading-10 tracking-tight num @tab:text-[44px] @tab:leading-[52px]"
        />
      </div>
      <Polozka popis="Náklad" hodnota={sucty.naklad} formatuj={eur} />
      <Polozka popis="Zisk" hodnota={sucty.zisk} formatuj={eur} zisk />
      <Polozka popis={`S DPH ${sadzbaDph}`} hodnota={sucty.sDph} formatuj={eur} />
      <Polozka popis="Prirážka" hodnota={sucty.prirazka} formatuj={pct} />
      <Polozka popis="Marža" hodnota={sucty.marza} formatuj={pct} />
    </dl>
  )
}

type Formatuj = (x: Cislo | null) => string

function Polozka({ popis, hodnota, formatuj, zisk = false }: { popis: string; hodnota: Cislo | null; formatuj: Formatuj; zisk?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-ink-2">{popis}</dt>
      <Hodnota hodnota={hodnota} formatuj={formatuj} className={zisk ? 'text-[15px] font-semibold text-profit num' : 'text-[15px] font-semibold num'} />
    </div>
  )
}

function Hodnota({ hodnota, formatuj, className }: { hodnota: Cislo | null; formatuj: Formatuj; className: string }) {
  const ref = useRoll<HTMLElement>(hodnota, formatuj)
  return (
    <dd ref={ref} className={className}>
      {formatuj(hodnota)}
    </dd>
  )
}
