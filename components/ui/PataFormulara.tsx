import type { ReactNode } from 'react'
import { Button } from './Button'
import { cx } from './cx'
import { RiadokStavu, type Hlasenie } from './RiadokStavu'

export type PataFormularaProps = {
  /** text tlačidla uloženia (Uložiť …) */
  tlacidlo: ReactNode
  hlasenie: Hlasenie | null
  /** formulár má neuložené zmeny – tlačidlo je vtedy hlavné (akcent), inak vedľajšie */
  zmenene?: boolean
  /** vedľajšie tlačidlá (Zrušiť) – stoja vľavo od Uložiť */
  dalsie?: ReactNode
  className?: string
}

/**
 * Pätka formulára v boxe (Správa, Firma, AI, nastavenie konfigurátora) – to isté pravidlo ako pätka dialógu
 * (`Dialog paticka`) a spodná lišta predlohy: **stav vľavo, tlačidlá vpravo, vedľajšie vľavo od hlavného**. Linka
 * `line-2` cez celú šírku boxu (ako pätka tabuľky predlohy), odsadenie 12 × 20 px. Vľavo „Neuložené zmeny“ s bodkou
 * upozornenia, pod riadkom riadok stavu. Uložiť je **hlavné tlačidlo iba vtedy, keď je čo uložiť** – na obrazovke
 * s viacerými formulármi tak nie sú dve hlavné tlačidlá naraz (§2: najviac jedno). Počas ukladania nereaguje.
 *
 * ```tsx
 * <form aria-label="Údaje firmy" onSubmit={…}>
 *   <TeloBoxu>…polia…</TeloBoxu>
 *   <PataFormulara tlacidlo="Uložiť údaje firmy" hlasenie={h} zmenene={z} />
 * </form>
 * ```
 */
export function PataFormulara({ tlacidlo, hlasenie, zmenene = false, dalsie, className }: PataFormularaProps) {
  const pracuje = hlasenie?.druh === 'pracuje'
  return (
    <div data-pata-formulara="" className={cx('border-t border-line-2 px-5 py-3', className)}>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        {zmenene && (
          <span className="mr-auto inline-flex items-center gap-2 text-[13px] font-bold text-warn-ink" data-rz="neulozene">
            <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
            Neuložené zmeny
          </span>
        )}
        {dalsie}
        <Button type="submit" variant={zmenene ? 'primary' : 'secondary'} size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
          {tlacidlo}
        </Button>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}
