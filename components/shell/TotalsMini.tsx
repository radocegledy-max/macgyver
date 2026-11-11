'use client'

import { useRoll } from '@/lib/anim/useRoll'
import { eur } from '@/lib/kalkulacia/format'
import { useUdajeShellu } from './ShellProvider'

/**
 * Mini súčty v hornej lište – iba od 1 360 px (Main:40–44). Pri zmene sa pretočia (`useRoll`, 280 ms)
 * a zasvietia farbou Stavby.
 */
export function TotalsMini() {
  const { sumy } = useUdajeShellu()
  if (!sumy) return null
  return (
    <dl className="ml-auto hidden items-center gap-4 min-[1360px]:flex">
      <Suma popis="bez DPH" hodnota={sumy.bezDph} />
      <Suma popis="s DPH" hodnota={sumy.sDph} />
      <Suma popis="zisk" hodnota={sumy.zisk} zisk />
    </dl>
  )
}

function Suma({ popis, hodnota, zisk = false }: { popis: string; hodnota: string; zisk?: boolean }) {
  const ref = useRoll<HTMLElement>(hodnota, eur)
  return (
    <div className="text-right">
      <dt className="text-[11px] font-medium leading-4 text-ink-3">{popis}</dt>
      <dd ref={ref} className={zisk ? 'text-sm font-semibold leading-5 text-profit num' : 'text-sm font-semibold leading-5 num'}>
        {eur(hodnota)}
      </dd>
    </div>
  )
}
