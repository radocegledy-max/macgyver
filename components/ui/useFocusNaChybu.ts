'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Po neúspešnom odoslaní formulára dá focus prvému poľu s chybou (`aria-invalid="true"`) vnútri `obal`. Focus sa
 * presúva iba po odoslaní (`poOdoslani()`), nie pri oprave jednej chyby, kým iné ešte ostávajú – inak by focus
 * odskočil z poľa, do ktorého práve píšete.
 *
 * ```tsx
 * const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
 * if (!v.success) { setChyby(chybyPoli(v.error)); poOdoslani() }
 * <div ref={obal}>…polia…</div>
 * ```
 */
export function useFocusNaChybu<T extends HTMLElement>() {
  const obal = useRef<T>(null)
  const [pokus, setPokus] = useState(0)
  useEffect(() => {
    if (pokus > 0) obal.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [pokus])
  return { obal, poOdoslani: () => setPokus((p) => p + 1) }
}
