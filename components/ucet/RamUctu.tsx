import type { ReactNode } from 'react'
import { ZnakLoga } from '@/components/ram/Logo'
import { PrepinacTemy } from './PrepinacTemy'

/**
 * Rám obrazoviek prihlásenia a nastavenia hesla (mimo rámu aplikácie – neprihlásený nevidí lištu ani navigáciu):
 * biela plocha, vpravo hore tichý prepínač témy (v aplikácii je voľba v ponuke účtu, tu inde nie je) a v strede jeden
 * úzky stĺpec (400 px) so slovom macguyver. Logo tu nie je odkaz – Zákazky by neprihláseného vrátili sem. Stĺpec
 * začína v stálej výške (nie zvislo v strede), aby sa logo pri prechode heslo → kód neposúvalo.
 */
export function RamUctu({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {/* hlavička iba s prepínačom témy – všetok obsah je v orientačných bodoch (axe `region`) */}
      <header className="flex justify-end px-4 pt-3 md:px-6">
        <PrepinacTemy />
      </header>
      <main className="mx-auto w-full max-w-[432px] flex-1 px-4 pb-16 pt-6 md:pt-[8vh]">
        <p className="flex min-h-11 items-center gap-2.5 text-lg font-bold text-ink">
          <ZnakLoga />
          macguyver
        </p>
        <div className="mt-10">{children}</div>
      </main>
    </div>
  )
}
