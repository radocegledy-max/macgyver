'use client'

import { Icon } from '@/components/ui/Icon'
import { nadpisUpozorneni } from '@/lib/asistent/pohlad'
import { useAsistent } from './AsistentKontext'

/**
 * Zoznam upozornení (Main:817–829, R30): všetky upozornenia enginu po položkách a upozornenia modulu, každé
 * ako tlačidlo, ktoré skočí na riadok (prirážku, splátky); pod 768 px najprv zavrie panel (Main:1838).
 */
export function WarningList() {
  const { upozornenia, skocNa } = useAsistent()
  return (
    <section className="mt-7" aria-labelledby="rz-a4">
      <h3 id="rz-a4" className="text-[13px] font-semibold text-ink-2">
        {nadpisUpozorneni(upozornenia.length)}
      </h3>
      {upozornenia.length === 0 && <p className="mt-1 text-sm text-ink-2">Žiadne upozornenia.</p>}
      <ul className="mt-2 flex flex-col gap-1">
        {upozornenia.map((u) => (
          <li key={u.kluc}>
            <button
              type="button"
              onClick={() => skocNa(u.ciel)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-card-2"
            >
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warn" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{u.nazov}</span>
                <span className="block text-[13px] text-warn-ink">{u.popis}</span>
              </span>
              <Icon name="sipkaVpravo" className="shrink-0 text-ink-3" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
