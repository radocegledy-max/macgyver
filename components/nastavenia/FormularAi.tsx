'use client'

import { useState } from 'react'
import { chybyPoli } from '@/components/sprava/ciselniky/spolocne'
import { Pole } from '@/components/ui/Pole'
import { Zaskrtnutie } from '@/components/sprava/prvky'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { ulozNastaveniaAi, type StavAiNastaveni } from '@/lib/data/nastavenia'
import { aiSchema, poliaAi, type NastaveniaAplikacie, type PoliaAi } from '@/lib/nastavenia/vstupy'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { BoxCasti, TeloBoxu } from './spolocne'
import { PataFormulara } from '@/components/ui/PataFormulara'

export type ObnovenieAi = { ok: true; nastavenia: NastaveniaAplikacie } | { ok: false; sprava: string }

/**
 * Asistent AI (PROMPT bod 6, R20): vypínač pre celú aplikáciu a denné limity tokenov a nákladov na používateľa v jednom
 * formulári. Hlášky pri poliach z tej istej schémy ako na serveri; pri súbežnej úprave „Načítať znova“.
 */
export function CastAsistenta({
  nastavenia: n,
  onUlozene,
  onObnov,
}: {
  nastavenia: NastaveniaAplikacie
  onUlozene: (n: NastaveniaAplikacie, ai: StavAiNastaveni) => void
  /** po konflikte súbežnej úpravy: čerstvé nastavenia zo servera */
  onObnov: () => Promise<ObnovenieAi>
}) {
  const [polia, setPolia] = useState<PoliaAi>(() => poliaAi(n))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  const ulozene = poliaAi(n)
  const zmenene = polia.zapnute !== ulozene.zapnute || polia.limitTokenov.trim() !== ulozene.limitTokenov || polia.limitNakladovUsd.trim() !== ulozene.limitNakladovUsd

  const zmen = (k: 'limitTokenov' | 'limitNakladovUsd') => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
    if (chyby[k]) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  const nacitajZnova = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Načítava sa…' })
    const o = await onObnov()
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setPolia(poliaAi(o.nastavenia))
    setChyby({})
    setHlasenie({ druh: 'ok', text: 'Nastavenia sú načítané znova. Ak treba, zmeny zopakujte.' })
  }

  const uloz = async () => {
    if (hlasenie?.druh === 'pracuje') return
    const v = aiSchema.safeParse(polia)
    if (!v.success) {
      setChyby(chybyPoli(v.error))
      poOdoslani()
      return setHlasenie(null)
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await ulozNastaveniaAi(polia, n.verziaRiadku)
    if (!o.ok) {
      return setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined })
    }
    setPolia(poliaAi(o.nastavenia))
    onUlozene(o.nastavenia, o.ai)
    setHlasenie({ druh: 'ok', text: o.nastavenia.ai.zapnute ? 'Nastavenia AI sú uložené.' : 'AI asistent je vypnutý pre celú aplikáciu.' })
  }

  return (
    <BoxCasti id="asistent" nadpis="Asistent AI" popis="Pomáha v zákazkách a v sprievodcovi novou zákazkou. Kontroly a výpočty fungujú aj bez neho.">
      <form
        noValidate
        aria-label="AI asistent"
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
      >
        <TeloBoxu hore={3}>
          <div ref={obal}>
            <Zaskrtnutie
              popis="Zapnúť AI asistenta v celej aplikácii"
              napoveda="Vypnutý asistent zmizne z celej aplikácie. Pre jednu zákazku ho vypnete v jej údajoch."
              checked={polia.zapnute}
              onChange={(zapnute) => setPolia((p) => ({ ...p, zapnute }))}
              rz="ai-zapnute"
            />
            <div className="mt-4 grid gap-5 border-t border-line-2 pt-5 sm:grid-cols-2">
              <Pole
                popis="Denný limit tokenov na používateľa"
                inputMode="numeric"
                placeholder="bez limitu"
                value={polia.limitTokenov}
                onChange={zmen('limitTokenov')}
                chyba={chyby.limitTokenov}
              />
              <Pole
                popis="Denný limit nákladov na používateľa"
                jednotka="USD"
                inputMode="decimal"
                placeholder="bez limitu"
                value={polia.limitNakladovUsd}
                onChange={zmen('limitNakladovUsd')}
                chyba={chyby.limitNakladovUsd}
              />
            </div>
            <p className="mt-2 text-sm font-medium text-ink-2">Prázdne pole = bez limitu. Po vyčerpaní limitu asistent oznámi, že bude znova k dispozícii zajtra.</p>
          </div>
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť nastavenia AI" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}
