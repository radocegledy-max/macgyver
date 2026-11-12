'use client'

import { useId, useState } from 'react'
import { AiTag } from '@/components/ui/AiTag'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { ulozNastaveniaAi, type StavAiNastaveni } from '@/lib/data/nastavenia'
import { poliaAi, type NastaveniaAplikacie, type PoliaAi } from '@/lib/nastavenia/vstupy'
import { KARTA_SPRAVY, NADPIS_KARTY, Pole, RiadokUdaja, Upozornenie } from './spolocne'

const PRIPOJENIE: Record<StavAiNastaveni['pripojenie'], string> = {
  claude: 'kľúč je nastavený',
  mock: 'testovacie odpovede (bez Claude API)',
  ziadny: 'kľúč nie je nastavený',
}

/**
 * AI asistent (PROMPT bod 6, R20, R42): vypínač pre celú aplikáciu (`Segmented` ako Interné / Pre klienta), denné
 * limity tokenov a nákladov na používateľa a stav pripojenia. Hodnota kľúča sa nikdy nezobrazí – iba či je nastavený.
 * Pri inom stave než „ok“ pokojná veta z AI vrstvy (tichý riadok `warn-soft`).
 */
export function KartaAi({
  nastavenia: n,
  ai,
  onUlozene,
}: {
  nastavenia: NastaveniaAplikacie
  ai: StavAiNastaveni
  onUlozene: (n: NastaveniaAplikacie, ai: StavAiNastaveni) => void
}) {
  const id = useId()
  const [polia, setPolia] = useState<PoliaAi>(() => poliaAi(n))
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmen = (k: 'limitTokenov' | 'limitNakladovUsd') => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
  }

  return (
    <section data-pcard aria-labelledby={`${id}-nadpis`} className={KARTA_SPRAVY}>
      <div className="flex items-center gap-2.5">
        <h2 id={`${id}-nadpis`} className={NADPIS_KARTY}>
          AI asistent
        </h2>
        <AiTag />
      </div>
      <dl className="mt-2">
        <RiadokUdaja popis="Claude API">
          <span className={ai.pripojenie === 'ziadny' ? 'text-warn-ink' : undefined}>{PRIPOJENIE[ai.pripojenie]}</span>
        </RiadokUdaja>
        <RiadokUdaja popis="Model">{ai.model}</RiadokUdaja>
      </dl>
      <div role="status" data-rz="stav-ai">
        {ai.sprava && <Upozornenie className="mt-2">{ai.sprava}</Upozornenie>}
      </div>

      <form
        noValidate
        aria-label="AI asistent"
        className="mt-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
          const v = await ulozNastaveniaAi(polia, n.verziaRiadku)
          if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
          setPolia(poliaAi(v.nastavenia))
          onUlozene(v.nastavenia, v.ai)
          setHlasenie({ druh: 'ok', text: v.nastavenia.ai.zapnute ? 'Nastavenia AI sú uložené.' : 'AI asistent je vypnutý pre celú aplikáciu.' })
        }}
      >
        {/* viditeľný štítok; čítačka dostane názov skupiny z aria-label prepínača */}
        <p aria-hidden="true" className="text-xs text-ink-2">
          AI v celej aplikácii
        </p>
        <Segmented
          label="AI v celej aplikácii"
          value={polia.zapnute ? 'zapnute' : 'vypnute'}
          onChange={(v) => setPolia((p) => ({ ...p, zapnute: v === 'zapnute' }))}
          options={[
            { value: 'zapnute', label: 'Zapnutá' },
            { value: 'vypnute', label: 'Vypnutá' },
          ]}
          className="mt-1"
        />
        <p className="mt-1 text-xs text-ink-2">
          Vypnutá AI zmizne z celej aplikácie, kontroly a výpočty fungujú ďalej. Pre jednu zákazku ju vypnete v Prehľade zákaziek
          (Upraviť).
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Pole
            popis="Denný limit tokenov na používateľa"
            inputMode="numeric"
            placeholder="bez limitu"
            value={polia.limitTokenov}
            onChange={zmen('limitTokenov')}
          />
          <Pole
            popis="Denný limit nákladov na používateľa"
            jednotka="USD"
            inputMode="decimal"
            placeholder="bez limitu"
            value={polia.limitNakladovUsd}
            onChange={zmen('limitNakladovUsd')}
          />
        </div>
        <p className="mt-1 text-xs text-ink-2">
          Prázdne pole = bez limitu. Po vyčerpaní limitu asistent pokojne oznámi, že bude znova k dispozícii zajtra.
        </p>
        <RiadokStavu hlasenie={hlasenie} />
        <div className="mt-3">
          <Button type="submit" size="md" disabled={hlasenie?.druh === 'pracuje'}>
            Uložiť AI
          </Button>
        </div>
      </form>
    </section>
  )
}
