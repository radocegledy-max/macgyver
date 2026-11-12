import type { ReactNode } from 'react'
import { NADPIS_STRANKY } from '@/components/nastavenia/spolocne'
import type { ObrazovkaSpravy } from '@/lib/pohlady/sprava'

export type HlavickaSpravyProps = {
  /** obrazovka zo zoznamu Správy (nadpis, popis a kto ju vidí); bez nej nadpis úvodnej stránky */
  obrazovka?: Pick<ObrazovkaSpravy, 'nazov' | 'popis' | 'vidia'>
  /** nadpis a popis bez obrazovky (úvodná stránka Správy) */
  nazov?: string
  popis?: ReactNode
  /** riadok pod popisom (napr. počet používateľov, „Naposledy zmenené …“) */
  pod?: ReactNode
  /** tlačidlá vpravo od nadpisu (od 768 px), pod ním na mobile */
  akcie?: ReactNode
}

/**
 * Nadpis obrazovky Správy (rovnaký ako Výmery, Sprievodca a Prehľad zákaziek): tichý nadtitulok „Správa“ (pri
 * obrazovke iba pre Admina „· iba administrátor“), `h1` a jedna veta popisu zo zoznamu Správy. Akcie obrazovky vpravo.
 */
export function HlavickaSpravy({ obrazovka, nazov, popis, pod, akcie }: HlavickaSpravyProps) {
  const ibaAdmin = obrazovka !== undefined && obrazovka.vidia.length === 1 && obrazovka.vidia[0] === 'admin'
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-2">{obrazovka ? (ibaAdmin ? 'Správa · iba administrátor' : 'Správa') : 'Správa aplikácie'}</p>
        <h1 className={NADPIS_STRANKY}>{obrazovka?.nazov ?? nazov}</h1>
        {(obrazovka?.popis ?? popis) && <p className="mt-2 max-w-2xl text-sm text-ink-2">{obrazovka?.popis ?? popis}</p>}
        {pod}
      </div>
      {akcie && <div className="flex flex-wrap gap-2">{akcie}</div>}
    </div>
  )
}
