'use client'

import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useRoll } from '@/lib/anim/useRoll'
import type { Cislo } from '@/lib/kalkulacia'
import { eur, prirazkaVPoli } from '@/lib/kalkulacia'
import { odstranSplatku, pridajSplatkuDoSuctu } from '@/lib/operacie'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { Pole, PoleTextu } from './Pole'
import { useKonfigurator } from './KonfiguratorKontext'

function Suma({ hodnota }: { hodnota: Cislo }) {
  const ref = useRoll<HTMLSpanElement>(hodnota, eur)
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
 *
 * Úpravy, ktoré dizajn nemá (poskladané z jeho prvkov): text udalosti splátky je viacriadkové pole (`pu:<index>`,
 * `PoleTextu` ako Poznámky) s typografiou a zalomením textu pod podielom – výška rastie s textom, Enter potvrdí;
 * krížik odstráni splátku (ghost + icon) a „Pridať splátku“ je riadok ako „Pridať položku“ (R23) – nová splátka
 * dostane zvyšok do 100 %. Každá zmena je operácia (jedno Späť); iba na čítanie bez úprav.
 */
export function PaymentsTimeline() {
  const { kod, upravy, zapis, vykonaj } = useKonfigurator()
  const obchod = useObchod()
  const platby = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.platby)
  const splatky = useVysledok((v) => v.moduly[kod]?.splatky)
  const ref = useRef<HTMLElement>(null)
  // po pridaní focus do podielu novej splátky, po odobratí na „Pridať splátku“
  const fokus = useRef<string | null>(null)
  const pocet = platby?.length ?? 0
  useEffect(() => {
    const ciel = fokus.current
    if (!ciel) return
    fokus.current = null
    ref.current?.querySelector<HTMLElement>(ciel)?.focus()
  }, [pocet])
  if (!platby || !splatky) return null

  const pridaj = () => {
    fokus.current = `[data-k="pl:${platby.length}"]`
    vykonaj(pridajSplatkuDoSuctu(obchod.stav().rozpocet, kod))
  }
  const odstran = (i: number) => {
    fokus.current = '[data-rz="pridat-splatku"]'
    vykonaj(odstranSplatku(obchod.stav().rozpocet, kod, i))
  }

  return (
    <section ref={ref} data-rise className="rounded-3xl bg-card p-5 elev-card" aria-labelledby="rz-plat">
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
                  {upravy && (
                    <Button variant="ghost" size="icon" className="-mr-2 shrink-0" aria-label={`Odstrániť ${i + 1}. splátku`} onClick={() => odstran(i)}>
                      <Icon name="zavriet" size={14} />
                    </Button>
                  )}
                </div>
                {upravy ? (
                  <label className="mt-1 block">
                    <span className="sr-only">Kedy sa platí {i + 1}. splátka</span>
                    {/* viacriadkové ako text v dizajne (Main:615): rovnaké písmo, riadkovanie a šírka, zalomí sa ako <p> */}
                    <PoleTextu
                      kluc={`pu:${i}`}
                      hodnota={p.udalost}
                      odstavec
                      rows={1}
                      maxLength={300}
                      placeholder="napr. po dokončení prác"
                      onPotvrd={(t) => zapis(`pu:${i}`, t)}
                      className="block w-full resize-none rounded-lg bg-transparent text-[13px] text-ink-2 placeholder:text-ink-3"
                    />
                  </label>
                ) : (
                  <p className="mt-1 text-[13px] text-ink-2">{p.udalost}</p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {upravy && (
        <button
          type="button"
          data-rz="pridat-splatku"
          onClick={pridaj}
          className="mt-3 flex h-11 w-full items-center gap-2 rounded-xl bg-card-2 px-3 text-[13px] font-semibold text-(--g-ink)"
        >
          <Icon name="plus" size={14} />
          Pridať splátku
        </button>
      )}
      {splatky.chyba !== null && (
        <p role="alert" className="mt-3 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {splatky.chyba}
        </p>
      )}
    </section>
  )
}
