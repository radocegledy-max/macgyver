'use client'

import { useTema } from '@/components/shell/ThemeProvider'

/** Prepínač svetlý ↔ tmavý režim na obrazovkách prihlásenia (v aplikácii je voľba v ponuke účtu). */
export function PrepinacTemy() {
  const { tema, prepni } = useTema()
  const tmava = tema === 'dark'
  return (
    <button
      type="button"
      onClick={prepni}
      aria-label={tmava ? 'Prepnúť na svetlý režim' : 'Prepnúť na tmavý režim'}
      aria-pressed={tmava}
      className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
    >
      {tmava ? (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
        </svg>
      )}
    </button>
  )
}
