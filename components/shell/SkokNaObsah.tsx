'use client'

import { ID_OBSAHU } from './Obsah'

/**
 * Odkaz „Preskočiť na obsah“ – prvý prvok stránky, viditeľný iba pri focuse z klávesnice.
 * Dizajn ho nemá; vzhľad je biela karta s tieňom ako tlačidlo „Rozcestník“ (Main:367).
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
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2.5 focus:z-[80] focus:flex focus:h-11 focus:items-center focus:rounded-2xl focus:bg-card focus:px-3.5 focus:text-sm focus:font-medium focus:text-ink focus:elev-card"
    >
      Preskočiť na obsah
    </a>
  )
}
