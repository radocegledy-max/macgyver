'use client'

import { Icon } from '@/components/ui/Icon'
import { useTema } from './ThemeProvider'

/**
 * Prepínač témy (Main:51–58). Ikona sa prepína cez CSS (`dark:`), nie cez stav – pri voľbe „podľa systému“
 * server tému nepozná a ikona by po hydratácii blikla. Voľbu uloží `useTema().prepni` do cookie.
 */
export function ThemeToggle() {
  const { tema, prepni } = useTema()
  const tmavy = tema === 'dark'
  return (
    <button
      type="button"
      onClick={prepni}
      aria-label={tmavy ? 'Prepnúť na svetlý režim' : 'Prepnúť na tmavý režim'}
      aria-pressed={tmavy}
      className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card text-ink-2 elev-card"
    >
      <Icon name="mesiac" className="dark:hidden" />
      <Icon name="slnko" className="hidden dark:block" />
    </button>
  )
}
