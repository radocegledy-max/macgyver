import { cx } from '@/components/ui/cx'
import { eur } from '@/lib/kalkulacia/format'
import type { StatistikaZhrnutia } from '@/lib/pohlady/zhrnutie'

/**
 * Štyri štatistiky Zhrnutia (Main:672–680): Spolu bez DPH, DPH {sadzba}, Spolu s DPH, Zisk (zelený)
 * s riadkom pod sumou. Stĺpce 1 → @tab 2 → @desk 4 (kontajner prekrytia).
 */
export function SummaryStats({ statistiky }: { statistiky: readonly StatistikaZhrnutia[] }) {
  return (
    <div className="mt-4 grid grid-cols-1 gap-3 @tab:grid-cols-2 @desk:grid-cols-4">
      {statistiky.map((st) => (
        <div key={st.popis} data-rise data-stat={st.popis} className="rounded-3xl bg-card p-5 elev-card">
          <p className="text-[13px] text-ink-2">{st.popis}</p>
          <p className={cx('mt-1 font-display text-[26px] font-extrabold leading-8 tracking-tight num', st.zisk && 'text-profit')}>{eur(st.hodnota)}</p>
          <p className="mt-1 min-h-4 text-xs text-ink-2 num">{st.pod}</p>
        </div>
      ))}
    </div>
  )
}
