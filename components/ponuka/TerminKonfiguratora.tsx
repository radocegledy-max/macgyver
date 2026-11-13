'use client'

import { useId } from 'react'
import { PoleDatumu } from '@/components/ui/PoleDatumu'
import { Segmented } from '@/components/ui/Segmented'
import type { Termin } from '@/lib/kalkulacia'
import { zmenTermin } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { useUpravyKonfiguratora } from './useUpravyKonfiguratora'

const PREDVOLENY: Termin = { rezim: 'dohoda', od: null, do: null, text: '' }

/** Box poľa dátumu (Koncept 3: biela plocha s rámikom poľa, 48 px, polomer 12 px). */
const POLE_TERMINU = 'mt-1.5 h-12 w-full rounded-xl bg-card pl-3.5 ramik-pola'

/** Text termínu „Dohodou“ (Main:595); voľný text z importu (ANALYZA E4, napr. „cca. 5 týždňov“) má prednosť. */
export function textDohody(termin: Termin): string {
  return termin.text.trim() || 'Termín bude určený vzájomnou dohodou.'
}

/**
 * Termín konfigurátora v Textoch ponuky (doterajšia karta Termín z modulu, Main:589–602): Dohodou / Dátumy. Dohodou
 * ukáže text (z importu alebo predvolený), Dátumy polia Začiatok a Ukončenie (`PoleDatumu` – D. M. RRRR s kalendárom);
 * každá platná zmena je krok histórie, neplatný dátum iba hláška pri poli. Ukončenie nesmie byť pred začiatkom.
 */
export function TerminKonfiguratora({ kod, nazov }: { kod: string; nazov: string }) {
  const obchod = useObchod()
  const { upravy, vykonaj } = useUpravyKonfiguratora(kod)
  const termin = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.termin ?? PREDVOLENY)
  const zmen = (zmena: Partial<Termin>) => vykonaj(zmenTermin(obchod.stav().rozpocet, kod, zmena))
  const id = useId()
  return (
    <section aria-labelledby={`${id}-n`} data-rz="termin-konfiguratora">
      <h3 id={`${id}-n`} className="text-[15px] font-semibold">
        Termín
      </h3>
      <Segmented<Termin['rezim']>
        label={`Spôsob určenia termínu – ${nazov}`}
        value={termin.rezim}
        onChange={(rezim) => zmen({ rezim })}
        options={[
          { value: 'dohoda', label: 'Dohodou', disabled: !upravy },
          { value: 'datumy', label: 'Dátumy', disabled: !upravy },
        ]}
        className="mt-2 max-w-xs"
      />
      {termin.rezim === 'dohoda' ? (
        <p className="mt-3 text-[15px] text-ink-2">{textDohody(termin)}</p>
      ) : (
        <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor={`${id}-od`} className="block text-sm font-semibold">
              Začiatok
            </label>
            <PoleDatumu
              id={`${id}-od`}
              value={termin.od ?? ''}
              max={termin.do ?? undefined}
              readOnly={!upravy}
              onChange={(od) => zmen({ od })}
              className={POLE_TERMINU}
              triedaPola="text-[15px] num"
              nazovKalendara="Vybrať začiatok v kalendári"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${id}-do`} className="block text-sm font-semibold">
              Ukončenie
            </label>
            <PoleDatumu
              id={`${id}-do`}
              value={termin.do ?? ''}
              min={termin.od ?? undefined}
              readOnly={!upravy}
              onChange={(hodnota) => zmen({ do: hodnota })}
              className={POLE_TERMINU}
              triedaPola="text-[15px] num"
              nazovKalendara="Vybrať ukončenie v kalendári"
            />
          </div>
        </div>
      )}
    </section>
  )
}
