'use client'

import { ChybaAplikacie } from '@/components/shell/ChybaAplikacie'
import { RamMimoAplikacie } from '@/components/shell/RamMimoAplikacie'

/**
 * Chyba aplikácie mimo rámu (prihlásenie, zmena hesla, rám aplikácie sám) vo Vzhľade B: tmavý panel s logom a ten istý
 * obsah ako chyba v ráme (`ChybaAplikacie`).
 */
export default function ChybaMimoRamu({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <RamMimoAplikacie rz="chyba">
      <ChybaAplikacie kod={error.digest} onZnova={reset} />
    </RamMimoAplikacie>
  )
}
