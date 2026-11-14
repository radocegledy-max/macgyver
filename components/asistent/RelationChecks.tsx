'use client'

import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { useAsistent } from './AsistentKontext'

/** Kruh stavu (Main:1836): ✓ splnené, ! chýba. Tmavý text na jantárovej aj v tmavom režime (rozbor §3.10). */
const ikona = (ok: boolean) =>
  cx('grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold', ok ? 'bg-profit-soft text-profit' : 'bg-warn-soft text-warn-ink')

/**
 * Kontrola súvislostí (Main:804–815): pravidlá v kóde (`lib/ai/suvislosti.ts` – v Stavbe stierkovanie → penetrácia,
 * obklad → špárovanie a silikón, dlažba → nivelácia, sprcha → hydroizolácia; pravidlá ďalších modulov) – fungujú bez AI.
 * „Pridať položku“ pridá chýbajúcu položku bez množstva, MJ a ceny na koniec sekcie (jedna dávka, jedno Späť), sekcia sa
 * otvorí a riadok sa zvýrazní (Main:1710–1717). Chýbajúca položka, ktorá patrí do iného konfigurátora (dvere →
 * osadenie v Stavbe – práca), tlačidlo nemá – tichá poznámka pod textom povie, kam ju doplniť.
 */
export function RelationChecks() {
  const { suvislosti, upravy, pridava, chybaSuvislosti, pridajSuvislost } = useAsistent()
  // bez pravidiel pre konfigurátor sa časť neukáže (pokojný panel)
  if (suvislosti.length === 0 && !chybaSuvislosti) return null
  return (
    <section className="mt-6" aria-labelledby="rz-a3">
      <h3 id="rz-a3" className="stitok-stlpca text-ink-2">
        Kontrola súvislostí
      </h3>
      <ul className={cx('mt-1.5', suvislosti.length > 0 && 'overflow-hidden rounded-card border border-line')}>
        {suvislosti.map((s) => (
          <li key={s.pravidlo} data-pravidlo={s.pravidlo} data-ok={s.ok} className="flex min-h-12 items-center gap-3 border-t border-line-2 px-3.5 py-1.5 text-[14px] first:border-t-0">
            <span aria-hidden="true" className={ikona(s.ok)}>
              {s.ok ? '✓' : '!'}
            </span>
            <span className="min-w-0 flex-1">
              {s.text}
              {s.poznamka && <span className="block text-[13px] text-ink-2">{s.poznamka}</span>}
            </span>
            {s.pridat && upravy && (
              <Button variant="secondary" size="sm" onClick={() => pridajSuvislost(s.pravidlo)} disabled={pridava !== null} aria-busy={pridava === s.pravidlo || undefined} className="shrink-0">
                Pridať položku
              </Button>
            )}
          </li>
        ))}
      </ul>
      <div role="status">
        {chybaSuvislosti && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn-ink">{chybaSuvislosti}</p>}
      </div>
    </section>
  )
}
