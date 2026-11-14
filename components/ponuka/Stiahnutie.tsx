'use client'

import { useCallback, type MouseEvent, type ReactNode } from 'react'
import { useObchod } from '@/lib/store/react'

/**
 * Stiahnutie súboru (PDF, XLSX) z uloženého stavu: server kreslí z databázy – pri rozpracovaných zmenách sa najprv
 * počká na uloženie, až potom sa súbor stiahne (inak by v ňom posledná zmena chýbala).
 */
export function useStiahnutie(): (href: string) => Promise<void> {
  const obchod = useObchod()
  return useCallback(
    async (href: string) => {
      try {
        if (obchod.stav().ukladanie.cakajuce > 0) await obchod.cakajNaUlozenie()
      } finally {
        window.location.assign(href)
      }
    },
    [obchod],
  )
}

/** Odkaz na stiahnutie vo vzhľade tlačidla (`className`); bez JavaScriptu obyčajný odkaz. */
export function OdkazStiahnutia({ href, children, className, ...rest }: { href: string; children: ReactNode; className: string; 'aria-label'?: string; 'data-rz'?: string }) {
  const obchod = useObchod()
  const stiahni = useStiahnutie()
  const naKlik = (e: MouseEvent<HTMLAnchorElement>) => {
    if (obchod.stav().ukladanie.cakajuce === 0) return
    e.preventDefault()
    void stiahni(href)
  }
  return (
    <a href={href} onClick={naKlik} className={className} {...rest}>
      {children}
    </a>
  )
}
