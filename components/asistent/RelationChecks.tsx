'use client'

import { cx } from '@/components/ui/cx'
import { useAsistent } from './AsistentKontext'

/** Kruh stavu (Main:1836): ✓ splnené, ! chýba. Tmavý text na jantárovej aj v tmavom režime (rozbor §3.10). */
const ikona = (ok: boolean) =>
  cx('grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold', ok ? 'bg-profit-soft text-profit' : 'bg-warn-soft text-warn-ink')

/**
 * Kontrola súvislostí (Main:804–815): pravidlá v kóde (`lib/ai/suvislosti.ts` – v Stavbe stierkovanie → penetrácia,
 * obklad → špárovanie a silikón, dlažba → nivelácia, sprcha → hydroizolácia; pravidlá ďalších modulov) – fungujú bez AI.
 * „Pridať položku“ pridá chýbajúcu položku bez množstva, MJ a ceny na koniec sekcie (jedna dávka, jedno Späť), sekcia sa
 * otvorí a riadok sa zvýrazní (Main:1710–1717). Chýbajúca položka, ktorá patrí do iného konfigurátora (dvere →
 * osadenie v Stavbe – práca), tlačidlo nemá – tichá poznámka pod textom povie, kam ju doplniť.
 */
export function RelationChecks() {
  const { suvislosti, upravy, pridava, chybaSuvislosti, pridajSuvislost } = useAsistent()
  return (
    <section className="mt-7" aria-labelledby="rz-a3">
      <h3 id="rz-a3" className="text-[13px] font-semibold text-ink-2">
        Kontrola súvislostí
      </h3>
      {suvislosti.length === 0 && <p className="mt-1 text-sm text-ink-2">Žiadne súvislosti na kontrolu.</p>}
      <ul className="mt-2 flex flex-col gap-1">
        {suvislosti.map((s) => (
          <li key={s.pravidlo} data-pravidlo={s.pravidlo} data-ok={s.ok} className="flex min-h-11 items-center gap-3 text-sm">
            <span aria-hidden="true" className={ikona(s.ok)}>
              {s.ok ? '✓' : '!'}
            </span>
            <span className="min-w-0 flex-1">
              {s.text}
              {s.poznamka && <span className="block text-[13px] text-ink-2">{s.poznamka}</span>}
            </span>
            {s.pridat && upravy && (
              <button
                type="button"
                onClick={() => pridajSuvislost(s.pravidlo)}
                disabled={pridava !== null}
                aria-busy={pridava === s.pravidlo || undefined}
                className="h-11 shrink-0 rounded-xl bg-ink px-3.5 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
              >
                Pridať položku
              </button>
            )}
          </li>
        ))}
      </ul>
      <div role="status">
        {chybaSuvislosti && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-medium text-warn-ink">{chybaSuvislosti}</p>}
      </div>
    </section>
  )
}
