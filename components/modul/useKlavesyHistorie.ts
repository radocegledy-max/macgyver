'use client'

import { useEffect } from 'react'
import { useObchod } from '@/lib/store/react'

/** Či sa práve upravuje textové pole (Ctrl Z vtedy patrí poľu – Main:1186). */
export function upravujeSaPole(prvok: Element | null): boolean {
  if (prvok instanceof HTMLTextAreaElement) return !prvok.readOnly
  return prvok instanceof HTMLInputElement && !prvok.readOnly && !['range', 'checkbox', 'radio', 'button'].includes(prvok.type)
}

/**
 * Ctrl/Cmd + Z = Späť, Ctrl/Cmd + Shift + Z = Znova (R24) nad obchodom rozpočtu – iba keď sa neupravuje pole
 * (inak natívne späť v poli). Stavba a Výmery zákazky (zmena výmery z obrazovky Výmery ide do tej istej histórie).
 */
export function useKlavesyHistorie(): void {
  const obchod = useObchod()
  useEffect(() => {
    const naKlaves = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || e.key.toLowerCase() !== 'z') return
      if (e.defaultPrevented || upravujeSaPole(document.activeElement)) return
      e.preventDefault()
      if (e.shiftKey) obchod.znova()
      else obchod.spat()
    }
    document.addEventListener('keydown', naKlaves)
    return () => document.removeEventListener('keydown', naKlaves)
  }, [obchod])
}
