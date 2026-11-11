'use client'

/**
 * Hover a focus dlaždice (Main:1218–1246, §6.1): naklopenie za kurzorom cez `createAnimatable` (jedna
 * inštancia na dlaždicu), ikona vystúpi (translateZ 44, scale 1,1), plocha sa zväčší (1,04), číslo sa
 * zafarbí farbou skupiny; pri odchode sa všetko vráti pružinou. Zároveň zvýrazní skupinu v 3D makete.
 * Pri `prefers-reduced-motion` sa nič neanimuje (zvýraznenie v 3D tiež nie – scéna vtedy nebeží).
 */
import { animate, createAnimatable, spring, type AnimatableProperty } from 'animejs'
import { useRef, type MouseEvent } from 'react'
import { useAnime } from '@/lib/anim/useAnime'
import type { Skupina } from '@/lib/moduly'

/** Naklopenie dlaždice: animovateľné rotateX a rotateY (createAnimatable). */
type Naklopenie = { rotateX: AnimatableProperty; rotateY: AnimatableProperty }

function premenna(el: Element, meno: string): string {
  return getComputedStyle(el).getPropertyValue(meno).trim()
}

export type MoznostiNaklopenia = {
  skupina: Skupina
  /** číslo sa pri hoveri zafarbí farbou skupiny (dlaždica Zhrnutie nie) */
  farbaCisla: boolean
  onZvyrazni: (skupina: Skupina | null) => void
  /** pri prvom hoveri alebo focuse (napr. predbežné načítanie trasy) */
  onZaujem?: () => void
}

export function useNaklopenie<T extends HTMLElement>({ skupina, farbaCisla, onZvyrazni, onZaujem }: MoznostiNaklopenia) {
  const naklopenie = useRef<Naklopenie | null>(null)
  const { ref, spusti } = useAnime<T>(() => {
    // nový scope (pripojenie, zmena obmedzeného pohybu) = nová inštancia naklopenia
    naklopenie.current = null
  }, [])

  const vstup = () => {
    onZaujem?.()
    onZvyrazni(skupina)
    spusti(({ koren }) => {
      const ikona = koren.querySelector('[data-icon]')
      const plocha = koren.querySelector('[data-plate]')
      const cislo = koren.querySelector('[data-num]')
      if (ikona) animate(ikona, { translateZ: 44, scale: 1.1, duration: 240, ease: 'outCubic' })
      if (plocha) animate(plocha, { scale: 1.04, duration: 240, ease: 'outCubic' })
      if (cislo && farbaCisla) animate(cislo, { color: premenna(koren, '--g-ink'), duration: 200, ease: 'outCubic' })
    })
  }

  const pohyb = (e: MouseEvent<T>) => {
    const x = e.clientX
    const y = e.clientY
    spusti(({ koren }) => {
      const naklon = koren.querySelector('[data-tilt]')
      if (!naklon) return
      const r = koren.getBoundingClientRect()
      const px = (x - r.left) / r.width - 0.5
      const py = (y - r.top) / r.height - 0.5
      naklopenie.current ??= createAnimatable(naklon, { rotateX: 140, rotateY: 140, ease: 'out(3)' }) as unknown as Naklopenie
      naklopenie.current.rotateY(px * 13)
      naklopenie.current.rotateX(-py * 11)
    })
  }

  const odchod = () => {
    onZvyrazni(null)
    spusti(({ koren }) => {
      const ikona = koren.querySelector('[data-icon]')
      const plocha = koren.querySelector('[data-plate]')
      const cislo = koren.querySelector<HTMLElement>('[data-num]')
      const pruzina = spring({ bounce: 0.5, duration: 480 })
      naklopenie.current?.rotateX(0, 480, pruzina)
      naklopenie.current?.rotateY(0, 480, pruzina)
      if (ikona) animate(ikona, { translateZ: 0, scale: 1, ease: pruzina })
      if (plocha) animate(plocha, { scale: 1, ease: pruzina })
      if (cislo && farbaCisla) {
        animate(cislo, {
          color: premenna(document.documentElement, '--color-ink-3'),
          duration: 220,
          ease: 'outCubic',
          onComplete: () => {
            cislo.style.color = ''
          },
        })
      }
    })
  }

  return { ref, onMouseEnter: vstup, onFocus: vstup, onMouseMove: pohyb, onMouseLeave: odchod, onBlur: odchod }
}
