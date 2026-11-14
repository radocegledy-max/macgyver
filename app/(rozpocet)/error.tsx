'use client'

import { Stranka } from '@/components/ram/Stranka'
import { ChybaAplikacie } from '@/components/shell/ChybaAplikacie'

/**
 * Chyba aplikácie v ráme (Vzhľad B §4.8): neočakávaná chyba obrazovky sa ukáže v obsahu – bočný panel, Hľadať a účet
 * ostávajú. „Skúsiť znova“ obrazovku nanovo vykreslí (`reset`).
 */
export default function ChybaVRame({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Stranka>
      <ChybaAplikacie kod={error.digest} onZnova={reset} />
    </Stranka>
  )
}
