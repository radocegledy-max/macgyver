import { eur, pct } from '@/lib/kalkulacia/format'
import { popisPasu } from '@/lib/pohlady/rozcestnik'
import { POLOMER_PRSTENCA, type SegmentPrstenca } from '@/lib/pohlady/zhrnutie'

export type GroupDonutProps = {
  skupiny: readonly SegmentPrstenca[]
  /** suma zákazky bez DPH v strede prstenca */
  bezDph: string
}

/**
 * Podiely skupín (Main:682–703): prstenec SVG 120 × 120 (r 46, hrúbka 15) so segmentom každej skupiny
 * (`data-donut` = dĺžka oblúka pre animáciu nábehu), v strede „Spolu bez DPH“ a pod ním legenda.
 */
export function GroupDonut({ skupiny, bezDph }: GroupDonutProps) {
  return (
    <section data-rise className="self-start rounded-3xl bg-card p-5 elev-card" aria-labelledby="rz-z1">
      <h2 id="rz-z1" className="font-display text-lg font-bold tracking-tight">
        Podiely skupín
      </h2>
      <div className="relative mx-auto mt-4 size-56">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" role="img" aria-label={popisPasu(skupiny)}>
          <circle cx="60" cy="60" r={POLOMER_PRSTENCA} fill="none" strokeWidth="15" className="stroke-card-2" />
          {skupiny.map((g) => (
            <circle
              key={g.kluc}
              data-donut={g.dlzka}
              data-g={g.kluc}
              cx="60"
              cy="60"
              r={POLOMER_PRSTENCA}
              fill="none"
              strokeWidth="15"
              strokeDasharray={g.dash}
              strokeDashoffset={g.posun}
              className="stroke-(--g)"
            />
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xs text-ink-2">Spolu bez DPH</p>
            <p className="font-display text-[19px] font-extrabold tracking-tight num">{eur(bezDph)}</p>
          </div>
        </div>
      </div>
      <ul className="mt-5 flex flex-col gap-2">
        {skupiny.map((g) => (
          <li key={g.kluc} data-g={g.kluc} className="flex items-baseline gap-2 text-[13px]">
            <span aria-hidden="true" className="size-2.5 shrink-0 translate-y-px rounded-[4px] bg-(--g)" />
            <span className="min-w-0 truncate text-ink-2">{g.nazov}</span>
            <span className="ml-auto shrink-0 font-semibold num">{eur(g.predaj)}</span>
            <span className="w-12 shrink-0 text-right text-ink-2 num">{pct(g.podiel)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
