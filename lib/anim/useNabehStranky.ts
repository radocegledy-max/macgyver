'use client'

import { animate, stagger, utils } from 'animejs'
import { ATRIBUT_HYDRATACIE } from '@/lib/hydratacia'
import { useAnime } from './useAnime'

/**
 * Nábeh kariet stránky Výmery / Zákazky (`animPage`, Main:1408–1412): `[data-pcard]` opacity 0 → 1, y 20 → 0,
 * stagger 40 ms, 280 ms `outCubic`. Iba po prechode v aplikácii – pri priamom načítaní URL (počas prvej hydratácie
 * ešte nie je atribút hydratácie) je obsah zo servera hneď viditeľný. Pri obmedzenom pohybe nič.
 */
export function useNabehStranky<T extends HTMLElement = HTMLElement>() {
  return useAnime<T>(({ koren }) => {
    if (!document.documentElement.hasAttribute(ATRIBUT_HYDRATACIE)) return
    const karty = koren.querySelectorAll<HTMLElement>('[data-pcard]')
    if (!karty.length) return
    utils.set(karty, { opacity: 0, y: 20 })
    animate(karty, { opacity: [0, 1], y: [20, 0], delay: stagger(40), duration: 280, ease: 'outCubic' })
  }, [])
}
