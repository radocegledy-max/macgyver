import { Icon } from '@/components/ui/Icon'
import { OBVOD_KRUHU, posunKruhu, type PohladDlazdice } from '@/lib/pohlady/rozcestnik'

export type TodoCardProps = {
  /** moduly s upozornením v poradí čísel */
  polozky: readonly PohladDlazdice[]
  bezUpozorneni: number
  spolu: number
  onOtvor: (dlazdica: PohladDlazdice) => void
}

/**
 * Karta „Zostáva doriešiť“ (Main:110–137): kruh podielu konfigurátorov bez upozornení a zoznam modulov
 * s upozornením. Klik otvorí modul (zo zdieľaného prechodu z jeho dlaždice). Kruh pri nástupe narastie (§6.1).
 */
export function TodoCard({ polozky, bezUpozorneni, spolu, onOtvor }: TodoCardProps) {
  return (
    <section className="mx-auto mt-6 max-w-[1400px] px-4 md:px-6 xl:px-10" aria-labelledby="rz-todo">
      <div data-rz="todo" className="rounded-3xl bg-card p-5 elev-card xl:flex xl:items-center xl:gap-8 xl:p-6">
        <div className="flex shrink-0 items-center gap-4">
          <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`${bezUpozorneni} z ${spolu} konfigurátorov bez upozornení`} className="shrink-0 -rotate-90">
            <circle cx="38" cy="38" r="30" fill="none" strokeWidth="9" className="stroke-card-2" />
            <circle
              data-rz="ring"
              cx="38"
              cy="38"
              r="30"
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={OBVOD_KRUHU}
              strokeDashoffset={posunKruhu(bezUpozorneni, spolu)}
              className="stroke-profit"
            />
          </svg>
          <div>
            <h2 id="rz-todo" className="font-display text-xl font-bold tracking-tight">
              Zostáva doriešiť
            </h2>
            <p className="text-sm text-ink-2">
              <span className="font-semibold text-ink num">
                {bezUpozorneni} z {spolu}
              </span>{' '}
              bez upozornení
            </p>
          </div>
        </div>
        <ul className="mt-4 grid flex-1 gap-2 md:grid-cols-2 xl:mt-0 xl:grid-cols-4">
          {polozky.map((d) => (
            // min-w-0: dlhý názov (napr. modul 9) sa skráti, inak by jednostĺpcová mriežka pod 768 px pretiekla
            <li key={d.cislo} className="min-w-0">
              <button
                type="button"
                data-g={d.skupina}
                onClick={() => onOtvor(d)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card-2 px-3 py-2 text-left"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-(--g-ink) text-sm font-bold text-card num">{d.cislo}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{d.nazov}</span>
                  <span className="block truncate text-[13px] font-medium text-warn-ink">{d.stavDlhy}</span>
                </span>
                <Icon name="sipkaVpravo" className="shrink-0 text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
