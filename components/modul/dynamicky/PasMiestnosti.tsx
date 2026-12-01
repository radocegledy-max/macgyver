'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { EditorMiestnosti, SuhrnMiestnosti } from '@/components/miestnosti/EditorMiestnosti'
import { suhrnMiestnosti } from '@/components/miestnosti/miestnosti'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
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
 *
 * Kolo k24 (a-B4): pod 768 px je pás so štítkami zbalený na jeden riadok „14 miestností · 131,3 m² · Upraviť“ – štítky
 * domu so 14 miestnosťami by inak zabrali celú prvú obrazovku každého konfigurátora; „Upraviť“ (to isté tlačidlo ako
 * „Upraviť miestnosti“, prístupný názov celý) rozbalí editor miestností, Čitateľ má „Ukázať“ (štítky). Pri 1 024 a 1 440 px
 * bez zmeny (iba CSS, nič sa po hydratácii nemení).
 */
export function PasMiestnosti({ plochy = true, okna = true }: { plochy?: boolean; okna?: boolean }) {
  const { z, upravy, data, zmenMiestnosti, definicia } = useDynamicky()
  const id = useId()
  const [otvorene, setOtvorene] = useState(false)
  // pod 768 px zbalený riadok, kým ho Čitateľ nerozbalí (kolo k24 a-B4); s úpravami ho rozbalí editor
  const [rozbalene, setRozbalene] = useState(false)
  const bez = z.miestnosti.length === 0
  const miestnosti = [...z.miestnosti]
  // definícia bez okien (04 – vec nehľadá miestnosť s oknom): „7 miestností“, štítky bez ikony okna
  const suhrn = suhrnMiestnostiBezPloch(miestnosti, okna)
  const suhrnRef = useZvyraznenie<HTMLSpanElement>('suhrn-miestnosti-veci', suhrn)
  const inde = definicia.texty.inde ?? 'Inde'
  // zbalený riadok iba na telefóne; bez miestností a s otvoreným editorom nie
  const zbaleny = !bez && !otvorene && !rozbalene
  const kratky = zbaleny ? suhrnMiestnosti(miestnosti, z.vypocet) : null

  return (
    <section aria-labelledby={`${id}-n`} className="rounded-card bg-card p-4 ramik" data-rz="pas-miestnosti" data-plochy={plochy || undefined} data-zbaleny={zbaleny || undefined}>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        <h2 id={`${id}-n`} className={cx(NADPIS_BLOKU, zbaleny && 'max-md:sr-only')}>
          {plochy ? 'Miestnosti' : 'Miestnosti zákazky'}
        </h2>
        {kratky && (
          <span className="min-w-0 flex-1 text-[13px] font-medium text-ink-2 num md:hidden [&_strong]:font-bold [&_strong]:text-ink" data-rz="miestnosti-riadok">
            {kratky.pocet} · <strong>{kratky.podlaha}</strong>
          </span>
        )}
        {plochy ? (
          <SuhrnMiestnosti miestnosti={miestnosti} vypocet={z.vypocet} className={zbaleny ? 'max-md:hidden' : undefined} />
        ) : (
          suhrn && (
            <span ref={suhrnRef} className={cx('-mx-1 rounded-md px-1 text-[13px] font-medium text-ink-2 num', zbaleny && 'max-md:hidden')} data-rz="suhrn-miestnosti">
              {suhrn}
            </span>
          )
        )}
        {/* Čitateľ: na telefóne „Ukázať“ rozbalí štítky (úpravy nemá) */}
        {zbaleny && !upravy && (
          <Button variant="quiet" size="sm" className="-my-1 md:hidden" aria-expanded={false} aria-controls={`${id}-e`} onClick={() => setRozbalene(true)} data-rz="rozbalit-miestnosti">
            Ukázať
          </Button>
        )}
        {upravy && (
          <Button
            variant="secondary"
            size="sm"
            // v zbalenom riadku na telefóne vpravo za súhrnom, inak pod nadpisom (max-md) / vpravo (md)
            className={zbaleny ? 'ml-auto' : 'ml-auto max-md:ml-0'}
            aria-expanded={otvorene}
            aria-controls={`${id}-e`}
            onClick={() => setOtvorene((o) => !o)}
            data-rz="upravit-miestnosti"
          >
            {!plochy && !otvorene && <Icon name="ceruzka" size={16} className={zbaleny ? 'max-md:hidden' : undefined} />}
            {otvorene ? (
              'Hotovo'
            ) : bez ? (
              'Pridať miestnosti'
            ) : (
              <>
                Upraviť<span className={zbaleny ? 'max-md:sr-only' : undefined}> miestnosti</span>
              </>
            )}
          </Button>
        )}
      </div>
      {/* zbalený na telefóne: štítky iba pre čítačku (zoznam miestností ostáva v strome prístupnosti) */}
      <div id={`${id}-e`} className={cx('mt-3', zbaleny && 'max-md:sr-only')}>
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
