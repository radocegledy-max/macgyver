import type { ReactNode } from 'react'
import { TextLoga } from '@/components/ram/Logo'
import { PrepinacTemy } from './PrepinacTemy'

/**
 * Rám obrazoviek prihlásenia, dvojstupňového overenia a nastavenia hesla (Vzhľad B §4.8, mimo rámu aplikácie –
 * neprihlásený nevidí panel ani navigáciu): vľavo tmavý panel (farby bočného panela) s logom a jednou vetou
 * o systéme, vpravo formulár v úzkom stĺpci (400 px) a vpravo hore tichý prepínač témy (v aplikácii je voľba
 * v ponuke účtu). Pod 1 024 px iba formulár s logom nad ním. Logo nie je odkaz – Zákazky by neprihláseného vrátili sem.
 * Stĺpec začína v stálej výške (nie zvislo v strede), aby sa formulár pri prechode heslo → kód neposúval.
 */
export function RamUctu({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-bg">
      {/* tmavý panel – dekorácia s názvom systému; všetok obsah stránky je v orientačných bodoch (axe `region`) */}
      <aside aria-label="MacGyver" className="hidden w-[min(44%,560px)] shrink-0 flex-col justify-between bg-panel px-12 py-10 text-panel-ink lg:flex">
        <TextLoga tmave podtitul />
        <p className="max-w-sm pb-[14vh] text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] text-white">Rozpočty a ponuky rekonštrukcií – od výmer po PDF.</p>
        <div aria-hidden="true" className="flex items-center gap-2 text-xs font-semibold text-panel-ink-2">
          <span className="size-2 rounded-full bg-[#F6B4C0]" />
          <span className="size-2 rounded-full bg-[#8496CC]" />
          <span>SPRÁVCOVIA · RSNET s.r.o.</span>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* hlavička iba s prepínačom témy */}
        <header className="flex justify-end px-4 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-6">
          <PrepinacTemy />
        </header>
        <main className="mx-auto w-full max-w-[432px] flex-1 px-4 pb-16 pt-4 md:pt-[8vh]">
          <TextLoga className="min-h-11 lg:hidden" />
          <div className="mt-8 lg:mt-0">{children}</div>
        </main>
      </div>
    </div>
  )
}
