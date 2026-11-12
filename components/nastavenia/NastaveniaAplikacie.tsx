'use client'

import { useState } from 'react'
import { ButtonLink } from '@/components/ui/Button'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import type { StavAiNastaveni } from '@/lib/data/nastavenia'
import type { PrehladSpotreby } from '@/lib/data/jadro/nastavenia'
import { TRASY } from '@/lib/moduly'
import type { NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { KartaAi } from './KartaAi'
import { KartaFirmy } from './KartaFirmy'
import { KartaRozpoctov } from './KartaRozpoctov'
import { NADPIS_STRANKY } from './spolocne'
import { SpotrebaAi } from './SpotrebaAi'

export type NastaveniaAplikacieProps = {
  nastavenia: Nastavenia
  ai: StavAiNastaveni
  spotreba: PrehladSpotreby
  ukazkovePdf: { zakazka: string; verzia: number } | null
}

/**
 * Nastavenia aplikácie (R20, nad rámec dizajnu – poskladané z jeho prvkov): nadpis ako Výmery a Sprievodca, karty
 * Údaje firmy, Rozpočty, AI asistent a Spotreba AI. Každá karta ukladá zvlášť; po uložení dostanú všetky čerstvé
 * nastavenia (verzia riadku pre súbežnú úpravu je spoločná). Pri 1 024 px a viac dva stĺpce, pri 390 px jeden.
 */
export function NastaveniaAplikacie({ nastavenia: pociatocne, ai: pociatocnaAi, spotreba, ukazkovePdf }: NastaveniaAplikacieProps) {
  const [nastavenia, setNastavenia] = useState(pociatocne)
  const [ai, setAi] = useState(pociatocnaAi)
  const { ref } = useNabehStranky<HTMLDivElement>()
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-2">Správa aplikácie · iba administrátor</p>
          <h1 className={NADPIS_STRANKY}>Nastavenia</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-2">
            Údaje firmy do ponuky, predvolené hodnoty nových rozpočtov a AI asistent. Zmeny platia pre celú aplikáciu.
          </p>
        </div>
        <ButtonLink href={TRASY.pouzivatelia} variant="raised" size="lg">
          Používatelia
        </ButtonLink>
      </div>
      {zmenene && <p className="mt-3 text-xs text-ink-3">Naposledy zmenené {zmenene}</p>}

      <div className="mt-8 grid items-start gap-4 lg:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <KartaFirmy nastavenia={nastavenia} onUlozene={setNastavenia} ukazkovePdf={ukazkovePdf} />
        </div>
        <div className="grid min-w-0 gap-4">
          <KartaRozpoctov nastavenia={nastavenia} onUlozene={setNastavenia} />
          <KartaAi
            nastavenia={nastavenia}
            ai={ai}
            onUlozene={(n, s) => {
              setNastavenia(n)
              setAi(s)
            }}
          />
        </div>
      </div>
      <SpotrebaAi spotreba={spotreba} />
    </div>
  )
}
