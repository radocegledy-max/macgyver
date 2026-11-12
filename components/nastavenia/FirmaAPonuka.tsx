'use client'

import { useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import type { NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { KartaFirmy } from './KartaFirmy'
import { KartaRozpoctov } from './KartaRozpoctov'

export type FirmaAPonukaProps = {
  nastavenia: Nastavenia
  /** aktívna zákazka pre ukážkové PDF; null = žiadna zákazka */
  ukazkovePdf: { zakazka: string; verzia: number } | null
}

/**
 * Správa · Firma a ponuka (Koncept 2 §4 – dnešné Nastavenia bez AI): karty Údaje firmy do PDF ponuky (logo, IČO …)
 * a Rozpočty (predvolená sadzba DPH, predvolená a minimálna prirážka). Každá karta ukladá zvlášť; po uložení dostanú
 * obe čerstvé nastavenia (verzia riadku pre súbežnú úpravu je spoločná). Od 1 280 px dva stĺpce (vedľa bočnej
 * navigácie Správy), inak pod sebou. Texty ponuky (úvod, záver, platnosť) sem pribudnú ako ďalšia karta.
 */
export function FirmaAPonuka({ nastavenia: pociatocne, ukazkovePdf }: FirmaAPonukaProps) {
  const [nastavenia, setNastavenia] = useState(pociatocne)
  const { ref } = useNabehStranky<HTMLDivElement>()
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('firma')}
        pod={zmenene ? <p className="mt-3 text-xs text-ink-3">Naposledy zmenené {zmenene}</p> : null}
      />
      <div className="mt-8 grid items-start gap-4 xl:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <KartaFirmy nastavenia={nastavenia} onUlozene={setNastavenia} ukazkovePdf={ukazkovePdf} />
        </div>
        <div className="grid min-w-0 gap-4">
          <KartaRozpoctov nastavenia={nastavenia} onUlozene={setNastavenia} />
        </div>
      </div>
    </div>
  )
}
