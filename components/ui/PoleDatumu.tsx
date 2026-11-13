'use client'

import { useId, useRef, useState } from 'react'
import { cx } from './cx'
import { overDatum, textPolaDatumu, TVAR_DATUMU } from './datum'
import { Icon } from './Icon'

export type PoleDatumuProps = {
  /** hodnota `RRRR-MM-DD` alebo `''` (prázdne pole) */
  value: string
  /** platný dátum (`RRRR-MM-DD`) alebo `''` po vymazaní poľa */
  onChange: (hodnota: string) => void
  /**
   * Neplatný text (napr. „31. 2. 2026“ alebo dátum mimo `min` / `max`). Formulár ho môže uložiť do svojho stavu, aby
   * ho jeho overenie odmietlo – bez toho ostáva navonok posledná platná hodnota (pole ukáže hlášku).
   */
  onNeplatny?: (text: string) => void
  min?: string | undefined
  max?: string | undefined
  /** prázdne pole je chyba (predvolene je povolené) */
  povinne?: boolean
  /** hláška zvonka (overenie formulára alebo servera) – má prednosť pred vlastnou */
  chyba?: string | null | undefined
  id?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  /** nápoveda pod poľom (id), pridá sa k hláške */
  'aria-describedby'?: string | undefined
  readOnly?: boolean
  disabled?: boolean
  /** box poľa (výška, pozadie, rádius, odsadenie vľavo) – ako okolité polia obrazovky */
  className?: string
  /** box pri chybe (predvolene červený obrys ako pri ostatných poliach) */
  triedaChyby?: string
  /** písmo textu v poli (`text-sm`, `num`, `font-medium`) */
  triedaPola?: string
  /** názov tlačidla kalendára pre čítačky */
  nazovKalendara?: string
  'data-w'?: string
}

/**
 * Pole dátumu v tvare D. M. RRRR bez ohľadu na jazyk prehliadača (natívne `type="date"` kreslí prehliadač po svojom –
 * v anglickom „mm/dd/yyyy“). Textové pole prijme „1.3.2026“, „1. 3. 2026“, „01.03.2026“ aj „2026-03-01“ a po
 * opustení ho prepíše na „1. 3. 2026“; tlačidlo kalendára otvorí natívny výber dátumu (skrytý `type="date"`
 * a `showPicker()`, kde ho prehliadač nemá, ostane focus v poli). Hodnota navonok je `RRRR-MM-DD` ako doteraz,
 * neplatný dátum ukáže hlášku pri poli (`aria-invalid`, `aria-describedby`) po opustení poľa alebo Enteri.
 * Focus: obrys okolo celého boxu pri písaní, tlačidlo kalendára má vlastný.
 */
export function PoleDatumu({
  value,
  onChange,
  onNeplatny,
  min,
  max,
  povinne = false,
  chyba,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  readOnly = false,
  disabled = false,
  className,
  triedaChyby = 'ring-2 ring-inset ring-error',
  triedaPola,
  nazovKalendara = 'Vybrať dátum v kalendári',
  'data-w': dataW,
}: PoleDatumuProps) {
  const vlastneId = useId()
  const idPola = id ?? vlastneId
  const idChyby = `${idPola}-chyba`
  const kalendar = useRef<HTMLInputElement>(null)
  const pole = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(() => textPolaDatumu(value))
  // hodnota zvonka, ku ktorej patrí text – iná hodnota zvonka (Späť, iný záznam) text prepíše
  const [zdroj, setZdroj] = useState(value)
  const [ukazChybu, setUkazChybu] = useState(false)
  if (value !== zdroj) {
    setZdroj(value)
    setText(textPolaDatumu(value))
    setUkazChybu(false)
  }
  const stav = overDatum(text, { min, max, povinne })
  const vlastnaChyba = ukazChybu && !stav.ok ? stav.chyba : null
  const zobrazenaChyba = chyba || vlastnaChyba
  const upravy = !readOnly && !disabled

  const odovzdaj = (novyText: string) => {
    const v = overDatum(novyText, { min, max, povinne })
    if (v.ok) {
      if (v.hodnota !== value) {
        setZdroj(v.hodnota)
        onChange(v.hodnota)
      }
    } else if (onNeplatny && novyText.trim() !== value) {
      setZdroj(novyText.trim())
      onNeplatny(novyText.trim())
    }
    return v
  }

  const potvrd = () => {
    const v = odovzdaj(text)
    if (v.ok) setText(textPolaDatumu(v.hodnota))
    setUkazChybu(!v.ok)
  }

  const otvorKalendar = () => {
    const k = kalendar.current
    if (!k) return
    try {
      k.showPicker()
    } catch {
      // prehliadač bez showPicker (alebo bez gesta) – dátum sa dá napísať
      pole.current?.focus()
    }
  }

  return (
    <>
      <span
        className={cx(
          // obrys focusu okolo celého boxu pri písaní (skrytý `type="date"` focus Tabom nedostane)
          'relative flex items-center has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus',
          className,
          zobrazenaChyba && triedaChyby,
        )}
      >
        <input
          ref={pole}
          id={idPola}
          type="text"
          data-w={dataW}
          value={text}
          placeholder={TVAR_DATUMU}
          // prirodzená šírka ako natívne pole dátumu („31. 12. 2026“) – v riadku filtrov sa pole neroztiahne
          size={11}
          autoComplete="off"
          spellCheck={false}
          readOnly={readOnly}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          aria-invalid={zobrazenaChyba ? true : undefined}
          aria-describedby={[zobrazenaChyba ? idChyby : null, describedBy].filter(Boolean).join(' ') || undefined}
          onChange={(e) => {
            setText(e.currentTarget.value)
            odovzdaj(e.currentTarget.value)
          }}
          onBlur={() => {
            if (upravy) potvrd()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && upravy) potvrd()
          }}
          className={cx('h-full w-full min-w-0 bg-transparent focus-visible:outline-none', triedaPola)}
        />
        {/* cieľ dotyku 44 px na mobile; od 768 px užší, aby sa „31. 12. 2026“ zmestil aj do úzkej karty Termín pri 1 024 px */}
        <button
          type="button"
          onClick={otvorKalendar}
          disabled={!upravy}
          aria-label={nazovKalendara}
          className="grid h-full w-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:text-ink disabled:cursor-default disabled:opacity-50 md:w-8"
        >
          <Icon name="kalendar" />
        </button>
        {/* natívny výber dátumu – iba pre kalendár; pre čítačky a Tab neexistuje */}
        <input
          ref={kalendar}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={stav.ok ? stav.hodnota : ''}
          min={min}
          max={max}
          disabled={!upravy}
          onChange={(e) => {
            const v = e.currentTarget.value
            setText(textPolaDatumu(v))
            setUkazChybu(false)
            odovzdaj(v)
          }}
          className="pointer-events-none absolute bottom-0 right-0 size-px opacity-0"
        />
      </span>
      {zobrazenaChyba && (
        <p id={idChyby} className="mt-1 text-xs font-medium text-error">
          {zobrazenaChyba}
        </p>
      )}
    </>
  )
}
