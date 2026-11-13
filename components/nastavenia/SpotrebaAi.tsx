'use client'

import { useState } from 'react'
import { BoxTabulky, CastSpravy, PrazdnySpravy, TABULKA } from '@/components/sprava/prvky'
import { cx } from '@/components/ui/cx'
import { Segmented } from '@/components/ui/Segmented'
import type { PrehladSpotreby, SpotrebaObdobia } from '@/lib/data/jadro/nastavenia'
import { fcislo } from '@/lib/kalkulacia/format'
import { tisice } from '@/lib/nastavenia/vstupy'

type Obdobie = 'dnes' | 'za30Dni'

/** Náklad v USD: 2 – 4 desatinné miesta („0,0123 USD“, „1,50 USD“). */
function usd(x: string): string {
  return `${fcislo(x, 2, 4)} USD`
}

/** Bunky volaní, tokenov a nákladu (riadok používateľa aj súčet). */
function Hodnoty({ s }: { s: SpotrebaObdobia }) {
  return (
    <>
      <td className={cx(TABULKA.bunka, TABULKA.cislo)}>{tisice(s.volania)}</td>
      <td className={cx(TABULKA.bunka, TABULKA.cislo)}>{tisice(s.tokeny)}</td>
      <td className={cx(TABULKA.bunka, TABULKA.cislo, 'font-semibold')}>{usd(s.nakladUsd)}</td>
    </>
  )
}

/**
 * Spotreba AI (PROMPT bod 6): dnes a posledných 30 dní po používateľoch – volania, tokeny (vstup + výstup + cache,
 * rovnako ako denný limit) a náklad v USD podľa cenníka Claude API; súčet v pätke tabuľky. Široká tabuľka sa na mobile
 * posúva vo vlastnom boxe.
 */
export function SpotrebaAi({ spotreba }: { spotreba: PrehladSpotreby }) {
  const [obdobie, setObdobie] = useState<Obdobie>('dnes')
  const riadky = spotreba.pouzivatelia.filter((p) => p[obdobie].volania > 0)
  const nazov = obdobie === 'dnes' ? 'Spotreba AI dnes' : 'Spotreba AI za posledných 30 dní'

  return (
    <CastSpravy
      id="spotreba"
      nadpis="Spotreba"
      popis="Volania, tokeny a náklad asistenta po používateľoch."
      data-rz="spotreba-ai"
      akcie={
        <Segmented
          label="Obdobie spotreby"
          value={obdobie}
          onChange={setObdobie}
          options={[
            { value: 'dnes', label: 'Dnes' },
            { value: 'za30Dni', label: 'Posledných 30 dní' },
          ]}
        />
      }
    >
      {riadky.length === 0 ? (
        <PrazdnySpravy text={obdobie === 'dnes' ? 'Dnes AI asistenta ešte nikto nepoužil.' : 'Za posledných 30 dní AI asistenta nikto nepoužil.'} />
      ) : (
        <BoxTabulky nazov={nazov}>
          <table className={cx(TABULKA.tabulka, 'min-w-[32rem]')} aria-label={nazov}>
            <thead>
              <tr>
                <th scope="col" className={TABULKA.hlavicka}>
                  Používateľ
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'text-right')}>
                  Volania
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'text-right')}>
                  Tokeny
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'text-right')}>
                  Náklad
                </th>
              </tr>
            </thead>
            <tbody>
              {riadky.map((p) => (
                <tr key={p.id ?? 'odstraneny'} className={TABULKA.riadok}>
                  <th scope="row" className={cx(TABULKA.bunka, 'text-left font-normal')}>
                    <span className="block font-semibold">{p.meno}</span>
                    {p.email && <span className="block text-sm text-ink-2 [overflow-wrap:anywhere]">{p.email}</span>}
                  </th>
                  <Hodnoty s={p[obdobie]} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={cx(TABULKA.riadok, 'font-semibold')}>
                <th scope="row" className={cx(TABULKA.bunka, 'text-left')}>
                  Spolu
                </th>
                <Hodnoty s={spotreba.spolu[obdobie]} />
              </tr>
            </tfoot>
          </table>
        </BoxTabulky>
      )}
      <p className="mt-3 max-w-2xl text-sm text-ink-2">
        Tokeny = vstup, výstup a cache, rovnako ako pri dennom limite. Náklad je v USD podľa cenníka Claude API. Deň sa počíta podľa času v Bratislave.
      </p>
    </CastSpravy>
  )
}
