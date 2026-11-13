'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

/**
 * Po prechode na inú obrazovku v aplikácii (klik na Ďalej, krok v páse, založenie zákazky) dá focus nadpisu obrazovky
 * (`main h1`), ak ho žiadna obrazovka nepresunula sama a ostal na `body` – používateľ klávesnice a čítačky tak
 * pokračuje od otázky novej obrazovky, nie od začiatku stránky. Pri prvom načítaní stránky nič nerobí (prvý Tab
 * patrí odkazu „Preskočiť na obsah“). Nadpis dostane `tabindex="-1"` (programový focus bez zastávky Tabu).
 */
export function FocusPoPrechode() {
  const cesta = usePathname()
  const prvy = useRef(true)
  useEffect(() => {
    if (prvy.current) {
      prvy.current = false
      return
    }
    const ramec = requestAnimationFrame(() => {
      const aktivny = document.activeElement
      if (aktivny && aktivny !== document.body) return
      const nadpis = document.querySelector<HTMLElement>('main h1')
      if (!nadpis) return
      if (!nadpis.hasAttribute('tabindex')) nadpis.setAttribute('tabindex', '-1')
      nadpis.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(ramec)
  }, [cesta])
  return null
}
