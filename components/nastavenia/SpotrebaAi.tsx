'use client'

import { useState } from 'react'
import { cx } from '@/components/ui/cx'
import { Segmented } from '@/components/ui/Segmented'
import { TABULKA, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import type { PrehladSpotreby, SpotrebaObdobia } from '@/lib/data/jadro/nastavenia'
import { fcislo } from '@/lib/kalkulacia/format'
import { tisice } from '@/lib/nastavenia/vstupy'
import { BoxCasti } from './spolocne'

type Obdobie = 'dnes' | 'za30Dni'

/** Náklad v USD: 2 – 4 desatinné miesta („0,0123 USD“, „1,50 USD“). */
function usd(x: string): string {
  return `${fcislo(x, 2, 4)} USD`
}

/** Bunky volaní, tokenov a nákladu (riadok používateľa aj súčet). */
function Hodnoty({ s, spolu = false }: { s: SpotrebaObdobia; spolu?: boolean }) {
  return (
    <>
      <TabulkaBunka cislo className={spolu ? 'font-extrabold' : 'font-medium'}>
        {tisice(s.volania)}
      </TabulkaBunka>
      <TabulkaBunka cislo className={spolu ? 'font-extrabold' : 'font-medium'}>
        {tisice(s.tokeny)}
      </TabulkaBunka>
      <TabulkaBunka cislo className="text-[15px] font-extrabold">
        {usd(s.nakladUsd)}
      </TabulkaBunka>
    </>
  )
}

/**
 * Spotreba AI (PROMPT bod 6) ako tabuľka v boxe časti (Vzhľad B): dnes a posledných 30 dní po používateľoch –
 * volania, tokeny (vstup + výstup + cache, rovnako ako denný limit) a náklad v USD podľa cenníka Claude API; súčet
 * v pätke tabuľky na ploche hlavičky. Prepínač obdobia je v hlavičke boxu. Široká tabuľka sa na mobile posúva vo
 * vlastnom boxe (stránka nepretečie).
 */
export function SpotrebaAi({ spotreba }: { spotreba: PrehladSpotreby }) {
  const [obdobie, setObdobie] = useState<Obdobie>('dnes')
  const riadky = spotreba.pouzivatelia.filter((p) => p[obdobie].volania > 0)
  const nazov = obdobie === 'dnes' ? 'Spotreba AI dnes' : 'Spotreba AI za posledných 30 dní'

  return (
    <BoxCasti
      id="spotreba"
      nadpis="Spotreba"
      popis="Volania, tokeny a náklad asistenta po používateľoch."
      data-rz="spotreba-ai"
      className="mt-8"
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
        <p role="status" className="mx-5 mt-5 rounded-xl bg-hlavicka px-4 py-3 text-sm font-medium text-ink-2 ramik">
          {obdobie === 'dnes' ? 'Dnes AI asistenta ešte nikto nepoužil.' : 'Za posledných 30 dní AI asistenta nikto nepoužil.'}
        </p>
      ) : (
        // posúvaná tabuľka bez ovládacích prvkov: zastávka Tab s názvom (posun šípkami – WCAG 2.1.1)
        <div role="region" aria-label={nazov} tabIndex={0} className={cx(TABULKA.posun, 'focus-visible:outline-offset-[-2px]')}>
          <table className="w-full min-w-[32rem] border-collapse text-left" aria-label={nazov}>
            <TabulkaHlavicka>
              <TabulkaStlpec>Používateľ</TabulkaStlpec>
              <TabulkaStlpec cislo>Volania</TabulkaStlpec>
              <TabulkaStlpec cislo>Tokeny</TabulkaStlpec>
              <TabulkaStlpec cislo>Náklad</TabulkaStlpec>
            </TabulkaHlavicka>
            <tbody>
              {riadky.map((p) => (
                <TabulkaRiadok key={p.id ?? 'odstraneny'}>
                  <th scope="row" className={cx(TABULKA.bunka, 'text-left font-normal')}>
                    <span className="block text-[15px] font-bold text-ink">{p.meno}</span>
                    {p.email && <span className="block text-sm font-medium text-ink-2 [overflow-wrap:anywhere]">{p.email}</span>}
                  </th>
                  <Hodnoty s={p[obdobie]} />
                </TabulkaRiadok>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-hlavicka">
                <th scope="row" className={cx(TABULKA.bunka, 'text-left font-extrabold')}>
                  Spolu
                </th>
                <Hodnoty s={spotreba.spolu[obdobie]} spolu />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className={cx('px-5 pb-[18px] text-sm font-medium text-ink-2', riadky.length === 0 ? 'pt-3' : 'border-t border-line-2 pt-3')}>
        Tokeny = vstup, výstup a cache, rovnako ako pri dennom limite. Náklad je v USD podľa cenníka Claude API. Deň sa počíta podľa času v Bratislave.
      </p>
    </BoxCasti>
  )
}
