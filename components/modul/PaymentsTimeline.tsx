'use client'

import { useRoll } from '@/lib/anim/useRoll'
import type { Cislo } from '@/lib/kalkulacia'
import { eur, prirazkaVPoli } from '@/lib/kalkulacia'
import { eurPretocenia } from '@/lib/konfigurator/riadok'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { Pole } from './Pole'
import { useStavba } from './StavbaKontext'

function Suma({ hodnota }: { hodnota: Cislo }) {
  const ref = useRoll<HTMLSpanElement>(hodnota, eurPretocenia)
  return (
    <span ref={ref} className="ml-auto font-display text-base font-bold num">
      {eur(hodnota)}
    </span>
  )
}

/**
 * Platobné podmienky (Main:603–621): časová os splátok s podielom v % (`pl:<index>`) a sumou s DPH z enginu
 * (každá okrem poslednej = zaokrúhlený podiel z nezaokrúhlenej sumy s DPH, posledná zvyšok – ANALYZA R3). Súčet
 * podielov ≠ 100 % → chyba `role="alert"` z enginu („Súčet splátok je 90 %, musí byť 100 %.“).
 */
export function PaymentsTimeline() {
  const { kod, upravy, zapis } = useStavba()
  const platby = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.platby)
  const splatky = useVysledok((v) => v.moduly[kod]?.splatky)
  if (!platby || !splatky) return null
  return (
    <section data-rise className="rounded-3xl bg-card p-5 elev-card" aria-labelledby="rz-plat">
      <h2 id="rz-plat" className="font-display text-lg font-bold tracking-tight">
        Platobné podmienky
      </h2>
      <ol className="mt-4 flex flex-col">
        {platby.map((p, i) => {
          const posledna = i === platby.length - 1
          const suma = splatky.splatky[i]?.suma ?? '0'
          return (
            <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
              <span aria-hidden="true" className={posledna ? 'hidden' : 'absolute bottom-0 left-[6px] top-7 w-0.5 bg-line'}></span>
              <span aria-hidden="true" className="relative mt-3.5 size-3.5 shrink-0 rounded-full bg-(--g) ring-4 ring-card"></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <label className="flex h-11 items-center gap-1 rounded-xl bg-card-2 px-2.5">
                    <span className="sr-only">Podiel {i + 1}. splátky v percentách</span>
                    <Pole
                      kluc={`pl:${i}`}
                      hodnota={prirazkaVPoli(p.podiel)}
                      readOnly={!upravy}
                      onPotvrd={(t) => zapis(`pl:${i}`, t)}
                      className="w-10 bg-transparent text-right text-sm font-semibold num"
                    />
                    <span className="text-sm text-ink-2">%</span>
                  </label>
                  <Suma hodnota={suma} />
                </div>
                <p className="mt-1 text-[13px] text-ink-2">{p.udalost}</p>
              </div>
            </li>
          )
        })}
      </ol>
      {splatky.chyba !== null && (
        <p role="alert" className="mt-3 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {splatky.chyba}
        </p>
      )}
    </section>
  )
}
