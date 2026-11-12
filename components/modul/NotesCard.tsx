'use client'

import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { odstranPoznamku, pridajPoznamku } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { PoleTextu } from './Pole'
import { useKonfigurator } from './KonfiguratorKontext'

/**
 * Poznámky modulu (Main:581–588): textarea pre každú poznámku, zápis pri blur (`note:<index>`), Esc zahodí.
 * Pridanie a odobratie poznámky dizajn nemá – poskladané z jeho prvkov: „Pridať poznámku“ ako riadok „Pridať položku“
 * v sekcii (R23) a krížik ako tlačidlo Zavrieť (ghost + icon). Každá zmena je operácia (jedno Späť); v režime iba na
 * čítanie tlačidlá nie sú.
 */
export function NotesCard() {
  const { kod, upravy, zapis, vykonaj } = useKonfigurator()
  const obchod = useObchod()
  const poznamky = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.poznamky ?? PRAZDNE)
  const ref = useRef<HTMLElement>(null)
  // po pridaní sa focus presunie do novej poznámky, po odobratí na „Pridať poznámku“
  const fokus = useRef<string | null>(null)
  useEffect(() => {
    const ciel = fokus.current
    if (!ciel) return
    fokus.current = null
    ref.current?.querySelector<HTMLElement>(ciel)?.focus()
  }, [poznamky.length])

  const pridaj = () => {
    fokus.current = `[data-k="note:${poznamky.length}"]`
    vykonaj(pridajPoznamku(obchod.stav().rozpocet, kod))
  }
  const odstran = (i: number) => {
    fokus.current = '[data-rz="pridat-poznamku"]'
    vykonaj(odstranPoznamku(obchod.stav().rozpocet, kod, i))
  }

  return (
    <section ref={ref} data-rise className="rounded-3xl bg-card p-5 elev-card" aria-labelledby="rz-pozn">
      <h2 id="rz-pozn" className="font-display text-lg font-bold tracking-tight">
        Poznámky
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {poznamky.map((text, i) => (
          <li key={i} className="flex items-start gap-1">
            <label className="block min-w-0 flex-1">
              <span className="sr-only">Poznámka {i + 1}</span>
              <PoleTextu
                kluc={`note:${i}`}
                hodnota={text}
                rows={2}
                readOnly={!upravy}
                onPotvrd={(t) => zapis(`note:${i}`, t)}
                className="block min-h-11 w-full resize-none rounded-xl bg-card-2 px-3 py-2.5 text-sm leading-5"
              />
            </label>
            {upravy && (
              <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Odstrániť poznámku ${i + 1}`} onClick={() => odstran(i)}>
                <Icon name="zavriet" size={14} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {upravy && (
        <button
          type="button"
          data-rz="pridat-poznamku"
          onClick={pridaj}
          className="mt-2 flex h-11 w-full items-center gap-2 rounded-xl bg-card-2 px-3 text-[13px] font-semibold text-(--g-ink)"
        >
          <Icon name="plus" size={14} />
          Pridať poznámku
        </button>
      )}
    </section>
  )
}

const PRAZDNE: readonly string[] = []
