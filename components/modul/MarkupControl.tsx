'use client'

import { useId } from 'react'
import { marzaZPrirazky, pctKratko, prirazkaVPoli } from '@/lib/kalkulacia'
import { useRozpocet } from '@/lib/store/react'
import { Pole } from './Pole'
import { useKonfigurator } from './KonfiguratorKontext'

/** Značka histórie: celé ťahanie posuvníka (zmeny do 900 ms) = jeden krok Späť (Main:1630). */
export const ZNACKA_POSUVNIKA = 'mk'

/**
 * Prirážka konfigurátora (Main:411–417): posuvník 0–50 % po 0,5 a presné pole v percentách. Ťahanie posuvníka je
 * jeden krok histórie (značka `mk`); presné pole ide bez značky. Mení iba položky `inherit` (počíta engine). V skladaní
 * je v malom dialógu (interné údaje), v Tabuľke tiež.
 */
export function MarkupControl() {
  const { kod, zapis, upravy } = useKonfigurator()
  const prirazka = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.prirazka ?? '0')
  const id = useId()
  const vPoli = prirazkaVPoli(prirazka)
  // poloha posuvníka (nie peniaze): na 0,1 %, v rozsahu posuvníka
  const poloha = Math.max(0, Math.min(50, Math.round(Number(prirazka) * 1000) / 10))
  return (
    <>
      <label htmlFor={id} className="text-[13px] font-bold">
        Prirážka konfigurátora
      </label>
      <input
        id={id}
        type="range"
        min="0"
        max="50"
        step="0.5"
        value={poloha}
        disabled={!upravy}
        onChange={(e) => zapis('mk:m', e.target.value, { znacka: ZNACKA_POSUVNIKA })}
        aria-valuetext={`${vPoli} %`}
        className="h-11 min-w-36 flex-1 accent-accent disabled:cursor-default"
      />
      <label className="flex h-11 items-center gap-1 rounded-xl bg-card px-3 ramik-pola">
        <span className="sr-only">Prirážka konfigurátora presne, v percentách</span>
        <Pole
          kluc="mk:m"
          hodnota={vPoli}
          readOnly={!upravy}
          onPotvrd={(t) => zapis('mk:m', t)}
          className="w-14 bg-transparent text-right text-[14px] font-bold num"
        />
        <span className="text-[14px] text-ink-2">%</span>
      </label>
      {/* marža z predaja vedľa prirážky (kolo k25 R2) – mení sa naživo s posuvníkom */}
      <span className="text-[13px] text-ink-2 num" data-rz="marza-prirazky" aria-live="polite">
        marža z predaja <b className="font-bold text-ink">{pctKratko(marzaZPrirazky(prirazka))}</b>
      </span>
    </>
  )
}
