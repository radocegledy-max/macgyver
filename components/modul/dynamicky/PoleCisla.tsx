'use client'

import { useId, useRef, type KeyboardEvent, type Ref } from 'react'
import { CisloNazivo } from '@/components/ui/CisloNazivo'
import { cx } from '@/components/ui/cx'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { useDynamickyAkJe } from './KontextDynamicky'

export type PoleCislaProps = {
  /** zobrazená hodnota („42,00“); prázdne = placeholder */
  hodnota: string
  /**
   * text poľa **počas písania** (naživo, každý znak): prevod `parseNum` a zápis robí volajúci (`zmen(…)`); neplatný
   * text nezapíše nič. Zápisy jedného písania majú spoločnú značku histórie (jeden krok Vrátiť zmenu).
   */
  onPotvrd: (text: string) => void
  /** šípka hore / dole ± 1 (kusy) z práve zobrazeného textu */
  onSipka?: (smer: 1 | -1, text: string) => void
  /** jednotka za číslom („€ / m²“, „m“, „cm“) */
  jednotka?: string
  /** prístupný názov poľa („Cena za m² – 60 × 60 · Kuchyňa“) */
  nazov: string
  /** šírka čísla (Tailwind), predvolene 84 px ako pole ceny ukážky */
  sirka?: string
  /** číslo v strede (počítadlo kusov medzi − a +), inak vpravo */
  stred?: boolean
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
  /** číslo je upravené v zákazke („4 m na kus“, deliteľ) – akcentová plocha a rámik */
  upravene?: boolean
  /**
   * vzhľad: `pole` = rámik 44 px (predvolene), `bunka` = bez rámika, iba číslo (počítadlo mriežky – rámik a plochu
   * dáva obal bunky)
   */
  vzhlad?: 'pole' | 'bunka'
  /** kláves v poli pred vlastnou obsluhou (mriežka: Enter = ďalší riadok toho istého stĺpca) */
  onKlaves?: (e: KeyboardEvent<HTMLInputElement>) => void
  /** triedy čísla navyše (bunka mriežky: tlmená 0, akcentové kusy) */
  triedaCisla?: string
}

/**
 * Pole čísla s jednotkou v rámiku (predloha `.vstup`): 44 px, číslo 700 vpravo, tichá jednotka. Platí **naživo** ako
 * v ukážke a v editore miestností (`CisloNazivo`): každý platný znak hneď prepočíta výskyt, dlaždicu a rozpočet,
 * opustenie poľa alebo Enter číslo naformátuje, Esc vráti voľby spred písania (jedno písanie = jeden krok Vrátiť
 * zmenu). Focus označí celé číslo, klik do rámika dá focus poľu (obal je `label`). S `upozornenie` (cena chýba) má
 * plochu upozornenia.
 */
export function PoleCisla({
  hodnota,
  onPotvrd,
  onSipka,
  jednotka,
  nazov,
  sirka = 'w-[84px]',
  stred = false,
  upozornenie = false,
  placeholder,
  kluc,
  id,
  disabled,
  className,
  rz,
  inputMode = 'decimal',
  ref,
  upravene = false,
  vzhlad = 'pole',
  onKlaves,
  triedaCisla,
}: PoleCislaProps) {
  const dyn = useDynamickyAkJe()
  const znacka = `pole:${useId()}`
  // voľby modulu a hĺbka histórie pri vstupe do poľa (Esc ich vráti)
  const predPisanim = useRef<{ konfig: KonfigModulu; hlbka: number } | null>(null)
  return (
    <label
      data-rz={rz}
      className={cx(
        vzhlad === 'bunka'
          ? 'inline-flex h-11 min-w-0 shrink-0 cursor-text items-center justify-center'
          : 'inline-flex h-11 min-w-0 max-w-full shrink-0 cursor-text items-center gap-1.5 rounded-xl px-2.5 transition-shadow duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
        vzhlad === 'bunka' ? '' : upozornenie ? 'bg-warn-soft shadow-[inset_0_0_0_1px_var(--color-warn)]' : upravene ? 'bg-accent-soft shadow-[inset_0_0_0_1px_var(--color-accent)]' : 'bg-card ramik-pola',
        disabled && 'cursor-default opacity-60',
        className,
      )}
    >
      <CisloNazivo
        ref={ref}
        id={id}
        value={hodnota}
        onFocus={() => {
          if (!dyn) return
          predPisanim.current = { konfig: dyn.konfig, hlbka: dyn.hlbkaHistorie() }
          dyn.pisanie(znacka)
        }}
        onBlur={() => {
          predPisanim.current = null
          dyn?.pisanie(null, znacka)
        }}
        onZivo={onPotvrd}
        onSipka={onSipka}
        onKeyDown={onKlaves}
        onVrat={() => {
          const pred = predPisanim.current
          if (dyn && pred && pred.konfig !== dyn.konfig) dyn.vratPisanie(pred.hlbka, pred.konfig)
        }}
        aria-label={nazov}
        placeholder={placeholder}
        data-k={kluc}
        disabled={disabled}
        inputMode={inputMode}
        className={cx(
          vzhlad === 'bunka'
            ? 'h-9 min-w-0 rounded-lg bg-transparent text-[16px] num focus:bg-card focus:shadow-[0_0_0_2px_var(--color-accent)] focus:outline-none'
            : cx('min-w-0 bg-transparent text-[16px] font-bold num focus:outline-none md:text-[15px]', upravene ? 'text-accent-ink' : 'text-ink'),
          stred ? 'text-center' : 'text-right',
          sirka,
          triedaCisla,
        )}
      />
      {jednotka && <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-ink-2">{jednotka}</span>}
    </label>
  )
}
