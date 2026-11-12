'use client'

import { animate } from 'animejs'
import { useEffect, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { useAnime } from '@/lib/anim/useAnime'
import { useVratenie, zrusVratenie } from '@/lib/sprievodca/vratenie'
import { useObchod, useRozpocet } from '@/lib/store/react'

const AKCIA = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold underline underline-offset-2'

type Stav = { druh: 'vracia' | 'vratene' | 'chyba'; text: string }

/**
 * Nenápadná hláška na rozcestníku hneď po založení rozpočtu zo sprievodcu: „Rozpočet založený podľa plánu“ so „Späť“,
 * ktoré plán jedným krokom vráti (`obchod.vykonaj(inverzne)` – jedna dávka; nová zákazka ostane prázdna, aktívna).
 * Dizajn ju nemá – tichý riadok `role="status"` ako hlášky ukladania (R28), nad hero rozcestníka.
 *
 * Ukáže sa iba nad zákazkou, ktorú sprievodca práve založil (`verziaId` zo servera), kým v nej nikto nič nezmenil.
 */
export function HlaskaPlanu({ verziaId }: { verziaId: string }) {
  const vratenie = useVratenie()
  const obchod = useObchod()
  const zmeny = useRozpocet((s) => s.historia.spat + s.historia.znova)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const [stav, setStav] = useState<Stav | null>(null)
  const nasa = vratenie !== null && vratenie.verziaId === verziaId

  // iná zmena v novej zákazke → vrátiť plán jedným krokom už nejde (Späť je v konfigurátore)
  useEffect(() => {
    if (nasa && stav === null && zmeny > 0) zrusVratenie()
  }, [nasa, stav, zmeny])

  const viditelna = (nasa && upravy) || stav !== null
  const { ref } = useAnime<HTMLDivElement>(
    ({ koren }) => {
      if (viditelna) animate(koren, { opacity: [0, 1], y: [8, 0], duration: 220, ease: 'outCubic' })
    },
    [viditelna],
  )

  async function spat() {
    if (!vratenie) return
    const v = obchod.vykonaj(vratenie.inverzne)
    zrusVratenie()
    if (!v.ok) {
      setStav({ druh: 'chyba', text: `Plán sa nepodarilo vrátiť: ${v.chyba}` })
      return
    }
    setStav({ druh: 'vracia', text: 'Vraciam plán…' })
    await obchod.cakajNaUlozenie()
    const u = obchod.stav().ukladanie
    setStav(u.stav === 'ulozene' ? { druh: 'vratene', text: 'Plán je vrátený – rozpočet je prázdny.' } : { druh: 'chyba', text: u.sprava })
  }

  function zavriet() {
    zrusVratenie()
    setStav(null)
  }

  const text = stav?.text ?? 'Rozpočet založený podľa plánu'
  return (
    <div role="status" data-rz="hlaska-planu" data-stav={stav?.druh ?? (viditelna ? 'zalozene' : undefined)}>
      {viditelna && (
        <div className="mx-auto max-w-[1400px] px-4 pt-4 md:px-6 xl:px-10 xl:pt-6">
          <div
            ref={ref}
            className={cx(
              'flex flex-wrap items-center gap-x-3 rounded-xl px-3 py-1 text-sm font-medium',
              stav?.druh === 'chyba' ? 'bg-error-soft text-error' : 'bg-profit-soft text-profit',
            )}
          >
            <span className="min-w-0 flex-1 py-1.5">{text}</span>
            {nasa && stav === null && (
              <button type="button" onClick={spat} className={AKCIA}>
                <Icon name="vratit" />
                Späť
              </button>
            )}
            {stav?.druh !== 'vracia' && (
              <button type="button" onClick={zavriet} className={AKCIA}>
                Zavrieť
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
