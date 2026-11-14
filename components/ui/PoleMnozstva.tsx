'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { cx } from './cx'

export type PoleMnozstvaProps = {
  /** kľúč poľa (`q:<id>`) – skok na položku s chýbajúcim množstvom naň dá focus (atribút `data-k`) */
  kluc: string
  /** zobrazené množstvo (naformátované enginom, „2“, „72,80“); prázdne = bez množstva */
  hodnota: string
  /** MJ za číslom („ks“, „m²“) */
  mj: string
  /** názov položky (prístupný názov poľa „Množstvo (m²) – <názov>“) */
  nazov: string
  /** položka nemá množstvo – pole má obrys upozornenia */
  bezMnozstva: boolean
  /** iba na čítanie: číslo a MJ ako text, bez poľa */
  readOnly: boolean
  /** šípka hore / dole: ± 1 z práve zobrazeného (aj rozpísaného) textu */
  onKrok: (smer: 1 | -1, text: string) => void
  /** potvrdenie prepísaného množstva (Enter, Tab, opustenie poľa) – iba ak sa text zmenil */
  onPotvrd: (text: string) => void
  /** triedy obalu (napr. `w-full` na mobile) */
  className?: string
}

/**
 * Pole množstva Vzhľadu B (§4.4, predloha: číslo 700 a tichá MJ v rámiku 44 px, polomer 10 px): **náhrada doterajšieho steppera − / +
 * s tými istými propmi** – obrazovka zmení iba názov komponentu, logika (`onKrok`, `onPotvrd`) ostáva.
 *
 * - píše sa priamo do poľa (slovenské čísla – čiarka aj bodka, prevod robí volajúci v `onPotvrd`);
 * - **Enter** alebo **Tab** / opustenie poľa potvrdí (iba zmenený text), **Esc** vráti pôvodnú hodnotu a kláves
 *   spotrebuje (nezavrie panel ani dialóg pod ním);
 * - **šípka hore / dole** = ± 1 (`onKrok`) z práve zobrazeného textu;
 * - focus alebo klik do poľa označí celé číslo (prepíše sa jedným ťuknutím);
 * - `bezMnozstva` = obrys upozornenia, `readOnly` = iba číslo a MJ (rola Len na čítanie, odoslaná verzia).
 *
 * Klik kamkoľvek do rámika dá focus poľu (obal je `label`). Šírka rastie s číslom (`field-sizing: content`).
 *
 * ```tsx
 * <PoleMnozstva kluc={`q:${id}`} hodnota="72,80" mj="m²" nazov="Penetrovanie" bezMnozstva={false} readOnly={!upravy}
 *   onKrok={(smer, text) => …} onPotvrd={(text) => …} />
 * ```
 */
export function PoleMnozstva({ kluc, hodnota, mj, nazov, bezMnozstva, readOnly, onKrok, onPotvrd, className }: PoleMnozstvaProps) {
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
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      zrusit.current = true
      e.currentTarget.blur()
    } else if (e.key === 'Enter') {
      // bez keypress: po odobratí (0) ide focus inam a Enter by ho inak hneď stlačil
      e.preventDefault()
      potvrd()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      krok(1)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      krok(-1)
    }
  }

  if (readOnly) {
    return (
      <p className={cx('flex h-11 items-center gap-1.5 text-base', className)} data-rz="mnozstvo-citanie">
        <span className="font-bold num">{hodnota || '—'}</span>
        <span className="text-ink-2">{mj}</span>
      </p>
    )
  }

  return (
    <label
      className={cx(
        'inline-flex h-11 min-w-0 cursor-text items-center gap-1.5 rounded-xl bg-card px-3 transition-shadow duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
        bezMnozstva ? 'shadow-[inset_0_0_0_2px_var(--color-warn)]' : 'ramik-pola',
        className,
      )}
    >
      <span className="sr-only">
        Množstvo ({mj}) – {nazov}
      </span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        size={5}
        data-k={kluc}
        value={zobrazene}
        placeholder="—"
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onMouseDown={(e) => {
          // klik do neaktívneho poľa označí celé množstvo – mouseup by výber inak zrušil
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
        className="min-w-[3ch] max-w-[12ch] bg-transparent text-[16px] font-bold text-ink num [field-sizing:content] focus:outline-none md:text-base"
      />
      <span className="shrink-0 text-base text-ink-2">{mj}</span>
    </label>
  )
}
