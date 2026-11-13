'use client'

import { TEXTY } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'

const BOX = 'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm font-medium'
const AKCIA = 'ml-auto inline-flex min-h-11 items-center rounded-xl px-2 text-[13px] font-semibold underline underline-offset-2'

/**
 * Stav ukladania a hlášky obchodu (ANALYZA R28, R42 – dizajn ich nemá): nenápadný riadok `role="status"` pod lištou.
 * Ukladá sa / uložené tichým textom; chyba (`error-soft`) so „Skúsiť znova“; konflikt („… medzitým zmenil {kto}
 * {kedy} …“), uzamknutá verzia a iba na čítanie vo farbách `warn-soft`. Texty sú z obchodu (lib/store/texty).
 *
 * `bezVerzie`: obrazovka má o odoslanej / staršej verzii vlastný pruh s ďalším krokom (Ponuka) – stav „zamknute“
 * a „stara“ sa tu potom nekreslí, aby tá istá veta nebola dvakrát.
 */
export function StavUkladania({ bezVerzie = false }: { bezVerzie?: boolean } = {}) {
  const obchod = useObchod()
  const ukladanie = useRozpocet((s) => s.ukladanie)
  const hlaska = useRozpocet((s) => s.hlaska)
  const zmenene = useRozpocet((s) => s.historia.spat + s.historia.znova > 0)

  let obsah = null
  if (hlaska) {
    obsah = (
      <p className={`${BOX} ${hlaska.druh === 'chyba' ? 'bg-error-soft text-error' : 'bg-warn-soft text-warn-ink'}`}>
        <span className="min-w-0 flex-1">{hlaska.text}</span>
        <button type="button" onClick={() => obchod.zavriHlasku()} className={AKCIA}>
          Zavrieť
        </button>
      </p>
    )
  } else if (ukladanie.stav === 'chyba') {
    obsah = (
      <p className={`${BOX} bg-error-soft text-error`}>
        <span className="min-w-0 flex-1">{ukladanie.sprava}</span>
        <button type="button" onClick={() => obchod.zopakujUlozenie()} className={AKCIA}>
          {TEXTY.skusitZnova}
        </button>
      </p>
    )
  } else if (bezVerzie && (ukladanie.stav === 'zamknute' || ukladanie.stav === 'stara')) {
    obsah = null
  } else if (ukladanie.stav === 'konflikt' || ukladanie.stav === 'zamknute' || ukladanie.stav === 'stara' || ukladanie.stav === 'iba-citanie') {
    obsah = <p className={`${BOX} bg-warn-soft text-warn-ink`}>{ukladanie.sprava}</p>
  } else if (ukladanie.stav === 'uklada' || zmenene) {
    obsah = <p className="mt-2 px-1 text-right text-[13px] text-ink-3">{ukladanie.sprava}</p>
  }

  return (
    <div role="status" data-rz="ukladanie" data-stav={ukladanie.stav}>
      {obsah}
    </div>
  )
}
