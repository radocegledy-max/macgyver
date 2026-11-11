import Link from 'next/link'
import { PrepinacTemy } from './PrepinacTemy'

/**
 * Hlavička obrazoviek prihlásenia a účtu: logo (ako TopBar v Main.dc.html) a prepínač témy.
 * Shell aplikácie (TopBar s navigáciou) tu zámerne nie je – neprihlásený ho nemá vidieť.
 */
export function HlavickaUctu() {
  return (
    <header className="flex h-16 items-center justify-between gap-2">
      <Link href="/" aria-label="rozpočet – späť na rozcestník" className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl pr-2">
        <span aria-hidden="true" className="grid grid-cols-2 gap-[3px]">
          <span className="size-[9px] rounded-[3px] bg-stavba" />
          <span className="size-[9px] rounded-[3px] bg-povrchy" />
          <span className="size-[9px] rounded-[3px] bg-interier" />
          <span className="size-[9px] rounded-[3px] bg-rezia" />
        </span>
        <span className="font-display text-[19px] font-bold tracking-tight text-ink">rozpočet</span>
      </Link>
      <PrepinacTemy />
    </header>
  )
}
