'use client'

import { Icon } from '@/components/ui/Icon'
import { nadpisUpozorneni } from '@/lib/asistent/pohlad'
import { useAsistent } from './AsistentKontext'

/**
 * Zoznam upozornení (R30): všetky upozornenia enginu po položkách a upozornenia modulu ako riadky v boxe – každý je
 * tlačidlo, ktoré skočí na riadok položky (prirážku, splátky); pod 768 px najprv zavrie panel.
 */
export function WarningList() {
  const { upozornenia, skocNa } = useAsistent()
  if (upozornenia.length === 0) return null
  return (
    <section className="mt-6" aria-labelledby="rz-a4">
      <h3 id="rz-a4" className="stitok-stlpca text-ink-2">
        {nadpisUpozorneni(upozornenia.length)}
      </h3>
      <ul className="mt-1.5 overflow-hidden rounded-card border border-line">
        {upozornenia.map((u) => (
          <li key={u.kluc} className="border-t border-line-2 first:border-t-0">
            <button
              type="button"
              onClick={() => skocNa(u.ciel)}
              className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors duration-150 hover:bg-vybrany"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold">{u.nazov}</span>
                <span className="block text-[13px] font-semibold text-warn-ink">{u.popis}</span>
              </span>
              <Icon name="chevron" className="shrink-0 text-ink-2" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
