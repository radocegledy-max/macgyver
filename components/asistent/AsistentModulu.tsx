'use client'

import { useState } from 'react'
import { useAgentObrazovky } from '@/components/agent/AgentKontext'
import { ZvycajneAj } from '@/components/agent/ZvycajneAj'
import { bezAiAgenta } from '@/lib/ai/hlasky'
import { AsistentProvider, useAsistent } from './AsistentKontext'
import { PriceSuggestions } from './PriceSuggestions'
import { RelationChecks } from './RelationChecks'
import { WarningList } from './WarningList'

/**
 * Konfigurátor modulu v paneli Agent (slot `asistent` v `KonfiguratorModulu`, všetkých 18 modulov – R41): stav
 * (kontroly, návrhy cien, príkaz poradcu) ostáva pripojený počas celej práce v konfigurátore (aj pri prechode krokmi
 * a do Tabuľky). Obrazovka sa prihlási do panela Agent (`useAgentObrazovky`): počet na tlačidle (upozornenia,
 * súvislosti „!“, čakajúce návrhy a „zvyčajne pridávate“), obsluha príkazu poradcu, ukážkový príkaz a stav AI; časti
 * Návrhy cien, Súvislosti (+ Zvyčajne pridávate) a Upozornenia sa vykreslia portálom do panela – v kontexte
 * konfigurátora. Modul (kód, názov) berie z `useKonfigurator()`.
 */
export function AsistentModulu() {
  return (
    <AsistentProvider>
      <VPaneli />
    </AsistentProvider>
  )
}

function VPaneli() {
  const { kod, pocet, obsluhaAi, ukazka, stavAi } = useAsistent()
  const [zvycajne, setZvycajne] = useState(0)
  return useAgentObrazovky({
    pocet: pocet + zvycajne,
    prikazAi: obsluhaAi,
    ukazka,
    // tá istá veta ako agent na ostatných obrazovkách: povie aj skripty firmy a pravidlá bez AI (kolo k12)
    poznamkaAi: stavAi && stavAi.stav !== 'ok' && stavAi.sprava ? bezAiAgenta(stavAi.sprava) : null,
    casti: <CastiSkladania kod={kod} zvycajne={zvycajne} onZvycajne={setZvycajne} />,
  })
}

/** Časti Skladania v paneli Agent: Návrhy cien, Súvislosti (+ Zvyčajne pridávate), Upozornenia. */
function CastiSkladania({ kod, zvycajne, onZvycajne }: { kod: string; zvycajne: number; onZvycajne: (n: number) => void }) {
  return (
    <>
      <PriceSuggestions />
      <RelationChecks />
      <ZvycajneAj kod={kod} onPocet={onZvycajne} />
      <WarningList />
      <VsetkoVPoriadku zvycajne={zvycajne} />
    </>
  )
}

/**
 * Keď nie je čo ukázať (žiadne návrhy cien, súvislosti, „Zvyčajne pridávate“ ani upozornenia), jedna tichá veta namiesto
 * prázdnych častí – pri ponuke „Zvyčajne aj“ netvrdí, že nič nie je (kolo k23 b-A3).
 */
function VsetkoVPoriadku({ zvycajne }: { zvycajne: number }) {
  const { navrhyCien, suvislosti, upozornenia } = useAsistent()
  if (navrhyCien.length > 0 || suvislosti.length > 0 || upozornenia.length > 0 || zvycajne > 0) return null
  return (
    <p data-rz="asistent-v-poriadku" className="mt-6 rounded-card border border-line px-4 py-3.5 text-ink-2">
      Konfigurátor nemá žiadne upozornenia ani položky bez ceny.
    </p>
  )
}
