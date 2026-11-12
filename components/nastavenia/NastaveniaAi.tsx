'use client'

import { useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import type { PrehladSpotreby } from '@/lib/data/jadro/nastavenia'
import type { StavAiNastaveni } from '@/lib/data/nastavenia'
import type { NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { KartaAi } from './KartaAi'
import { SpotrebaAi } from './SpotrebaAi'

export type NastaveniaAiProps = {
  nastavenia: Nastavenia
  ai: StavAiNastaveni
  spotreba: PrehladSpotreby
}

/**
 * Správa · AI (Koncept 2 §4 – dnešná časť Nastavení o AI): karta AI asistent (vypínač pre celú aplikáciu, denné
 * limity, stav kľúča a model) a Spotreba AI po používateľoch (dnes / 30 dní).
 */
export function NastaveniaAi({ nastavenia: pociatocne, ai: pociatocnaAi, spotreba }: NastaveniaAiProps) {
  const [nastavenia, setNastavenia] = useState(pociatocne)
  const [ai, setAi] = useState(pociatocnaAi)
  const { ref } = useNabehStranky<HTMLDivElement>()
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('ai')}
        pod={zmenene ? <p className="mt-3 text-xs text-ink-3">Naposledy zmenené {zmenene}</p> : null}
      />
      <div className="mt-8 max-w-3xl">
        <KartaAi
          nastavenia={nastavenia}
          ai={ai}
          onUlozene={(n, s) => {
            setNastavenia(n)
            setAi(s)
          }}
        />
      </div>
      <SpotrebaAi spotreba={spotreba} />
    </div>
  )
}
