'use client'

import { useId, type ComponentProps, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { Pole, TextovePole, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { PoleDatumu } from '@/components/ui/PoleDatumu'

/**
 * Polia formulárov Položiek a cien – polia Konceptu 3 z components/ui (`Pole`, `VyberPola`, `TextovePole`: štítok
 * 13 px / 700 nad poľom, box 44 px s rámikom, hláška pri poli s `aria-invalid` a `aria-describedby`) s menami, ktoré
 * používajú formuláre cenníka, a pole dátumu (D. M. RRRR s kalendárom) v tom istom vzhľade.
 */

export type PoleCennikaProps = Omit<ComponentProps<'input'>, 'className' | 'id'> & {
  popis: ReactNode
  jednotka?: ReactNode
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/** Textové / číselné pole so štítkom, jednotkou, nápovedou a chybou. */
export function PoleCennika(props: PoleCennikaProps) {
  return <Pole {...props} />
}

export type PoleDatumuCennikaProps = {
  popis: ReactNode
  /** `RRRR-MM-DD` alebo text, ktorý pole odovzdalo ako neplatný (overenie formulára ho odmietne) */
  value: string
  onChange: (hodnota: string) => void
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/**
 * Pole dátumu (D. M. RRRR s kalendárom – `PoleDatumu`) vo vzhľade polí. Neplatný text ide do stavu formulára, aby ho
 * overenie (rovnaké ako na serveri) odmietlo – nikdy sa ticho nezmení na prázdne (= dnes).
 */
export function PoleDatumuCennika({ popis, value, onChange, napoveda, chyba, className }: PoleDatumuCennikaProps) {
  const id = useId()
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={TRIEDA_STITKU}>
        {popis}
      </label>
      <PoleDatumu
        id={id}
        value={value}
        onChange={onChange}
        onNeplatny={onChange}
        chyba={chyba}
        aria-describedby={napoveda ? `${id}-n` : undefined}
        className="min-h-11 rounded-xl bg-card pl-3.5 ramik-pola"
        triedaChyby="shadow-[inset_0_0_0_2px_var(--color-error)]!"
        triedaPola="text-base"
      />
      {napoveda && (
        <span id={`${id}-n`} className="text-sm text-ink-2">
          {napoveda}
        </span>
      )}
    </div>
  )
}

export type VyberCennikaProps = Omit<ComponentProps<'select'>, 'className' | 'id'> & {
  popis: ReactNode
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/** Výber (select) so štítkom vo vzhľade poľa. */
export function VyberCennika(props: VyberCennikaProps) {
  return <VyberPola {...props} />
}

export type TextCennikaProps = Omit<ComponentProps<'textarea'>, 'className' | 'id'> & {
  popis: ReactNode
  napoveda?: ReactNode
  chyba?: string | undefined
  className?: string
}

/** Viacriadkové pole (interná poznámka, materiál / popis). */
export function TextCennika({ rows = 2, ...props }: TextCennikaProps) {
  return <TextovePole rows={rows} {...props} />
}

/** Nadpis bloku v paneli (15 px / 800 – o stupeň menší ako nadpis panela 18 px). */
export { NADPIS_BLOKU }

/** Blok panela za linkou (Cena, Obrázok, Údaje, Použitie, Akcie) – oddelené linkou `line-2` ako riadky tabuľky. */
export const BLOK_PANELA = 'mt-6 border-t border-line-2 pt-5'
