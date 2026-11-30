'use client'

import { textNakladuAi, textStatistiky } from '@/components/sprava/agent/texty'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { TichyBlok } from '@/components/ui/TichyBlok'
import type { StatistikaAgenta } from '@/lib/data/agent/ulohy'
import type { PrehladSpotreby } from '@/lib/data/jadro/nastavenia'
import { udajeNastaveni, type StavAiNastaveni } from '@/lib/data/nastavenia'
import type { NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { CastAsistenta } from './FormularAi'
import { BoxCasti, RiadokUdaja, STLPCE_NASTAVENI, TeloBoxu, Upozornenie } from './spolocne'
import { SpotrebaAi } from './SpotrebaAi'
import { TEXT_PRIPOJENIA } from './texty'

export type NastaveniaAiProps = {
  nastavenia: Nastavenia
  ai: StavAiNastaveni
  spotreba: PrehladSpotreby
}

/**
 * Správa → Agent → AI a kredit (Vzhľad B §4.7; do kola k10 Správa → AI): hore tichý blok s úlohami agenta tento
 * mesiac (bez AI – skripty a pravidlá – a s AI) a s tým, čo AI tento mesiac stála (kolo k11) a za čo – rozpis podľa
 * účelu so súčtom (kolo k22, `PrehladSpotreby.mesiac`), pod ním tri časti
 * v boxoch – AI (vypínač pre celú aplikáciu a denné limity v jednom formulári), vedľa v úzkom stĺpci Pripojenie (stav
 * kľúča a model – hodnota kľúča sa nikdy nezobrazí) a pod nimi Spotreba po používateľoch (tabuľka, dnes / 30 dní).
 * Nadpis kreslí obrazovka Agent (záložky).
 */
export function NastaveniaAi({ nastavenia: zoServera, ai: aiZoServera, spotreba, statistika }: NastaveniaAiProps & { statistika: StatistikaAgenta }) {
  const [nastavenia, setNastavenia] = useStavZoServera(zoServera)
  const [ai, setAi] = useStavZoServera(aiZoServera)
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <>
      <TichyBlok as="section" ikona="asistent" aria-label="Úlohy agenta tento mesiac" data-rz="statistika-agenta">
        <div className="min-w-0 flex-[1_1_320px] py-0.5">
          <p className="font-extrabold text-ink">{textStatistiky(statistika, spotreba.mesiac)}</p>
          <p data-rz="naklad-ai" className="mt-0.5 font-semibold text-ink">
            {textNakladuAi(statistika.nakladUsd, spotreba.mesiac)}
          </p>
          <p className="mt-0.5 text-[13px] font-medium text-ink-2">Skripty a pravidlá kredit nemíňajú. AI sa použije iba pri voľnom príkaze, ktorý agent bez nej nevie spraviť.</p>
        </div>
      </TichyBlok>

      <div className={`mt-8 ${STLPCE_NASTAVENI}`}>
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
          zmenene={zmenene}
        />

        <BoxCasti id="pripojenie" nadpis="Pripojenie" popis="Hodnota kľúča sa nikdy nezobrazí.">
          <TeloBoxu hore={2}>
            <dl data-rz="pripojenie-ai">
              <RiadokUdaja popis="Kľúč Claude API">
                <span className={ai.pripojenie === 'ziadny' ? 'text-warn-ink' : undefined}>{TEXT_PRIPOJENIA[ai.pripojenie]}</span>
              </RiadokUdaja>
              <RiadokUdaja popis="Model">{ai.model}</RiadokUdaja>
            </dl>
            <div role="status" data-rz="stav-ai">
              {ai.sprava && <Upozornenie className="mt-3">{ai.sprava}</Upozornenie>}
            </div>
          </TeloBoxu>
        </BoxCasti>
      </div>

      <SpotrebaAi spotreba={spotreba} />
    </>
  )
}
