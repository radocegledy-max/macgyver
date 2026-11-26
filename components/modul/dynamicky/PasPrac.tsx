'use client'

import { useId, useMemo } from 'react'
import { ButtonLink } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { pasPrac, type CipPrace, type PasPracPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { VypocetSlovami } from './VypocetSlovami'

/**
 * Pás „Práce zo Stavby – práca“ (docs/KONFIGURATOR-MATERIAL.md §6, ukážka `htmlPrace`): materiál 02 sa skladá z prác
 * prvého konfigurátora – box so súhrnom („10 prác · materiál pri **2** z 9“), čipmi prác s množstvom (vzhľad štítkov
 * pásu miestností) a „Upraviť práce“ (odkaz na krok prvej práce v 01). Bez prác veta. Zmena práce v 01 čip zvýrazní.
 */
export function PasPrac() {
  const { z, prace } = useDynamicky()
  const pasy = useMemo(() => pasPrac(z, prace), [z, prace])
  return (
    <>
      {pasy.map((p) => (
        <Pas key={p.kod} p={p} />
      ))}
    </>
  )
}

function Pas({ p }: { p: PasPracPohladu }) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-n`} className="rounded-card bg-card p-4 ramik" data-rz="pas-prac" data-zdroj={p.kod}>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
          {p.nadpis}
        </h2>
        {p.suhrn && <VypocetSlovami casti={p.suhrn} className="text-[13px] font-medium text-ink-2" rz="suhrn-prac" />}
        <ButtonLink href={p.upravit} variant="secondary" size="sm" className="ml-auto max-md:ml-0" data-rz="upravit-prace">
          <Icon name="ceruzka" size={16} />
          Upraviť práce
        </ButtonLink>
      </div>
      {p.cipy.length > 0 ? (
        <ul aria-label="Práce" className="mt-3 flex flex-wrap gap-1.5">
          {p.cipy.map((c) => (
            <CipPrace key={c.kluc} c={c} />
          ))}
        </ul>
      ) : (
        <p className="mt-2.5 text-[13px] text-ink-2" data-rz="bez-prac">
          {p.prazdne}
        </p>
      )}
    </section>
  )
}

function CipPrace({ c }: { c: CipPrace }) {
  const ref = useZvyraznenie<HTMLLIElement>(`pc:${c.kluc}`, c.mnozstvo)
  return (
    <li
      ref={ref}
      data-praca={c.kluc}
      data-material={c.material || undefined}
      className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full bg-pas px-2.5 text-[12.5px] font-medium text-ink-2 ramik num"
    >
      {c.nazov} <strong className="font-bold text-ink">{c.mnozstvo}</strong>
      {c.material && <span className="sr-only"> – materiál pridaný</span>}
    </li>
  )
}
