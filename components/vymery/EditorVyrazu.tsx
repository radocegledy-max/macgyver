'use client'

import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'
import type { CastVyrazu } from '@/lib/konfigurator/vymery'
import type { NavrhZmeny } from '@/lib/pohlady/vymery'
import { PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'

/** Výmera vo výraze: tichý štítok (polomer 8 px) bez farby skupiny. */
const CIP = 'rounded-lg bg-card-2 px-1.5 py-0.5 text-[13px] font-bold text-ink'

/** Výraz odvodenej výmery ako štítky (výmera) a text (operátor, číslo): „Steny + Stropy − Zelená“. */
export function CipyVyrazu({ casti }: { casti: readonly CastVyrazu[] }) {
  return casti.map((c, i) =>
    c.druh === 'vymera' ? (
      <span key={i} className={CIP}>
        {c.text}
      </span>
    ) : (
      <span key={i} className="text-ink-2">
        {c.text}
      </span>
    ),
  )
}

export type EditorVyrazuProps = {
  pociatocny: string
  cipy: { kod: string; text: string }[]
  /** štítok poľa („Výraz“) */
  popis: string
  /** text potvrdzovacieho tlačidla; bez neho editor nemá vlastné tlačidlá (súčasť formulára) */
  tlacidlo?: string
  onUloz?: (text: string) => NavrhZmeny
  onZrus?: () => void
  /** riadený režim (formulár novej výmery) */
  hodnota?: string
  onZmena?: (text: string) => void
  /** chyba zvonka (formulár) */
  chyba?: Extract<NavrhZmeny, { ok: false }> | null
  /** focus do poľa po otvorení */
  autoFocus?: boolean
}

/**
 * Úprava výrazu odvodenej výmery (nad rámec dizajnu, R10): pole, pod ním výmery na vloženie – klik vloží kód výmery
 * na miesto kurzora. Chyba parsera je pri poli (`role="status"`) a chybný úsek výrazu je podčiarknutý. Enter uloží,
 * Esc zruší.
 */
export function EditorVyrazu({ pociatocny, cipy, popis, tlacidlo, onUloz, onZrus, hodnota, onZmena, chyba: chybaZvonka, autoFocus }: EditorVyrazuProps) {
  const [vlastny, setVlastny] = useState(pociatocny)
  const [vlastnaChyba, setVlastnaChyba] = useState<Extract<NavrhZmeny, { ok: false }> | null>(null)
  const pole = useRef<HTMLInputElement>(null)
  const id = useId()
  const text = hodnota ?? vlastny
  const chyba = chybaZvonka ?? vlastnaChyba

  const zmen = (t: string) => {
    setVlastny(t)
    onZmena?.(t)
    setVlastnaChyba(null)
  }

  const uloz = () => {
    if (!onUloz) return
    const z = onUloz(text)
    setVlastnaChyba(z.ok ? null : z)
  }

  const vloz = (kod: string) => {
    const el = pole.current
    const od = el?.selectionStart ?? text.length
    const po = el?.selectionEnd ?? text.length
    const pred = text.slice(0, od)
    const za = text.slice(po)
    const vlozene = `${pred && !/\s$/.test(pred) ? ' ' : ''}${kod}${za && !/^\s/.test(za) ? ' ' : ''}`
    zmen(pred + vlozene + za)
    requestAnimationFrame(() => {
      const k = (pred + vlozene).length
      el?.focus()
      el?.setSelectionRange(k, k)
    })
  }

  const usek = chyba && chyba.pole === 'vyraz' && chyba.pozicia != null ? { od: chyba.pozicia, do: chyba.pozicia + Math.max(1, chyba.dlzka ?? 1) } : null

  return (
    <div>
      <label className={`block ${TRIEDA_STITKU}`} htmlFor={`${id}-vyraz`}>
        {popis}
      </label>
      <input
        ref={pole}
        id={`${id}-vyraz`}
        type="text"
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        data-autofocus={autoFocus ? '' : undefined}
        value={text}
        aria-invalid={chyba?.pole === 'vyraz' || undefined}
        aria-describedby={`${id}-napoveda${chyba ? ` ${id}-chyba` : ''}`}
        placeholder="napr. steny + stropy - malba_zelena"
        onChange={(e) => zmen(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' && onUloz) {
            e.preventDefault()
            uloz()
          } else if (e.key === 'Escape' && onZrus) {
            e.preventDefault()
            onZrus()
          }
        }}
        className={`mt-1.5 ${TRIEDA_POLA} font-medium`}
      />
      <p id={`${id}-napoveda`} className="mt-1.5 text-sm font-medium text-ink-2">
        Kódy výmer, + − × / a zátvorky. Vložiť:
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-2" aria-label="Vložiť výmeru do výrazu">
        {cipy.map((c) => (
          <li key={c.kod}>
            <button
              type="button"
              onClick={() => vloz(c.kod)}
              title={c.kod}
              className="inline-flex min-h-11 items-center rounded-xl bg-card px-3 text-sm font-semibold text-ink ramik-pola transition-colors duration-150 hover:bg-card-2"
            >
              {c.text}
              <span className="sr-only"> ({c.kod})</span>
            </button>
          </li>
        ))}
      </ul>
      <div role="status">
        {chyba && (
          <div id={`${id}-chyba`} className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
            <p>{chyba.chyba}</p>
            {usek && text && (
              <p className="mt-1 break-all text-xs font-normal">
                {text.slice(0, usek.od)}
                <mark className="bg-transparent text-error underline decoration-2 underline-offset-2">{text.slice(usek.od, usek.do) || ' '}</mark>
                {text.slice(usek.do)}
              </p>
            )}
          </div>
        )}
      </div>
      {tlacidlo && (
        // editor s vlastnými tlačidlami je v dialógu (Upraviť výraz) – tlačidlá vo vzhľade pätky dialógu
        <div className={PATA_DIALOGU_V_TELE}>
          <Button variant="quiet" onClick={onZrus}>
            Zrušiť
          </Button>
          <Button onClick={uloz}>{tlacidlo}</Button>
        </div>
      )}
    </div>
  )
}
