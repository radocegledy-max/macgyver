'use client'

import { ID_OBSAHU } from './Obsah'

/**
 * Odkaz „Preskočiť na obsah“ – prvý prvok stránky, viditeľný iba pri focuse z klávesnice (biela plocha s rámikom).
 */
export function SkokNaObsah() {
  return (
    <a
      href={`#${ID_OBSAHU}`}
      onClick={(e) => {
        const ciel = document.getElementById(ID_OBSAHU)
        if (!ciel) return
        e.preventDefault()
        ciel.focus()
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2.5 focus:z-[80] focus:flex focus:h-11 focus:items-center focus:rounded-xl focus:bg-card focus:px-3.5 focus:text-sm focus:font-semibold focus:text-ink focus:ramik-pola"
    >
      Preskočiť na obsah
    </a>
  )
}
