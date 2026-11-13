'use client'

import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import type { PohladSkupiny } from '@/lib/pohlady/rozcestnik'

export type HeroProps = {
  /** „2026-001 · VZOR – s klimatizáciami · verzia 1“ */
  zakazka: string
  /** skupiny, ktoré majú na rozcestníku aspoň jednu dlaždicu (odkazy na ne) – v Koncepte 3 sa už neukazujú */
  skupiny: readonly Pick<PohladSkupiny, 'kluc' | 'nazov'>[]
  dopyt: string
  onDopyt: (dopyt: string) => void
}

/**
 * Hlavička rozcestníka (DOČASNE – kým ďalšia fáza nepostaví krok 1): tichý riadok zákazky, nadpis „Vyberte
 * konfigurátor“ (`h1`, 30 px), jedna veta a hľadanie konfigurátora. Bez 3D makety a ozdobného nadpisu (Koncept 3 §5).
 */
export function Hero({ zakazka, dopyt, onDopyt }: HeroProps) {
  return (
    <section data-rz="hero" aria-labelledby="rz-nadpis" className="pt-8 md:pt-10">
      <HlavickaObrazovky
        id="rz-nadpis"
        nadtitul={<>Zákazka {zakazka.replace(/verzia (\d+)/, 'verzia $1')}</>}
        nadpis="Vyberte konfigurátor"
        popis="Každý konfigurátor poskladá z cenníka firmy svoju časť ponuky pre klienta."
      />
      <label className="relative mt-6 block w-full md:w-80">
        <span className="sr-only">Hľadať konfigurátor</span>
        <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input type="search" value={dopyt} onChange={(e) => onDopyt(e.target.value)} placeholder="Hľadať konfigurátor" className={`${TRIEDA_POLA} pl-11`} />
      </label>
    </section>
  )
}
