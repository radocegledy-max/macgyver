'use client'

import type { Ref } from 'react'
import { cx } from '@/components/ui/cx'
import { NumberInput } from '@/components/ui/NumberInput'

export type PoleCislaProps = {
  /** zobrazená hodnota („42,00“); prázdne = placeholder */
  hodnota: string
  /** potvrdenie (Enter, Tab, opustenie poľa) – iba zmenený text; prevod `parseNum` robí volajúci */
  onPotvrd: (text: string) => void
  /** jednotka za číslom („€ / m²“, „m“, „cm“) */
  jednotka?: string
  /** prístupný názov poľa („Cena za m² – 60 × 60 · Kuchyňa“) */
  nazov: string
  /** šírka čísla (Tailwind), predvolene 84 px ako pole ceny ukážky */
  sirka?: string
  /** chýba hodnota – plocha a rámik upozornenia (pole ceny „doplňte“) */
  upozornenie?: boolean
  placeholder?: string
  /** `data-k` – skok na pole („cena:<výskyt>“) */
  kluc?: string
  id?: string
  disabled?: boolean
  className?: string
  /** `data-rz` pre testy */
  rz?: string
  inputMode?: 'decimal' | 'numeric' | 'text'
  ref?: Ref<HTMLInputElement>
}

/**
 * Pole čísla s jednotkou v rámiku (predloha `.vstup`): 44 px, číslo 700 vpravo, tichá jednotka. Slovenské čísla,
 * Enter / Tab potvrdí, Esc vráti pôvodnú hodnotu (`NumberInput`), focus označí celé číslo. Klik do rámika dá focus
 * poľu (obal je `label`). S `upozornenie` (cena chýba) má plochu upozornenia.
 */
export function PoleCisla({ hodnota, onPotvrd, jednotka, nazov, sirka = 'w-[84px]', upozornenie = false, placeholder, kluc, id, disabled, className, rz, inputMode = 'decimal', ref }: PoleCislaProps) {
  return (
    <label
      data-rz={rz}
      className={cx(
        'inline-flex h-11 min-w-0 max-w-full shrink-0 cursor-text items-center gap-1.5 rounded-xl px-2.5 transition-shadow duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
        upozornenie ? 'bg-warn-soft shadow-[inset_0_0_0_1px_var(--color-warn)]' : 'bg-card ramik-pola',
        disabled && 'cursor-default opacity-60',
        className,
      )}
    >
      <NumberInput
        ref={ref}
        id={id}
        value={hodnota}
        onCommit={onPotvrd}
        aria-label={nazov}
        placeholder={placeholder}
        data-k={kluc}
        disabled={disabled}
        inputMode={inputMode}
        className={cx('min-w-0 bg-transparent text-right text-[16px] font-bold text-ink num focus:outline-none md:text-[15px]', sirka)}
      />
      {jednotka && <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-ink-2">{jednotka}</span>}
    </label>
  )
}
