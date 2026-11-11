'use client'

import { useTema } from '@/components/shell/ThemeProvider'
import type { VolbaTemy } from '@/lib/tema'

// DOČASNÉ: iba na overenie témy na ukážkovej stránke. Skutočný ThemeToggle patrí do components/shell (TopBar).

const VOLBY: { volba: VolbaTemy; text: string }[] = [
  { volba: 'light', text: 'Svetlý' },
  { volba: 'dark', text: 'Tmavý' },
  { volba: 'system', text: 'Podľa systému' },
]

// rovnaké triedy ako filtre rozcestníka (Main:1502)
const trieda = (zapnute: boolean) =>
  'flex h-11 items-center rounded-xl px-3.5 text-sm font-medium ' +
  (zapnute ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2')

export function PrepinacTemy() {
  const { tema, volba, nastav } = useTema()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="group" aria-label="Téma" className="flex flex-wrap gap-1 rounded-2xl bg-card p-1 elev-card">
        {VOLBY.map((v) => (
          <button key={v.volba} type="button" aria-pressed={volba === v.volba} className={trieda(volba === v.volba)} onClick={() => nastav(v.volba)}>
            {v.text}
          </button>
        ))}
      </div>
      <p className="text-[13px] text-ink-2" aria-live="polite">
        Teraz: <span className="font-semibold text-ink">{tema === 'dark' ? 'tmavý' : 'svetlý'} režim</span>
      </p>
    </div>
  )
}
