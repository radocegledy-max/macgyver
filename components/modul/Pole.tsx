'use client'

import { useLayoutEffect, useRef, useState, type ComponentProps, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { cx } from '@/components/ui/cx'

type Spolocne = {
  /** kľúč bunky `typ:id` (data-k, Main:20) – podľa neho sa zápis prevedie na operácie */
  kluc: string
  /** zobrazený text, keď sa pole neupravuje (už naformátovaný: „72,80“, „6,4930“, „20“) */
  hodnota: string
  /** potvrdenie zmeny (blur – Tab, klik inam, presun v mriežke – alebo Enter); iba ak sa text zmenil */
  onPotvrd: (text: string) => void
}

/** Rozpracovaný text poľa: hodnota v stave (vykreslenie) aj v refe (potvrdenie bez zastaraného uzáveru). */
function useRozpracovane(hodnota: string, onPotvrd: (text: string) => void) {
  const [text, setText] = useState<string | null>(null)
  const textRef = useRef<string | null>(null)
  const zrusit = useRef(false)
  const [uprava, setUprava] = useState(false)

  const ukonci = () => {
    textRef.current = null
    setText(null)
    setUprava(false)
  }
  const potvrd = () => {
    const t = textRef.current
    ukonci()
    if (t !== null && t !== hodnota) onPotvrd(t)
  }
  return {
    text,
    uprava,
    setUprava,
    zmen: (t: string) => {
      textRef.current = t
      setText(t)
    },
    potvrd,
    /** blur: potvrdí, alebo po Esc zahodí */
    opusti: () => {
      if (zrusit.current) {
        zrusit.current = false
        ukonci()
      } else {
        potvrd()
      }
    },
    /** Esc: zahodiť rozpracovanú hodnotu pri najbližšom blur */
    zrus: () => {
      zrusit.current = true
    },
  }
}

export type PoleProps = Spolocne &
  Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'children'>

/** Označí celý text poľa (nie v režime úpravy F2, kde kurzor ostáva tam, kam ho dal používateľ). */
function oznacText(pole: HTMLInputElement) {
  if (pole.dataset.uprava !== '1') pole.select()
}

/**
 * Editovateľné pole ako v prototype (Main:1579–1605, rozbor §5.3, §5.9):
 * - focus označí celý text (bez časovača): pri focuse klávesnicou alebo programom hneď vo `focus`, pri kliknutí myšou
 *   do neaktívneho poľa už v `mousedown` – predvolené správanie (focus + kurzor na miesto kliknutia + výber ťahaním,
 *   ktorý by pri `mouseup` označenie zrušil) sa zastaví a pole dostane focus a označenie samo; druhé kliknutie do už
 *   aktívneho poľa kurzor umiestni normálne; písanie mení iba rozpracovaný text;
 * - potvrdenie pri blur (Tab, klik inam, šípky / Enter v mriežke presúvajú focus) alebo Enter;
 * - Esc rozpracovanú hodnotu zahodí, opustí pole a kláves spotrebuje (`preventDefault`) – Esc tak nezavrie detail
 *   ani modul;
 * - F2 = režim úpravy (kurzor na koniec textu, šípky ← → ostávajú v texte – `data-uprava`, ANALYZA R24);
 * - iba na čítanie: žiadna úprava, Esc patrí aplikácii.
 * Neplatné číslo zápis ignoruje (pole sa vráti na hodnotu z enginu). Vzhľad určuje volajúci (`className`).
 */
export function Pole({ kluc, hodnota, onPotvrd, readOnly, onFocus, onBlur, onKeyDown, onMouseDown, inputMode = 'decimal', ...rest }: PoleProps) {
  const r = useRozpracovane(hodnota, onPotvrd)
  return (
    <input
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      spellCheck={false}
      data-k={kluc}
      data-uprava={r.uprava ? '1' : undefined}
      readOnly={readOnly}
      value={r.text ?? hodnota}
      onChange={(e) => r.zmen(e.target.value)}
      onMouseDown={(e: MouseEvent<HTMLInputElement>) => {
        onMouseDown?.(e)
        const pole = e.currentTarget
        if (readOnly || e.defaultPrevented || e.button !== 0 || document.activeElement === pole) return
        e.preventDefault()
        pole.focus({ preventScroll: true })
        oznacText(pole)
      }}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        onFocus?.(e)
        if (!readOnly) oznacText(e.currentTarget)
      }}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        r.opusti()
        onBlur?.(e)
      }}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (readOnly || e.nativeEvent.isComposing) return onKeyDown?.(e)
        if (e.key === 'Escape') {
          e.preventDefault()
          r.zrus()
          e.currentTarget.blur()
          return
        }
        if (e.key === 'F2') {
          e.preventDefault()
          r.setUprava(true)
          const koniec = e.currentTarget.value.length
          e.currentTarget.setSelectionRange(koniec, koniec)
          return
        }
        if (e.key === 'Enter') r.potvrd()
        onKeyDown?.(e)
      }}
      {...rest}
    />
  )
}

