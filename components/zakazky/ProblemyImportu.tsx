import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import type { SkupinaProblemov } from '@/lib/pohlady/zakazky'

const FARBA: Record<SkupinaProblemov['zavaznost'], string> = {
  chyba: 'text-error',
  varovanie: 'text-warn-ink',
  info: 'text-ink-2',
}

/**
 * Problémy importu Excelu pred uložením (nad rámec dizajnu): zoskupené podľa závažnosti a druhu – jeden riadok
 * na druh s počtom, po rozbalení prvé výskyty (hárok!bunka) a „a ďalších N“. Nie stovky riadkov pod sebou.
 */
export function ProblemyImportu({ skupiny }: { skupiny: readonly SkupinaProblemov[] }) {
  if (skupiny.length === 0) {
    return <p className="mt-3 px-1 text-sm text-ink-2">Importér nenašiel žiadne problémy.</p>
  }
  return (
    <div data-rz="problemy-importu" className="mt-3 flex flex-col gap-3">
      {skupiny.map((g) => (
        <section key={g.zavaznost} aria-label={`${g.nazov}: ${g.pocet}`}>
          <h4 className={cx('px-1 text-[13px] font-semibold', FARBA[g.zavaznost])}>
            {g.nazov} <span className="num">({g.pocet})</span>
          </h4>
          <ul className="mt-1 flex flex-col gap-1">
            {g.druhy.map((x) => (
              <li key={x.kod}>
                <details className="group rounded-xl bg-card-2 open:pb-2">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 font-medium">{x.nazov}</span>
                    <span className="shrink-0 text-xs font-semibold text-ink-2 num">{x.pocet}×</span>
                    <Icon name="chevron" size={16} className="shrink-0 text-ink-3 group-open:rotate-90" />
                  </summary>
                  <ul className="px-3 text-xs text-ink-2">
                    {x.priklady.map((p, i) => (
                      <li key={i} className="py-0.5">
                        {p}
                      </li>
                    ))}
                    {x.dalsie > 0 && <li className="py-0.5 text-ink-3">a ďalších {x.dalsie}</li>}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
