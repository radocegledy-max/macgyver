'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { EditorMiestnosti, SuhrnMiestnosti } from '@/components/miestnosti/EditorMiestnosti'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { suhrnMiestnostiBezPloch } from '@/lib/konfigurator/dynamicky/pohlad'
import { TRASY } from '@/lib/moduly'
import { useDynamicky } from './KontextDynamicky'

/**
 * Pás miestností konfigurátora (predloha `#mi`): hlavička „Miestnosti“ so súhrnom („7 miestností · **68,4 m²** podlahy
 * · **195 m²** stien“) a štítkami miestností; „Upraviť miestnosti“ / „Hotovo“ rozbalí ten istý editor miestností ako
 * v kroku 2 (`components/miestnosti/EditorMiestnosti`, §6.4). Každá zmena je dávka `operacieKonfiguratora({ miestnosti })`
 * cez `useMiestnostiZakazky` (prepočíta všetky konfigurátory; pridanie a odobratie má oznam s Vrátiť v spodnej lište).
 * Zákazka bez miestností: veta, odkaz na krok 2 a pridanie priamo tu.
 *
 * Definícia bez plôch (03 – veci po miestnostiach, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §10.1 bod 14): „Miestnosti
 * zákazky · 7 miestností · 4 s oknom“, zbalené štítky s ikonou okna; rozbalený je ten istý editor ako v 01. Bez
 * miestností veta, že kusy pôjdu pod „Inde“, a „Pridať miestnosti“ (šablóny zo Správy).
 */
export function PasMiestnosti({ plochy = true, okna = true }: { plochy?: boolean; okna?: boolean }) {
  const { z, upravy, data, zmenMiestnosti, definicia } = useDynamicky()
  const id = useId()
  const [otvorene, setOtvorene] = useState(false)
  const bez = z.miestnosti.length === 0
  const miestnosti = [...z.miestnosti]
  // definícia bez okien (04 – vec nehľadá miestnosť s oknom): „7 miestností“, štítky bez ikony okna
  const suhrn = suhrnMiestnostiBezPloch(miestnosti, okna)
  const suhrnRef = useZvyraznenie<HTMLSpanElement>('suhrn-miestnosti-veci', suhrn)
  const inde = definicia.texty.inde ?? 'Inde'

  return (
    <section aria-labelledby={`${id}-n`} className="rounded-card bg-card p-4 ramik" data-rz="pas-miestnosti" data-plochy={plochy || undefined}>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
          {plochy ? 'Miestnosti' : 'Miestnosti zákazky'}
        </h2>
        {plochy ? (
          <SuhrnMiestnosti miestnosti={miestnosti} vypocet={z.vypocet} />
        ) : (
          suhrn && (
            <span ref={suhrnRef} className="-mx-1 rounded-md px-1 text-[13px] font-medium text-ink-2 num" data-rz="suhrn-miestnosti">
              {suhrn}
            </span>
          )
        )}
        {upravy && (
          <Button variant="secondary" size="sm" className="ml-auto max-md:ml-0" aria-expanded={otvorene} aria-controls={`${id}-e`} onClick={() => setOtvorene((o) => !o)} data-rz="upravit-miestnosti">
            {!plochy && !otvorene && <Icon name="ceruzka" size={16} />}
            {otvorene ? 'Hotovo' : bez ? 'Pridať miestnosti' : 'Upraviť miestnosti'}
          </Button>
        )}
      </div>
      <div id={`${id}-e`} className="mt-3">
        {bez && !otvorene ? (
          plochy ? (
            <p className="text-[13px] text-ink-2" data-rz="bez-miestnosti">
              Zákazka zatiaľ nemá miestnosti – konfigurátor z nich počíta plochy.{' '}
              <Link href={TRASY.vymery} className="font-bold text-accent-ink underline-offset-2 hover:underline">
                Zadať miestnosti v kroku 2
              </Link>
            </p>
          ) : (
            <p className="text-[13px] text-ink-2" data-rz="bez-miestnosti">
              Zákazka zatiaľ nemá miestnosti – veci sa dajú pridať aj tak, kusy pôjdu pod „{inde}“.{upravy && ' Po pridaní miestností ich rozmiestnite ťuknutím.'}
            </p>
          )
        ) : !plochy && !otvorene ? (
          <ul aria-label="Miestnosti zákazky" className="flex flex-wrap gap-1.5" data-rz="stitky-miestnosti">
            {miestnosti.map((m) => (
              <li
                key={m.kod}
                data-miestnost={m.kod}
                className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full bg-pas px-2.5 text-[12.5px] font-medium text-ink-2 ramik"
                title={okna && m.okna > 0 ? 'má okno' : undefined}
              >
                {okna && m.okna > 0 && <Icon name="okno" size={14} aria-hidden="true" />}
                {m.nazov}
                {okna && m.okna > 0 && <span className="sr-only"> (má okno)</span>}
              </li>
            ))}
          </ul>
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
