'use client'

import { useId, useState } from 'react'
import { Segmented } from '@/components/ui/Segmented'
import type { PrehladSpotreby, SpotrebaObdobia } from '@/lib/data/jadro/nastavenia'
import { fcislo } from '@/lib/kalkulacia/format'
import { tisice } from '@/lib/nastavenia/vstupy'
import { KARTA_SPRAVY, NADPIS_KARTY } from './spolocne'

type Obdobie = 'dnes' | 'za30Dni'

/** Stĺpce ako tabuľka modulov Zhrnutia (Main:1453): 2 → md 4. */
const STLPCE = 'md:grid-cols-[minmax(0,1fr)_96px_150px_130px]'
const HLAVICKA = `mt-3 hidden items-center gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 md:grid ${STLPCE}`
const RIADOK = `grid min-h-11 grid-cols-2 items-center gap-x-3 gap-y-0.5 rounded-xl px-2 py-1.5 hover:bg-card-2 ${STLPCE}`

/** Náklad v USD: 2 – 4 desatinné miesta („0,0123 USD“, „1,50 USD“). */
function usd(x: string): string {
  return `${fcislo(x, 2, 4)} USD`
}

function Hodnoty({ s }: { s: SpotrebaObdobia }) {
  return (
    <>
      <span className="text-sm text-ink-2 num md:text-right">
        <span className="md:hidden">Volania: </span>
        {tisice(s.volania)}
      </span>
      <span className="text-right text-sm num">
        <span className="text-ink-2 md:hidden">Tokeny: </span>
        {tisice(s.tokeny)}
      </span>
      <span className="text-right text-sm font-semibold num md:text-right">{usd(s.nakladUsd)}</span>
    </>
  )
}

/**
 * Prehľad spotreby AI (PROMPT bod 6): dnes a posledných 30 dní po používateľoch – volania, tokeny (vstup + výstup +
 * cache, rovnako ako denný limit) a náklad v USD podľa cenníka Claude API. Tabuľka v štýle ModuleTable, pri 390 px
 * riadky ako dvojice hodnôt.
 */
export function SpotrebaAi({ spotreba }: { spotreba: PrehladSpotreby }) {
  const id = useId()
  const [obdobie, setObdobie] = useState<Obdobie>('dnes')
  const riadky = spotreba.pouzivatelia.filter((p) => p[obdobie].volania > 0)

  return (
    <section data-pcard aria-labelledby={`${id}-nadpis`} data-rz="spotreba-ai" className={`${KARTA_SPRAVY} mt-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-nadpis`} className={NADPIS_KARTY}>
          Spotreba AI
        </h2>
        <Segmented
          label="Obdobie spotreby"
          value={obdobie}
          onChange={setObdobie}
          options={[
            { value: 'dnes', label: 'Dnes' },
            { value: 'za30Dni', label: 'Posledných 30 dní' },
          ]}
        />
      </div>
      {riadky.length === 0 ? (
        <p role="status" className="mt-3 text-sm text-ink-2">
          {obdobie === 'dnes' ? 'Dnes AI asistenta ešte nikto nepoužil.' : 'Za posledných 30 dní AI asistenta nikto nepoužil.'}
        </p>
      ) : (
        <>
          <div aria-hidden="true" className={HLAVICKA}>
            <span>Používateľ</span>
            <span className="text-right">Volania</span>
            <span className="text-right">Tokeny</span>
            <span className="text-right">Náklad</span>
          </div>
          <ul aria-label={obdobie === 'dnes' ? 'Spotreba AI dnes' : 'Spotreba AI za posledných 30 dní'}>
            {riadky.map((p) => (
              <li key={p.id ?? 'odstraneny'} className={RIADOK}>
                <span className="col-span-2 min-w-0 md:col-span-1">
                  <span className="block truncate text-sm font-semibold">{p.meno}</span>
                  {p.email && <span className="block truncate text-xs text-ink-2">{p.email}</span>}
                </span>
                <Hodnoty s={p[obdobie]} />
              </li>
            ))}
          </ul>
          <dl className={`mt-2 grid grid-cols-2 items-center gap-x-3 rounded-2xl bg-card-2 px-4 py-3 ${STLPCE}`}>
            <dt className="col-span-2 text-sm text-ink-2 md:col-span-1">Spolu</dt>
            <dd className="contents">
              <Hodnoty s={spotreba.spolu[obdobie]} />
            </dd>
          </dl>
        </>
      )}
      <p className="mt-3 text-xs text-ink-2">
        Tokeny = vstup, výstup a cache, rovnako ako pri dennom limite. Náklad je v USD podľa cenníka Claude API. Deň sa počíta
        podľa času v Bratislave.
      </p>
    </section>
  )
}
