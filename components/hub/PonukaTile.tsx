import Link from 'next/link'
import { cx } from '@/components/ui/cx'

export type PonukaTileProps = {
  href: string
  /** „12 konfigurátorov v ponuke“ / „Zatiaľ nič v ponuke“ */
  stav: string
  /** zatiaľ nič v ponuke – tichší stav (prázdna bodka ako „Nič nevybrané“ na dlaždici) */
  prazdna: boolean
}

/**
 * Dlaždica-akcia „Ponuka pre klienta“ na konci rozcestníka (DOČASNE – v Koncepte 3 je Ponuka krok 4 v páse krokov):
 * tichá plocha, názov, jedna veta a tichý stav, koľko konfigurátorov ponuka obsahuje. Bez súm a bez obrázka makety.
 */
export function PonukaTile({ href, stav, prazdna }: PonukaTileProps) {
  return (
    <div data-bunka className="relative">
      <Link href={href} data-tile="ponuka" className="flex h-full flex-col justify-center rounded-card bg-card-2 p-4 text-left transition-colors duration-150 hover:bg-card-3">
        <span data-num className="block text-[13px] font-semibold text-ink-2">
          Výstup zákazky
        </span>
        <span className="block text-[15px] font-semibold">Ponuka pre klienta</span>
        <span className="mt-1 block text-[13px] text-ink-2">Náhľad, kontrola pred odoslaním a PDF.</span>
        <span data-stav className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
          <span aria-hidden="true" className={cx('size-2 shrink-0 rounded-full', prazdna ? 'border-[1.5px] border-current' : 'bg-accent')} />
          {stav}
        </span>
      </Link>
    </div>
  )
}
