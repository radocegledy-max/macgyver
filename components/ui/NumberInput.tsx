'use client'

import { useRef, useState, type ComponentProps, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'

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

export type NumberFieldProps = NumberInputProps & {
  /** Viditeľný štítok nad poľom (12 px ink-2). */
  label: ReactNode
  /** Jednotka vpravo v boxe: „€“, „%“, „m²“. */
  unit?: ReactNode
  /** Vypočítané pole: tenký obrys, iba na čítanie (DS „Editor ceny“, Main:1798). */
  computed?: boolean
  /** Pôvodne podklad boxu – v Koncepte 3 má pole vždy bielu plochu s rámikom (parameter ostáva pre staršie obrazovky). */
  surface?: 'card' | 'card-2'
  /** Triedy obalu (label), napr. `md:col-span-2`. */
  className?: string
}

/**
 * Pole so štítkom a jednotkou v boxe – detail riadku / editor režimu ceny: štítok, pod ním `h-11 rounded-xl` box
 * s rámikom poľa, číslom zarovnaným vpravo a jednotkou. Vypočítané pole má iba tenkú linku a je iba na čítanie.
 */
export function NumberField({ label, unit, computed = false, surface, className, placeholder = '—', readOnly, ...rest }: NumberFieldProps) {
  void surface // vzhľad poľa je od Konceptu 3 jednotný
  return (
    <label className={cx('block', className)}>
      <span className="block text-xs font-bold text-ink-2">{label}</span>
      <span
        className={cx(
          'mt-1 flex h-11 items-center gap-1 rounded-xl px-2.5',
          computed ? 'ramik' : 'bg-card ramik-pola',
        )}
      >
        <NumberInput
          {...rest}
          readOnly={computed || readOnly}
          placeholder={placeholder}
          className="w-full min-w-0 bg-transparent text-right text-[16px] font-bold num md:text-base"
        />
        {unit !== undefined && <span className="text-base text-ink-2">{unit}</span>}
      </span>
    </label>
  )
}
