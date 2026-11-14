import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TABULKA } from '@/components/ui/Tabulka'
import type { SkupinaProblemov } from '@/lib/pohlady/zakazky'

const FARBA: Record<SkupinaProblemov['zavaznost'], string> = {
  chyba: 'text-error',
  varovanie: 'text-warn-ink',
  info: 'text-ink-2',
}

/** Bodka závažnosti pred názvom skupiny. */
const BODKA: Record<SkupinaProblemov['zavaznost'], string> = {
  chyba: 'bg-error',
  varovanie: 'bg-warn',
  info: 'bg-ramik-2',
}

/**
 * Problémy importu Excelu pred uložením (dialóg Nová zákazka → Z Excelu): zoskupené podľa závažnosti (štítok skupiny
 * s bodkou) a druhu – v boxe jeden riadok na druh s počtom, po rozbalení prvé výskyty (hárok!bunka) a „a ďalších N“.
 * Nie stovky riadkov pod sebou.
 */
export function ProblemyImportu({ skupiny }: { skupiny: readonly SkupinaProblemov[] }) {
  if (skupiny.length === 0) {
    return <p className="mt-2 text-sm font-medium text-ink-2">Importér nenašiel žiadne problémy.</p>
  }
  return (
    <div data-rz="problemy-importu" className="mt-3 flex flex-col gap-3">
      {skupiny.map((g) => (
        <section key={g.zavaznost} aria-label={`${g.nazov}: ${g.pocet}`}>
          <h4 className={cx('stitok-stlpca flex items-center gap-2 px-1', FARBA[g.zavaznost])}>
            <span aria-hidden="true" className={cx('size-2 rounded-full', BODKA[g.zavaznost])} />
            {g.nazov} <span className="num">({g.pocet})</span>
          </h4>
          <ul className={cx(TABULKA.box, 'mt-1.5')}>
            {g.druhy.map((x) => (
              <li key={x.kod} className={TABULKA.riadok}>
                <details className="group open:pb-2">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm transition-colors duration-150 hover:bg-pas [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 font-semibold">{x.nazov}</span>
                    <span className="shrink-0 text-[13px] font-bold text-ink-2 num">{x.pocet}×</span>
                    <Icon name="chevron" size={16} className="shrink-0 text-ink-2 transition-transform duration-200 group-open:rotate-90" />
                  </summary>
                  <ul className="px-4 text-[13px] font-medium text-ink-2">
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
