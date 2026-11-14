'use client'

import { useRef, useState, type ComponentProps, type KeyboardEvent, type MouseEvent } from 'react'

export type CisloNazivoProps = Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'children'> & {
  /** uložená hodnota už naformátovaná („42,00“, „5,20“, „4“) – ukáže sa, keď sa do poľa nepíše */
  value: string
  /**
   * každý text počas písania: volajúci ho prečíta (`parseNum`) a platnú a inú hodnotu zapíše hneď – rovnakou značkou
   * histórie, takže jedno písanie je jeden krok Vrátiť zmenu; neplatný text (napr. „4,“) nezapíše nič
   */
  onZivo: (text: string) => void
  /** Esc po písaní: vráť hodnotu spred písania (volajúci obnoví stav, ktorý mal pole pri vstupe) */
  onVrat?: () => void
  /** šípka hore / dole (± 1 pri kusoch); bez nej sa šípky v poli správajú ako v texte */
  onSipka?: (smer: 1 | -1, text: string) => void
}

/**
 * Číslo, ktoré platí **naživo** (schválená ukážka konfigurátora, docs/KONFIGURATOR-DYNAMICKY.md §6.6) – jediné pole
 * tohto správania pre editor miestností aj dynamický konfigurátor:
 * - focus alebo klik do neaktívneho poľa označí celé číslo (písanie ho nahradí);
 * - počas písania drží pole rozpísaný text a každú zmenu hneď posiela `onZivo` (prepočet plôch a rozpočtu naživo);
 * - opustenie poľa alebo Enter ukáže uloženú hodnotu naformátovanú;
 * - Esc po písaní vráti hodnotu spred písania (`onVrat`) a kláves spotrebuje; bez písania nechá Esc ďalej (zavrie
 *   dialóg);
 * - šípky ± 1 (`onSipka`) iba tam, kde ich volajúci chce (kusy).
 *
 * Vzhľad (rámik, jednotka) dáva volajúci cez `className` a obal. `type="text"` + `inputMode="decimal"` (sk-SK čiarka).
 */
export function CisloNazivo({ value, onZivo, onVrat, onSipka, onFocus, onBlur, onKeyDown, onMouseDown, readOnly, disabled, inputMode = 'decimal', autoComplete = 'off', ...rest }: CisloNazivoProps) {
  const [text, setText] = useState<string | null>(null)
  const pisal = useRef(false)

  const klaves = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented || readOnly || disabled || e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      setText(null)
    } else if (e.key === 'Escape' && pisal.current) {
      e.preventDefault()
      e.stopPropagation()
      pisal.current = false
      setText(null)
      onVrat?.()
      const pole = e.currentTarget
      requestAnimationFrame(() => pole.select())
    } else if (onSipka && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      const t = text ?? value
      setText(null)
      pisal.current = true
      onSipka(e.key === 'ArrowUp' ? 1 : -1, t)
    }
  }

  return (
    <input
      type="text"
      inputMode={inputMode}
      autoComplete={autoComplete}
      spellCheck={false}
      readOnly={readOnly}
      disabled={disabled}
      value={text ?? value}
      onMouseDown={(e: MouseEvent<HTMLInputElement>) => {
        onMouseDown?.(e)
        // klik do neaktívneho poľa označí celé číslo – mouseup by výber inak zrušil
        const pole = e.currentTarget
        if (readOnly || disabled || e.button !== 0 || document.activeElement === pole) return
        e.preventDefault()
        pole.focus({ preventScroll: true })
      }}
      onFocus={(e) => {
        onFocus?.(e)
        pisal.current = false
        if (!readOnly && !disabled) e.currentTarget.select()
      }}
      onChange={(e) => {
        const t = e.currentTarget.value
        setText(t)
        pisal.current = true
        onZivo(t)
      }}
      onBlur={(e) => {
        setText(null)
        pisal.current = false
        onBlur?.(e)
      }}
      onKeyDown={klaves}
      {...rest}
    />
  )
}
