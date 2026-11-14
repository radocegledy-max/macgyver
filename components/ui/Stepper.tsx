'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { cx } from './cx'

export type StepperProps = {
  /** kľúč poľa (`q:<id>`) – skok na položku s chýbajúcim množstvom naň dá focus */
  kluc: string
  /** zobrazené množstvo (naformátované enginom, „2“, „12,50“); prázdne = bez množstva */
  hodnota: string
  /** MJ na zobrazenie („ks“, „m²“) */
  mj: string
  /** názov položky (prístupné názvy tlačidiel a poľa) */
  nazov: string
  /** položka nemá množstvo – pole má obrys upozornenia */
  bezMnozstva: boolean
  readOnly: boolean
  /** − / + (aj klávesy −, +, ↓, ↑ v poli) */
  onKrok: (smer: 1 | -1, text: string) => void
  /** potvrdenie prepísaného množstva (Enter, opustenie poľa) – iba ak sa text zmenil */
  onPotvrd: (text: string) => void
}

const TLACIDLO =
  'grid size-11 shrink-0 place-items-center rounded-xl text-xl font-bold leading-none text-accent-ink transition-colors duration-150 hover:bg-accent-2'

/**
 * **Doterajší prvok – Vzhľad B ho nahrádza `PoleMnozstva` (tie isté propy).** Ostáva, kým ho obrazovky nevymenia.
 *
 * Stepper množstva (karta položky, panel zostavy; predloha: skupina „Množstvo“ s plochou `accent-soft`, − a + akcentom,
 * číslo 700 v strede): − / pole / + a za ním MJ. Pole sa správa ako bunka mriežky (focus označí text, Enter alebo
 * opustenie potvrdí, Esc zahodí a kláves spotrebuje), navyše + / − a ↑ / ↓ menia množstvo o 1 z práve zobrazeného
 * (aj rozpísaného) textu. `bezMnozstva` = obrys upozornenia. Iba na čítanie: iba hodnota a MJ.
 *
 * ```tsx
 * <Stepper kluc={`q:${id}`} hodnota="2" mj="ks" nazov="Dlažba" bezMnozstva={false} readOnly={!upravy}
 *   onKrok={(smer, text) => …} onPotvrd={(text) => …} />
 * ```
 */
export function Stepper({ kluc, hodnota, mj, nazov, bezMnozstva, readOnly, onKrok, onPotvrd }: StepperProps) {
  const [text, setText] = useState<string | null>(null)
  const zrusit = useRef(false)
  const zobrazene = text ?? hodnota

  const potvrd = () => {
    const t = text
    setText(null)
    if (t !== null && t !== hodnota) onPotvrd(t)
  }
  const krok = (smer: 1 | -1) => {
    const t = text ?? hodnota
    setText(null)
    onKrok(smer, t)
  }
  const naKlaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (readOnly || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      zrusit.current = true
      e.currentTarget.blur()
    } else if (e.key === 'Enter') {
      // bez keypress: po odobratí (0) ide focus na „Pridať“ a Enter by ho inak hneď stlačil
      e.preventDefault()
      potvrd()
    } else if (e.key === '+' || e.key === 'ArrowUp') {
      e.preventDefault()
      krok(1)
    } else if (e.key === '-' || e.key === 'ArrowDown') {
      e.preventDefault()
      krok(-1)
    }
  }

  if (readOnly) {
    return (
      <p className="flex h-11 items-center gap-1 px-1 text-sm">
        <span className="font-semibold num">{hodnota || '—'}</span>
        <span className="text-ink-2">{mj}</span>
      </p>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <div role="group" aria-label={`Množstvo – ${nazov}`} className={cx('flex h-11 items-center rounded-xl bg-accent-soft', bezMnozstva && 'ring-2 ring-inset ring-warn')}>
        <button type="button" aria-label={`Menej – ${nazov}`} onClick={() => krok(-1)} className={TLACIDLO}>
          −
        </button>
        <label className="block">
          <span className="sr-only">
            Množstvo ({mj}) – {nazov}
          </span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            data-k={kluc}
            value={zobrazene}
            placeholder="—"
            onChange={(e) => setText(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onMouseDown={(e) => {
              // klik do neaktívneho poľa označí celé množstvo (ako bunka mriežky) – mouseup by výber inak zrušil
              const pole = e.currentTarget
              if (e.button !== 0 || document.activeElement === pole) return
              e.preventDefault()
              pole.focus({ preventScroll: true })
              pole.select()
            }}
            onBlur={() => {
              if (zrusit.current) {
                zrusit.current = false
                setText(null)
              } else {
                potvrd()
              }
            }}
            onKeyDown={naKlaves}
            className="h-11 w-14 min-w-0 bg-transparent text-center text-base font-bold num"
          />
        </label>
        <button type="button" aria-label={`Viac – ${nazov}`} onClick={() => krok(1)} className={TLACIDLO}>
          +
        </button>
      </div>
      <span className="text-sm text-ink-2">{mj}</span>
    </div>
  )
}
