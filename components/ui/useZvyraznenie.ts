'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'
import { jeObmedzenyPohyb } from '@/lib/anim/pohyb'

/** Ako dlho dozneje zvýraznenie zmeny (rozhodnutie 7 – výnimka z „prechod farby do 150 ms“). */
export const TRVANIE_ZVYRAZNENIA_MS = 700

/** Farba plochy zvýraznenia z tokenu (svetlý aj tmavý režim). */
function farbaZvyraznenia(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--color-zvyraznenie').trim() || 'transparent'
}

/**
 * Tiché zvýraznenie zmeny (docs/KONFIGURATOR-DYNAMICKY.md §6.2, rozhodnutie 7): keď sa hodnota prvku zmení činom
 * používateľa (suma výskytu, dlaždice, kroku a modulu, riadok rozpočtu naživo, rozpis miestností), prvok okamžite
 * dostane plochu `--color-zvyraznenie`, ktorá dozneje do 700 ms. Text, rozmer ani poloha sa nemenia (Web Animations
 * iba na `background-color` – žiadna trieda ani CSS animácia).
 *
 * Nezvýrazní sa: pri prvom vykreslení (`priPripojeni` = nový riadok rozpočtu sa zvýrazní aj pri pripojení), keď sa
 * zmenila identita (`kluc` – iný výskyt v tom istom prvku), na prvku, v ktorom je focus (pole, do ktorého sa píše),
 * a pri `prefers-reduced-motion`.
 *
 * ```tsx
 * const ref = useZvyraznenie<HTMLSpanElement>(`vy:${id}`, suma)
 * <span ref={ref}>{suma}</span>
 * ```
 */
export function useZvyraznenie<T extends HTMLElement>(
  kluc: string,
  hodnota: string,
  { priPripojeni = false }: { priPripojeni?: boolean | (() => boolean) } = {},
): RefObject<T | null> {
  const ref = useRef<T | null>(null)
  const posledne = useRef<{ kluc: string; hodnota: string } | null>(null)
  useLayoutEffect(() => {
    const pred = posledne.current
    posledne.current = { kluc, hodnota }
    const el = ref.current
    const zmena = pred === null ? (typeof priPripojeni === 'function' ? priPripojeni() : priPripojeni) : pred.kluc === kluc && pred.hodnota !== hodnota
    if (!zmena || !el || jeObmedzenyPohyb() || el.contains(document.activeElement) || typeof el.animate !== 'function') return
    el.animate([{ backgroundColor: farbaZvyraznenia() }, { backgroundColor: 'transparent' }], { duration: TRVANIE_ZVYRAZNENIA_MS, easing: 'ease-out' })
  }, [kluc, hodnota, priPripojeni])
  return ref
}
