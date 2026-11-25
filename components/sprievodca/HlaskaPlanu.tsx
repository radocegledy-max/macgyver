'use client'

import { useEffect, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { useVratenie, zrusVratenie } from '@/lib/sprievodca/vratenie'
import { useObchod, useRozpocet } from '@/lib/store/react'

const AKCIA = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold underline underline-offset-2'

type Stav = { druh: 'vracia' | 'vratene' | 'chyba'; text: string }

const TEXTY_PLANU = { zalozene: 'Zákazka je založená podľa plánu.', akcia: 'Späť', vratene: 'Plán je vrátený – zákazka je prázdna.', nevratene: 'Plán sa nepodarilo vrátiť' }

/**
 * Nenápadná hláška na kroku 1 hneď po založení zákazky zo sprievodcu: „Zákazka je založená podľa plánu“ so „Späť“,
 * ktoré plán jedným krokom vráti (`obchod.vykonaj(inverzne)` – jedna dávka; nová zákazka ostane prázdna, aktívna)
 * a „Zavrieť“. Tichý riadok `role="status"` v šírke obsahu (960 px) nad obrazovkou kroku: úspech na ploche
 * `profit-soft`, chyba na `error-soft`.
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

  // iná zmena v novej zákazke → vrátiť plán jedným krokom už nejde (Vrátiť zmenu je v lište); veta „vrátené“ po
  // ďalšej zmene už neplatí („zákazka je prázdna“) – zmizne
  const [zmenyPoVrateni, setZmenyPoVrateni] = useState<number | null>(null)
  useEffect(() => {
    if (nasa && stav === null && zmeny > 0) zrusVratenie()
  }, [nasa, stav, zmeny])
  if (stav?.druh === 'vratene' && zmenyPoVrateni === null) setZmenyPoVrateni(zmeny)
  if (stav?.druh === 'vratene' && zmenyPoVrateni !== null && zmeny !== zmenyPoVrateni) {
    setStav(null)
    setZmenyPoVrateni(null)
  }

  const viditelna = (nasa && upravy) || stav !== null
  // texty pre zákazku so skriptom; inak plán sprievodcu
  const [texty, setTexty] = useState(TEXTY_PLANU)
  const zVratenia = nasa ? (vratenie.texty ?? TEXTY_PLANU) : null
  if (zVratenia && zVratenia !== texty) setTexty(zVratenia)

  async function spat() {
    if (!vratenie) return
    const v = obchod.vykonaj(vratenie.inverzne)
    zrusVratenie()
    if (!v.ok) {
      setStav({ druh: 'chyba', text: `${texty.nevratene}: ${v.chyba}` })
      return
    }
    setStav({ druh: 'vracia', text: 'Vraciam…' })
    await obchod.cakajNaUlozenie()
    const u = obchod.stav().ukladanie
    setStav(u.stav === 'ulozene' ? { druh: 'vratene', text: texty.vratene } : { druh: 'chyba', text: u.sprava })
  }

  function zavriet() {
    zrusVratenie()
    setStav(null)
  }

  const text = stav?.text ?? texty.zalozene
  return (
    <div role="status" data-rz="hlaska-planu" data-stav={stav?.druh ?? (viditelna ? 'zalozene' : undefined)}>
      {viditelna && (
        <div className="mx-auto max-w-obsah px-4 pt-6 md:px-6">
          <div
            className={cx(
              'flex flex-wrap items-center gap-x-3 rounded-xl px-3 py-1 text-sm font-medium',
              stav?.druh === 'chyba' ? 'bg-error-soft text-error' : 'bg-profit-soft text-profit',
            )}
          >
            <span className="min-w-0 flex-1 py-2.5">{text}</span>
            {nasa && stav === null && (
              <button type="button" onClick={spat} className={AKCIA}>
                <Icon name="vratit" />
                {texty.akcia}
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
