'use client'

import { Segmented } from '@/components/ui/Segmented'
import type { Termin } from '@/lib/kalkulacia'
import { zmenTermin } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { useKonfigurator } from './KonfiguratorKontext'

const PREDVOLENY: Termin = { rezim: 'dohoda', od: null, do: null, text: '' }

/** Text termínu „Dohodou“ (Main:595); voľný text z importu (ANALYZA E4, napr. „cca. 5 týždňov“) má prednosť. */
export function textDohody(termin: Termin): string {
  return termin.text.trim() || 'Termín bude určený vzájomnou dohodou.'
}

/**
 * Termín (Main:589–602): Dohodou / Dátumy. Dohodou ukáže text (z importu alebo predvolený), Dátumy polia Začiatok a
 * Ukončenie (`type="date"`); každá zmena je krok histórie.
 */
export function TermCard() {
  const obchod = useObchod()
  const { kod, upravy, vykonaj } = useKonfigurator()
  const termin = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.termin ?? PREDVOLENY)
  const zmen = (zmena: Partial<Termin>) => vykonaj(zmenTermin(obchod.stav().rozpocet, kod, zmena))
  return (
    <section data-rise className="rounded-3xl bg-card p-5 elev-card" aria-labelledby="rz-term">
      <h2 id="rz-term" className="font-display text-lg font-bold tracking-tight">
        Termín
      </h2>
      <Segmented<Termin['rezim']>
        label="Spôsob určenia termínu"
        value={termin.rezim}
        onChange={(rezim) => zmen({ rezim })}
        options={[
          { value: 'dohoda', label: 'Dohodou', disabled: !upravy },
          { value: 'datumy', label: 'Dátumy', disabled: !upravy },
        ]}
        className="mt-3"
      />
      {termin.rezim === 'dohoda' ? (
        <p className="mt-4 text-sm text-ink-2">{textDohody(termin)}</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs text-ink-2">Začiatok</span>
            <input
              type="date"
              value={termin.od ?? ''}
              readOnly={!upravy}
              onChange={(e) => zmen({ od: e.target.value })}
              className="mt-1 h-11 w-full rounded-xl bg-card-2 px-3 text-sm num"
            />
          </label>
          <label className="block">
            <span className="block text-xs text-ink-2">Ukončenie</span>
            <input
              type="date"
              value={termin.do ?? ''}
              readOnly={!upravy}
              onChange={(e) => zmen({ do: e.target.value })}
              className="mt-1 h-11 w-full rounded-xl bg-card-2 px-3 text-sm num"
            />
          </label>
        </div>
      )}
    </section>
  )
}
