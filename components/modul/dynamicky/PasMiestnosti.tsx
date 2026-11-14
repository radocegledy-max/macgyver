'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { EditorMiestnosti, SuhrnMiestnosti } from '@/components/miestnosti/EditorMiestnosti'
import { Button } from '@/components/ui/Button'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { TRASY } from '@/lib/moduly'
import { useDynamicky } from './KontextDynamicky'

/**
 * Pás miestností konfigurátora (predloha `#mi`): hlavička „Miestnosti“ so súhrnom („7 miestností · **68,4 m²** podlahy
 * · **195 m²** stien“) a štítkami miestností; „Upraviť miestnosti“ / „Hotovo“ rozbalí ten istý editor miestností ako
 * v kroku 2 (`components/miestnosti/EditorMiestnosti`, §6.4). Každá zmena je dávka `operacieKonfiguratora({ miestnosti })`
 * cez `useMiestnostiZakazky` (prepočíta všetky konfigurátory; pridanie a odobratie má oznam s Vrátiť v spodnej lište).
 * Zákazka bez miestností: veta, odkaz na krok 2 a pridanie priamo tu.
 */
export function PasMiestnosti() {
  const { z, upravy, data, zmenMiestnosti } = useDynamicky()
  const id = useId()
  const [otvorene, setOtvorene] = useState(false)
  const bez = z.miestnosti.length === 0
  const miestnosti = [...z.miestnosti]

  return (
    <section aria-labelledby={`${id}-n`} className="rounded-card bg-card p-4 ramik" data-rz="pas-miestnosti">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
          Miestnosti
        </h2>
        <SuhrnMiestnosti miestnosti={miestnosti} vypocet={z.vypocet} />
        {upravy && (
          <Button variant="secondary" size="sm" className="ml-auto max-md:ml-0" aria-expanded={otvorene} aria-controls={`${id}-e`} onClick={() => setOtvorene((o) => !o)} data-rz="upravit-miestnosti">
            {otvorene ? 'Hotovo' : bez ? 'Pridať miestnosti' : 'Upraviť miestnosti'}
          </Button>
        )}
      </div>
      <div id={`${id}-e`} className="mt-3">
        {bez && !otvorene ? (
          <p className="text-[13px] text-ink-2" data-rz="bez-miestnosti">
            Zákazka zatiaľ nemá miestnosti – konfigurátor z nich počíta plochy.{' '}
            <Link href={TRASY.vymery} className="font-bold text-accent-ink underline-offset-2 hover:underline">
              Zadať miestnosti v kroku 2
            </Link>
          </p>
        ) : (
          <EditorMiestnosti
            miestnosti={miestnosti}
            vypocet={z.vypocet}
            sablona={data.konfigurator.sablonaMiestnosti}
            upravy={upravy}
            onZmena={zmenMiestnosti}
            zbalene={!otvorene}
            suhrn={false}
          />
        )}
      </div>
    </section>
  )
}
