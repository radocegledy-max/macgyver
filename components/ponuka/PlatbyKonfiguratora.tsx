'use client'

import { useEffect, useId, useRef } from 'react'
import { Pole, PoleTextu } from '@/components/modul/Pole'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { eur, prirazkaVPoli } from '@/lib/kalkulacia'
import { odstranSplatku, pridajSplatkuDoSuctu } from '@/lib/operacie'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useUpravyKonfiguratora } from './useUpravyKonfiguratora'

/**
 * Platobné podmienky konfigurátora v Textoch ponuky (doterajšia časová os z modulu, Main:603–621): splátky s podielom
 * v % (`pl:<index>`) a sumou s DPH z enginu (každá okrem poslednej = zaokrúhlený podiel z nezaokrúhlenej sumy s DPH,
 * posledná zvyšok – ANALYZA R3) a textom, kedy sa platí (`pu:<index>`, Enter potvrdí). Súčet podielov ≠ 100 % →
 * chyba `role="alert"` z enginu („Súčet splátok je 90 %, musí byť 100 %.“). Krížik odstráni splátku, „Pridať splátku“
 * pridá novú so zvyškom do 100 %. Každá zmena je operácia (jedno Vrátiť zmenu); iba na čítanie bez úprav.
 */
export function PlatbyKonfiguratora({ kod, nazov }: { kod: string; nazov: string }) {
  const { upravy, zapis, vykonaj } = useUpravyKonfiguratora(kod)
  const obchod = useObchod()
  const id = useId()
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
    <section ref={ref} aria-labelledby={`${id}-n`} data-rz="platby-konfiguratora" data-splatky={kod}>
      <h3 id={`${id}-n`} className="text-[15px] font-semibold">
        Platobné podmienky
      </h3>
      {platby.length === 0 && !upravy && <p className="mt-1 text-sm text-ink-2">Bez splátok.</p>}
      {platby.length > 0 && (
        <ol className="mt-2 flex max-w-lg flex-col gap-3">
          {platby.map((p, i) => (
            <li key={i} className="min-w-0">
              <div className="flex items-center gap-3">
                <label className="flex h-11 items-center gap-1 rounded-xl bg-card px-3 ramik-pola has-[input:read-only]:bg-card-2">
                  <span className="sr-only">
                    Podiel {i + 1}. splátky v percentách – {nazov}
                  </span>
                  <Pole
                    kluc={`pl:${i}`}
                    hodnota={prirazkaVPoli(p.podiel)}
                    readOnly={!upravy}
                    onPotvrd={(t) => zapis(`pl:${i}`, t)}
                    className="w-10 bg-transparent text-right text-[15px] font-semibold num"
                  />
                  <span className="text-[15px] text-ink-2">%</span>
                </label>
                <span className="ml-auto font-semibold num">
                  {eur(splatky.splatky[i]?.suma ?? '0')}
                  <span className="sr-only"> s DPH</span>
                </span>
                {upravy && (
                  <Button variant="quiet" size="icon" className="-mr-2" aria-label={`Odstrániť ${i + 1}. splátku`} onClick={() => odstran(i)}>
                    <Icon name="zavriet" size={16} />
                  </Button>
                )}
              </div>
              {upravy ? (
                <label className="mt-1 block">
                  <span className="sr-only">Kedy sa platí {i + 1}. splátka</span>
                  <PoleTextu
                    kluc={`pu:${i}`}
                    hodnota={p.udalost}
                    odstavec
                    rows={1}
                    maxLength={300}
                    placeholder="napr. po dokončení prác"
                    onPotvrd={(t) => zapis(`pu:${i}`, t)}
                    className="block w-full resize-none rounded-lg bg-transparent px-1 py-1 text-sm text-ink-2 placeholder:text-ink-3"
                  />
                </label>
              ) : (
                <p className="mt-1 px-1 text-sm text-ink-2">{p.udalost}</p>
              )}
            </li>
          ))}
        </ol>
      )}
      {upravy && (
        <Button variant="quiet" size="tight" data-rz="pridat-splatku" className="-ml-2 mt-1" onClick={pridaj}>
          <Icon name="plus" size={16} />
          Pridať splátku
        </Button>
      )}
      {splatky.chyba !== null && (
        <p role="alert" className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {splatky.chyba}
        </p>
      )}
    </section>
  )
}
