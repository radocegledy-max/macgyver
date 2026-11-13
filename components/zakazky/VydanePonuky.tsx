import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { eur } from '@/lib/kalkulacia/format'
import type { VydanaPonuka } from '@/lib/pohlady/evidencia'
import { adresaPdfVerzie } from '@/lib/pohlady/ponuka'

/** stĺpce tabuľky, keď má zoznam aspoň 32 rem (detail zákazky); v úzkom stĺpci (obrazovka Ponuka, mobil) pod sebou */
const STLPCE = '@lg:grid-cols-[minmax(0,1fr)_112px_112px_76px]'

/**
 * Vydané ponuky zákazky (Koncept 2 §5) = odoslané (uzamknuté) verzie: verzia a číslo ponuky, kedy a kto ju odoslal,
 * suma bez DPH a s DPH a PDF presne tej verzie. Riadky v štýle tabuľky modulov Zhrnutia; rozloženie podľa šírky
 * vlastného kontajnera (container query), nie okna – v úzkom stĺpci obrazovky Ponuka aj pri 390 px pod sebou.
 * Používa ju detail zákazky aj obrazovka Ponuka.
 */
export function VydanePonuky({ ponuky, prazdne }: { ponuky: readonly VydanaPonuka[]; prazdne: string }) {
  if (ponuky.length === 0) return <p className="mt-2 text-sm text-ink-2">{prazdne}</p>
  return (
    <div className="@container">
      <div aria-hidden="true" className={`mt-2 hidden gap-x-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 @lg:grid ${STLPCE}`}>
        <span>Verzia</span>
        <span className="text-right">Bez DPH</span>
        <span className="text-right">S DPH</span>
        <span />
      </div>
      <ul className="mt-2 @lg:mt-0" aria-label="Vydané ponuky">
        {ponuky.map((p) => (
          <li
            key={p.verziaId}
            data-vydana={p.cislo}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-line py-2 last:border-b-0 ${STLPCE}`}
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {p.nazov}
                {p.cisloPonuky && <span className="font-normal text-ink-2"> · ponuka {p.cisloPonuky}</span>}
              </span>
              <span className="block text-xs text-ink-2">
                odoslaná {p.odoslana}
                {p.kto ? ` · ${p.kto}` : ''}
              </span>
            </span>
            <a
              href={adresaPdfVerzie(p.verziaId)}
              aria-label={`PDF ponuky – ${p.nazov}`}
              className={buttonClass({ variant: 'link', size: 'tight', className: 'col-start-2 row-start-1 justify-self-end @lg:col-start-4' })}
            >
              <Icon name="sipkaDole" size={14} strokeWidth={2.4} />
              PDF
            </a>
            <span className="col-span-2 row-start-2 flex gap-4 text-[13px] text-ink-2 @lg:contents">
              <span className="@lg:col-start-2 @lg:row-start-1 @lg:text-right">
                <span className="@lg:hidden">Bez DPH </span>
                <span className="font-semibold text-ink num">{eur(p.bezDph)}</span>
              </span>
              <span className="@lg:col-start-3 @lg:row-start-1 @lg:text-right">
                <span className="@lg:hidden">S DPH </span>
                <span className="font-semibold text-ink num">{eur(p.sDph)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
