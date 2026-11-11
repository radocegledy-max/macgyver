'use client'

import { useRoll } from '@/lib/anim/useRoll'
import { eur } from '@/lib/kalkulacia/format'
import type { Cislo } from '@/lib/kalkulacia/typy'

export type SumCountUpProps = {
  /** suma zákazky bez DPH z enginu */
  hodnota: Cislo
  /** úvodný nábeh 0 → suma (1 100 ms `outExpo`, Main:1255); bez neho sa iba pretáča pri zmene */
  nabeh: boolean
}

/** Suma zákazky v hero (Main:74): pri prvom zobrazení rozcestníka nabehne z nuly, pri zmene sa pretočí. */
export function SumCountUp({ hodnota, nabeh }: SumCountUpProps) {
  const ref = useRoll<HTMLSpanElement>(hodnota, eur, nabeh ? { nabeh: { od: 0, trvanie: 1100, ease: 'outExpo' } } : {})
  return (
    <span ref={ref} data-rz="hero-sum" className="text-[42px] leading-none num md:text-[60px] xl:text-[82px]">
      {eur(hodnota)}
    </span>
  )
}
