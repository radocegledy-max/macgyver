'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useState, useTransition } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { NastaveniaAi, type NastaveniaAiProps } from '@/components/nastavenia/NastaveniaAi'
import { ButtonLink } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { idPanelaZalozky, idZalozky, Zalozky } from '@/components/ui/Zalozky'
import type { Skript } from '@/lib/data/agent/skripty'
import type { StatistikaAgenta } from '@/lib/data/agent/ulohy'
import type { StavZvyklosti } from '@/lib/data/agent/zvyklosti'
import { obrazovkaSpravy, trasaSkriptu, trasaZalozkyAgenta, ZALOZKY_AGENTA, type ZalozkaAgentaSpravy } from '@/lib/pohlady/sprava'
import { ZoznamSkriptov } from './ZoznamSkriptov'
import { ZvyklostiAgenta } from './Zvyklosti'

/** Údaje vybranej záložky – server načíta iba tie (ostatné pri prepnutí). */
export type ObsahZalozkyAgenta =
  | { zalozka: 'skripty'; skripty: Skript[] }
  | { zalozka: 'zvyklosti'; stav: StavZvyklosti }
  | ({ zalozka: 'ai'; statistika: StatistikaAgenta } & NastaveniaAiProps)

export type SpravaAgentaProps = {
  obsah: ObsahZalozkyAgenta
  /** čakajúce návrhy zo zvyklostí (štítok záložky) */
  pocetNavrhov: number
  /** tichá hláška po návrate z detailu (zmazaný skript, prijatý návrh) – adresa `?hlaska=` */
  hlaska?: string | null
}

/**
 * Správa → Agent (docs/AGENT.md §6, iba Admin) vo vzhľade ostatnej Správy: nadpis s vetou, záložky Skripty · Zvyklosti
 * (s počtom čakajúcich návrhov) · AI a kredit; záložka je v adrese (`?zalozka=`, bez nej Skripty) a server načíta iba
 * jej údaje. Hlavný čin obrazovky je „Nový skript“ (iba na záložke Skripty).
 */
export function SpravaAgenta({ obsah, pocetNavrhov, hlaska = null }: SpravaAgentaProps) {
  const id = useId()
  const router = useRouter()
  const [vybrana, setVybrana] = useState<ZalozkaAgentaSpravy>(obsah.zalozka)
  const [zoServera, setZoServera] = useState(obsah.zalozka)
  if (zoServera !== obsah.zalozka) {
    setZoServera(obsah.zalozka)
    setVybrana(obsah.zalozka)
  }
  const [nacitava, startTransition] = useTransition()
  const vyber = (z: ZalozkaAgentaSpravy) => {
    setVybrana(z)
    startTransition(() => router.replace(trasaZalozkyAgenta(z), { scroll: false }))
  }
  // hláška z adresy sa ukáže raz – adresa bez `?hlaska=` (obnovenie ju neukáže znova)
  const [uvodnaHlaska] = useState(hlaska)
  useEffect(() => {
    const u = new URL(window.location.href)
    if (u.searchParams.has('hlaska')) {
      u.searchParams.delete('hlaska')
      window.history.replaceState(null, '', `${u.pathname}${u.search}`)
    }
  }, [])

  return (
    <div data-rz="sprava-agenta">
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('agent')}
        akcie={
          vybrana === 'skripty' ? (
            <ButtonLink href={trasaSkriptu('novy')} data-rz="novy-skript">
              <Icon name="plus" />
              Nový skript
            </ButtonLink>
          ) : undefined
        }
      />
      <Zalozky
        nazov="Agent"
        zaklad={id}
        zalozky={ZALOZKY_AGENTA.map((z) => ({ kluc: z.kluc, nazov: z.nazov, pocet: z.kluc === 'zvyklosti' ? pocetNavrhov : undefined }))}
        aktivna={vybrana}
        onVyber={vyber}
        className="mt-3.5"
      />
      <div
        role="tabpanel"
        id={idPanelaZalozky(id, vybrana)}
        aria-labelledby={idZalozky(id, vybrana)}
        aria-busy={nacitava || undefined}
        tabIndex={0}
        className="mt-5 focus-visible:outline-offset-4"
        data-zalozka={vybrana}
      >
        {vybrana !== obsah.zalozka ? (
          <p role="status" className="rounded-card border border-line bg-card px-5 py-4 text-sm font-medium text-ink-2">
            Načítava sa…
          </p>
        ) : obsah.zalozka === 'skripty' ? (
          <ZoznamSkriptov skripty={obsah.skripty} hlaska={uvodnaHlaska} />
        ) : obsah.zalozka === 'zvyklosti' ? (
          <ZvyklostiAgenta stav={obsah.stav} hlaska={uvodnaHlaska} />
        ) : (
          <NastaveniaAi nastavenia={obsah.nastavenia} ai={obsah.ai} spotreba={obsah.spotreba} statistika={obsah.statistika} />
        )}
      </div>
    </div>
  )
}
