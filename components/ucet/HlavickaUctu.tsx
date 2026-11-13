import { Logo } from '@/components/ram/Logo'
import { PrepinacTemy } from './PrepinacTemy'

/**
 * Hlavička obrazoviek prihlásenia a nastavenia hesla: logo MacGuyver (ako v hornej lište) a prepínač témy. Rám
 * aplikácie (lišta s navigáciou) tu zámerne nie je – neprihlásený ho nemá vidieť.
 */
export function HlavickaUctu() {
  return (
    <header className="flex h-16 items-center justify-between gap-2">
      <Logo />
      <PrepinacTemy />
    </header>
  )
}
