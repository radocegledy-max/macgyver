'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { useAgentAkJe } from '@/components/agent/AgentKontext'
import { HlavickaRamu } from '@/components/ram/RiadokRamu'
import { OdkazSpat } from '@/components/ui/OdkazSpat'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { TRASY } from '@/lib/moduly'
import { nahladPonuky } from '@/lib/pohlady/nahlad-ponuky'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { FirmaPonuky } from './FirmaPonuky'
import { NahladPonuky } from './NahladPonuky'

type StavNahladu = { zmena: unknown; ponuka: PonukaPreKlienta | null; chyba: string | null }

/**
 * Náhľad celej ponuky zo servera (po uložení rozpracovaných zmien): server action `nahladPonuky` vráti objekt pre
 * klienta – ten istý, z ktorého sa kreslí PDF, bez nákupu, prirážky, zisku a dodávateľa (R40). Pri ďalšej zmene ostáva
 * posledný s `aria-busy`. `obnova` = počítadlo zmien mimo rozpočtu (firma zákazky) – zmena načíta náhľad znova.
 */
function NahladZoServera({ obnova, onPonuka }: { obnova: number; onPonuka: (p: PonukaPreKlienta) => void }) {
  const obchod = useObchod()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const zmena = useMemo(() => [rozpocet, vysledok, obnova], [rozpocet, vysledok, obnova])
  const nahlas = useEffectEvent((p: PonukaPreKlienta) => onPonuka(p))
  const [stav, setStav] = useState<StavNahladu>({ zmena: undefined, ponuka: null, chyba: null })
  const pockaj = useEffectEvent(async () => {
    try {
      await obchod.cakajNaUlozenie()
    } catch {
      // uloženie zlyhalo – náhľad ukáže posledný uložený stav (chybu ukazuje stav ukladania)
    }
  })
  useEffect(() => {
    let platne = true
    void (async () => {
      await pockaj()
      try {
        const o = await nahladPonuky()
        if (!platne) return
        setStav((s) => (o.ok ? { zmena, ponuka: o.ponuka, chyba: null } : { zmena, ponuka: s.ponuka, chyba: o.sprava }))
        if (o.ok) nahlas(o.ponuka)
      } catch {
        if (platne) setStav((s) => ({ zmena, ponuka: s.ponuka, chyba: 'Náhľad ponuky sa nepodarilo načítať. Skúste to znova.' }))
      }
    })()
    return () => {
      platne = false
    }
  }, [zmena])
  const nacitava = !Object.is(stav.zmena, zmena)
  return (
    <div className="mt-6">
      {stav.chyba && (
        <p role="alert" className="mb-4 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {stav.chyba}
        </p>
      )}
      {stav.ponuka ? (
        <NahladPonuky ponuka={stav.ponuka} nacitava={nacitava} />
      ) : (
        <div data-papier="" aria-busy={nacitava || undefined} className="mx-auto grid min-h-56 max-w-[940px] place-items-center rounded-card bg-card p-5 ramik">
          <p role="status" className="text-sm font-medium text-ink-2">
            {nacitava ? 'Načítava sa náhľad ponuky…' : ''}
          </p>
        </div>
      )}
    </div>
  )
}

/** Firma zákazky pre riadok „Ponuku vystavuje“ v náhľade (zostaví server stránky Ponuka). */
export type FirmaNahladu = {
  firmy: readonly FirmaNaVyber[]
  firmaId: string
  zakazkaId: string
  verziaRiadku: number
  /** číslo otvorenej verzie (nové číslo ponuky po zmene firmy) */
  cisloVerzie: number
  /** Admin, Rozpočtár */
  menit: boolean
  /** odoslaná verzia – firma zo snímky (z načítaného náhľadu), bez výberu */
  uzamknuta: boolean
}

/**
 * Náhľad pre klienta (`/ponuka?nahlad=1`, Vzhľad B §4.5 – jediný náhľad v aplikácii): podstránka Ponuky na celú šírku
 * obsahu (dokument ponuky potrebuje od 768 px stĺpce ako v PDF – v dialógu by bol stiesnený). V prvom riadku obsahu
 * tiché „‹ Späť na ponuku“ (miesto kontextu), nadpis a jedna veta; pod tým dokument ponuky – biele „listy“ s rámikom
 * na pozadí obsahu, vnútri ako PDF (ten sa nemení). Krok 4 v paneli ostáva aktuálny. Rovnaké práva ako PDF – vidí ho
 * každý prihlásený.
 *
 * Kolo k9: pri viacerých firmách je pod nadpisom riadok **Ponuku vystavuje** (`FirmaPonuky`) – zmena firmy jedným
 * klikom náhľad hneď načíta znova (hlavička s dodávateľom novej firmy); odoslaná verzia ukáže firmu zo snímky.
 *
 * Kolo k23 (R9 – náhľad je papier, a-C1, b-C8): v prvom riadku iba Hľadať (bez Agenta a Vrátiť zmenu – rozpočtár podá
 * telefón klientovi a ťuk ponuku nezmení; otvorený panel Agent sa zavrie), „Späť na ponuku“ ostáva; dokument je vždy
 * svetlý ako PDF aj v tmavom režime (`data-papier` – svetlé tokeny, rám okolo ostáva tmavý).
 */
export function StrankaNahladu({ firma }: { firma: FirmaNahladu }) {
  const router = useRouter()
  const agent = useAgentAkJe()
  const zavriAgenta = useEffectEvent(() => {
    if (agent?.otvoreny) agent.zavri({ fokus: false })
  })
  useEffect(() => zavriAgenta(), [])
  const [obnova, setObnova] = useState(0)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [vystavila, setVystavila] = useState<string | null>(null)
  return (
    <div data-rz="stranka-nahladu">
      <HlavickaRamu kontext={<OdkazSpat href={TRASY.ponuka} text="Späť na ponuku" />} bezUprav>
        <div className="min-w-0">
          <h1 className="text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink">Náhľad pre klienta</h1>
          <p className="mt-1.5 text-base font-medium text-ink-2">Takto ponuku dostane klient – PDF vyzerá rovnako. Náklad, prirážky ani zisk v nej nie sú.</p>
        </div>
      </HlavickaRamu>
      {(!firma.uzamknuta || vystavila !== null) && (
        <FirmaPonuky
          firmy={firma.firmy}
          firmaId={firma.firmaId}
          vystavila={firma.uzamknuta ? vystavila : null}
          zakazkaId={firma.zakazkaId}
          verziaRiadku={firma.verziaRiadku}
          cisloVerzie={firma.cisloVerzie}
          menit={firma.menit}
          onHlasenie={setHlasenie}
          onZmena={() => {
            setObnova((o) => o + 1)
            router.refresh()
          }}
          className="mt-4"
        />
      )}
      <RiadokStavu hlasenie={hlasenie} />
      <NahladZoServera
        obnova={obnova}
        onPonuka={(p) => {
          if (firma.uzamknuta) setVystavila(p.hlavicka.firma.nazov === ZASTUPNE.nazovFirmy ? 'Firma bez názvu' : p.hlavicka.firma.nazov)
        }}
      />
    </div>
  )
}
