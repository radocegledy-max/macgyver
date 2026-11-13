'use client'

import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { CastSpravy } from '@/components/sprava/prvky'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import type { PrehladSpotreby } from '@/lib/data/jadro/nastavenia'
import { udajeNastaveni, type StavAiNastaveni } from '@/lib/data/nastavenia'
import type { NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { CastAsistenta } from './FormularAi'
import { RiadokUdaja, Upozornenie } from './spolocne'
import { SpotrebaAi } from './SpotrebaAi'
import { TEXT_PRIPOJENIA } from './texty'

export type NastaveniaAiProps = {
  nastavenia: Nastavenia
  ai: StavAiNastaveni
  spotreba: PrehladSpotreby
}

/**
 * Správa · AI (Koncept 3 §4.7): jedna stránka v troch častiach pod nadpismi – Asistent AI (vypínač pre celú aplikáciu
 * a denné limity v jednom formulári), Pripojenie (stav kľúča a model – hodnota kľúča sa nikdy nezobrazí) a Spotreba
 * po používateľoch (tabuľka, dnes / 30 dní).
 */
export function NastaveniaAi({ nastavenia: zoServera, ai: aiZoServera, spotreba }: NastaveniaAiProps) {
  const [nastavenia, setNastavenia] = useStavZoServera(zoServera)
  const [ai, setAi] = useStavZoServera(aiZoServera)
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <>
      <HlavickaSpravy obrazovka={obrazovkaSpravy('ai')} pod={zmenene ? <p className="mt-3 text-sm text-ink-2">Naposledy zmenené {zmenene}</p> : null} />
      <div className="mt-10">
        <CastAsistenta
          nastavenia={nastavenia}
          onUlozene={(n, s) => {
            setNastavenia(n)
            setAi(s)
          }}
          onObnov={async () => {
            const v = await udajeNastaveni()
            if (!v.ok) return { ok: false, sprava: v.sprava }
            setNastavenia(v.nastavenia)
            setAi(v.ai)
            return { ok: true, nastavenia: v.nastavenia }
          }}
        />

        <CastSpravy id="pripojenie" nadpis="Pripojenie" popis="Hodnota kľúča sa nikdy nezobrazí – iba či je nastavený.">
          <dl className="max-w-2xl" data-rz="pripojenie-ai">
            <RiadokUdaja popis="Kľúč Claude API">
              <span className={ai.pripojenie === 'ziadny' ? 'text-warn-ink' : undefined}>{TEXT_PRIPOJENIA[ai.pripojenie]}</span>
            </RiadokUdaja>
            <RiadokUdaja popis="Model">{ai.model}</RiadokUdaja>
          </dl>
          <div role="status" data-rz="stav-ai">
            {ai.sprava && <Upozornenie className="mt-3 max-w-2xl">{ai.sprava}</Upozornenie>}
          </div>
        </CastSpravy>

        <SpotrebaAi spotreba={spotreba} />
      </div>
    </>
  )
}
