'use client'

import { useId, useState, type ComponentProps, type ReactNode, type Ref } from 'react'
import { cx } from '@/components/ui/cx'
import { TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'

export type PoleHeslaProps = Omit<ComponentProps<'input'>, 'className' | 'type' | 'id'> & {
  /** viditeľný štítok nad poľom (zároveň názov poľa pre čítačky) */
  popis: string
  /** tichá nápoveda pod poľom (pri chybe ju nahradí hláška) */
  napoveda?: ReactNode
  /** hláška chyby pod poľom – pole dostane `aria-invalid` */
  chyba?: string | null | undefined
  id?: string
  ref?: Ref<HTMLInputElement>
}

/**
 * Pole hesla vo vzhľade `components/ui/Pole` (štítok 14 px / 600 nad poľom, box 48 px s rámikom, chyba = rámik 2 px
 * a hláška pod poľom) s tlačidlom Zobraziť / Skryť vpravo v poli. Tlačidlo má 44 px a názov s menom poľa („Zobraziť
 * heslo – Nové heslo“), lebo na stránke býva viac polí hesla; viditeľné slovo je začiatkom názvu (WCAG 2.5.3).
 * Štítok je `label for` (tlačidlo nesmie byť vnútri štítku poľa).
 */
export function PoleHesla({ popis, napoveda, chyba, id, ref, 'aria-describedby': zvonka, ...vstup }: PoleHeslaProps) {
  const vlastne = useId()
  const idPola = id ?? vlastne
  const [viditelne, setViditelne] = useState(false)
  const popisPola = [chyba ? `${idPola}-chyba` : napoveda ? `${idPola}-napoveda` : null, zvonka].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={idPola} className={TRIEDA_STITKU}>
        {popis}
      </label>
      <span className="relative flex items-center">
        <input
          ref={ref}
          id={idPola}
          type={viditelne ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={chyba ? true : undefined}
          aria-describedby={popisPola}
          {...vstup}
          className={cx(TRIEDA_POLA, 'pr-[104px]')}
        />
        <button
          type="button"
          onClick={() => setViditelne((v) => !v)}
          aria-controls={idPola}
          aria-label={`${viditelne ? 'Skryť heslo' : 'Zobraziť heslo'} – ${popis}`}
          className="absolute right-0 min-h-11 min-w-11 rounded-xl px-3 text-sm font-bold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
        >
          {viditelne ? 'Skryť' : 'Zobraziť'}
        </button>
      </span>
      {napoveda && !chyba && (
        <span id={`${idPola}-napoveda`} className="text-sm font-medium text-ink-2">
          {napoveda}
        </span>
      )}
      {chyba && (
        <span id={`${idPola}-chyba`} className="text-sm font-semibold text-error">
          {chyba}
        </span>
      )}
    </div>
  )
}
