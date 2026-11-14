'use client'

import { useTema } from '@/components/shell/ThemeProvider'
import { Icon } from '@/components/ui/Icon'

/**
 * Prepínač svetlý ↔ tmavý režim na obrazovkách prihlásenia a nastavenia hesla (v aplikácii je voľba v ponuke účtu).
 * Tiché štvorcové tlačidlo 44 px; voľba sa uloží ako v aplikácii (cookie témy).
 */
export function PrepinacTemy() {
  const { tema, prepni } = useTema()
  const tmava = tema === 'dark'
  return (
    <button
      type="button"
      onClick={prepni}
      aria-label={tmava ? 'Prepnúť na svetlý režim' : 'Prepnúť na tmavý režim'}
      className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
    >
      <Icon name={tmava ? 'slnko' : 'mesiac'} />
    </button>
  )
}
