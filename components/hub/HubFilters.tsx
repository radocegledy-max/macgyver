import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import { FILTRE, type FilterRozcestnika, type PoctyFiltrov } from '@/lib/pohlady/rozcestnik'

export type HubFiltersProps = {
  filter: FilterRozcestnika
  pocty: PoctyFiltrov
  dopyt: string
  onFilter: (filter: FilterRozcestnika) => void
  onDopyt: (dopyt: string) => void
}

/** Filtre s počtami a hľadanie konfigurátora (Main:139–150, logika §5.7). */
export function HubFilters({ filter, pocty, dopyt, onFilter, onDopyt }: HubFiltersProps) {
  return (
    <section className="mx-auto mt-10 flex max-w-[1400px] flex-wrap items-center gap-3 px-4 md:px-6 xl:px-10">
      <div role="group" aria-label="Filter konfigurátorov" className="flex flex-wrap gap-1 rounded-2xl bg-card p-1 elev-card">
        {FILTRE.map((f) => {
          const zap = filter === f.kluc
          return (
            <button
              key={f.kluc}
              type="button"
              onClick={() => onFilter(f.kluc)}
              aria-pressed={zap}
              className={cx('flex h-11 items-center rounded-xl px-3.5 text-sm font-medium', zap ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2')}
            >
              {f.nazov}
              {/* opacity-80 namiesto 75 z dizajnu: pri 75 % má počet na bielej kontrast 4,27 : 1 (< AA 4,5 : 1) */}
              <span className="ml-1.5 text-xs font-semibold opacity-80 num">{pocty[f.kluc]}</span>
            </button>
          )
        })}
      </div>
      <label className="relative ml-auto block w-full md:w-72">
        <span className="sr-only">Hľadať konfigurátor</span>
        <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={dopyt}
          onChange={(e) => onDopyt(e.target.value)}
          placeholder="Hľadať konfigurátor"
          className="h-11 w-full rounded-2xl bg-card pl-11 pr-3 text-sm elev-card"
        />
      </label>
    </section>
  )
}