export type PoleTextuProps = Spolocne &
  Omit<ComponentProps<'textarea'>, 'value' | 'defaultValue' | 'onChange' | 'children'> & {
    /**
     * Jeden odstavec (udalosť splátky): Enter potvrdí ako v poli `Pole` (focus ostane), nový riadok sa nevloží
     * a zalomenia z vloženého textu sa zmenia na medzery. Výška rastie s textom – text sa zalamuje ako `<p>`.
     */
    odstavec?: boolean
  }

/** Výška podľa textu: CSS `field-sizing: content`; kde ho prehliadač nepozná, dopočíta sa zo `scrollHeight`. */
function useVyskaPodlaTextu(ref: { current: HTMLTextAreaElement | null }, zapnute: boolean, text: string) {
  useLayoutEffect(() => {
    const pole = ref.current
    if (!zapnute || !pole || CSS.supports('field-sizing', 'content')) return
    const prisposob = () => {
      pole.style.height = 'auto'
      pole.style.height = `${pole.scrollHeight}px`
    }
    prisposob()
    window.addEventListener('resize', prisposob)
    return () => window.removeEventListener('resize', prisposob)
  }, [ref, zapnute, text])
}

/**
 * Viacriadkové pole (poznámky, Main:585): potvrdenie pri blur, Esc zahodí; Enter = nový riadok.
 * S `odstavec` (udalosť splátky) Enter potvrdí a výška rastie s textom.
 */
export function PoleTextu({ kluc, hodnota, onPotvrd, readOnly, onBlur, onKeyDown, odstavec = false, className, ...rest }: PoleTextuProps) {
  const r = useRozpracovane(hodnota, onPotvrd)
  const ref = useRef<HTMLTextAreaElement>(null)
  const text = r.text ?? hodnota
  useVyskaPodlaTextu(ref, odstavec, text)
  return (
    <textarea
      ref={ref}
      data-k={kluc}
      readOnly={readOnly}
      value={text}
      onChange={(e) => r.zmen(odstavec ? e.target.value.replace(/\s*[\r\n]+\s*/g, ' ') : e.target.value)}
      onBlur={(e) => {
        r.opusti()
        onBlur?.(e)
      }}
      onKeyDown={(e) => {
        if (readOnly || e.nativeEvent.isComposing) return onKeyDown?.(e)
        if (e.key === 'Escape') {
          e.preventDefault()
          r.zrus()
          const pole = e.currentTarget
          pole.blur()
          // React pri kontrolovanom <textarea> prepisuje aj jeho text v DOM (defaultValue); Chromium tým stratí miesto,
          // od ktorého pokračuje Tab, a ďalší Tab by skočil na začiatok stránky. Po vrátení textu ho obnoví focus + blur.
          requestAnimationFrame(() => {
            if (!pole.isConnected || document.activeElement !== document.body) return
            pole.focus({ preventScroll: true })
            pole.blur()
          })
          return
        }
        if (odstavec && e.key === 'Enter') {
          e.preventDefault()
          r.potvrd()
        }
        onKeyDown?.(e)
      }}
      className={cx(className, odstavec && 'field-sizing-content overflow-hidden')}
      {...rest}
    />
  )
}
