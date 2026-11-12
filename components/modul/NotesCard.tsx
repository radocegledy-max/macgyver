'use client'

import { useRozpocet } from '@/lib/store/react'
import { PoleTextu } from './Pole'
import { useStavba } from './StavbaKontext'

/**
 * Poznámky modulu (Main:581–588): textarea pre každú poznámku, zápis pri blur (`note:<index>`), Esc zahodí.
 * Pridanie a odobratie poznámky dizajn nemá (operácie `pridajPoznamku` / `odstranPoznamku` sú pripravené).
 */
export function NotesCard() {
  const { kod, upravy, zapis } = useStavba()
  const poznamky = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.poznamky ?? PRAZDNE)
  return (
    <section data-rise className="rounded-3xl bg-card p-5 elev-card" aria-labelledby="rz-pozn">
      <h2 id="rz-pozn" className="font-display text-lg font-bold tracking-tight">
        Poznámky
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {poznamky.map((text, i) => (
          <li key={i}>
            <label className="block">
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
          </li>
        ))}
      </ul>
    </section>
  )
}

const PRAZDNE: readonly string[] = []
