'use client'

import { useRef, useState, type ComponentProps, type FocusEvent, type KeyboardEvent } from 'react'

export type NumberInputProps = Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'children'> & {
  /** Zobrazený text, keď sa pole needituje – už naformátovaný (napr. „72,80“, „6,4930“, „20“). */
  value: string
  /**
   * Potvrdenie zmeny: blur (Tab, klik inam, presun šípkou v mriežke) alebo Enter – iba ak sa text zmenil.
   * Dostane surový text; prevod na číslo (čiarka aj bodka, „9 000“, „12,5 %“) robí volajúci.
   */
  onCommit?: (text: string) => void
  /** Rozpracovaný text pri každom písaní; `null` = úprava skončila (potvrdená aj zrušená). */
  onDraftChange?: (text: string | null) => void
}

/**
 * Číselné pole s rozpracovanou hodnotou (Handoff „Bunka mriežky“, Main:1579–1605):
 * - pri focuse sa označí celý text;
 * - písanie mení iba rozpracovaný text, zmena sa potvrdí až pri blur alebo Enter (`onCommit`);
 * - Esc rozpracovanú hodnotu zahodí, opustí pole a kláves spotrebuje (`preventDefault`), takže
 *   sa Esc-om nezavrie detail ani modul (rozbor §5.9);
 * - Enter nezastavuje bublanie – mriežka ho môže použiť na presun o riadok nižšie.
 *
 * Vzhľad určuje volajúci cez `className` (bunka mriežky, čip výmery, pole v boxe – pozri NumberField).
 * `type="text"` + `inputMode="decimal"` ako v dizajne (sk-SK desatinná čiarka).
 */
export function NumberInput({
  value,
  onCommit,
  onDraftChange,
  onFocus,
  onBlur,
  onKeyDown,
  readOnly,
  inputMode = 'decimal',
  autoComplete = 'off',
  ...rest
}: NumberInputProps) {
  const [rozpracovane, setRozpracovane] = useState<string | null>(null)
  const zrusit = useRef(false)

  const ukonci = () => {
    setRozpracovane(null)
    onDraftChange?.(null)
  }

  const potvrd = () => {
    if (rozpracovane !== null && rozpracovane !== value) onCommit?.(rozpracovane)
    ukonci()
  }

  return (
    <input
      type="text"
      inputMode={inputMode}
      autoComplete={autoComplete}
      readOnly={readOnly}
      value={rozpracovane ?? value}
      onChange={(e) => {
        setRozpracovane(e.target.value)
        onDraftChange?.(e.target.value)
      }}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        onFocus?.(e)
        if (readOnly) return
        const pole = e.currentTarget
        setTimeout(() => {
          if (document.activeElement === pole) pole.select()
        }, 0)
      }}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        if (zrusit.current) {
          zrusit.current = false
          ukonci()
        } else {
          potvrd()
        }
        onBlur?.(e)
      }}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        onKeyDown?.(e)
        if (e.defaultPrevented || readOnly) return
        if (e.key === 'Escape') {
          e.preventDefault()
          zrusit.current = true
          e.currentTarget.blur()
        } else if (e.key === 'Enter') {
          potvrd()
        }
      }}
      {...rest}
    />
  )
}
