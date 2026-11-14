'use client'

import Link from 'next/link'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { TRASY } from '@/lib/moduly'
import { nahladPonuky } from '@/lib/pohlady/nahlad-ponuky'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { NahladPonuky } from './NahladPonuky'

type StavNahladu = { zmena: unknown; ponuka: PonukaPreKlienta | null; chyba: string | null }

/**
 * Náhľad celej ponuky zo servera (po uložení rozpracovaných zmien): server action `nahladPonuky` vráti objekt pre
 * klienta – ten istý, z ktorého sa kreslí PDF, bez nákupu, prirážky, zisku a dodávateľa (R40). Pri ďalšej zmene ostáva
 * posledný s `aria-busy`.
 */
function NahladZoServera() {
  const obchod = useObchod()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const zmena = useMemo(() => [rozpocet, vysledok], [rozpocet, vysledok])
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
    <div className="mt-8">
      {stav.chyba && (
        <p role="alert" className="mb-4 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {stav.chyba}
        </p>
      )}
      {stav.ponuka ? (
        <NahladPonuky ponuka={stav.ponuka} nacitava={nacitava} />
      ) : (
        <div aria-busy={nacitava || undefined} className="grid min-h-56 place-items-center rounded-card bg-card-2 p-5">
          <p role="status" className="text-sm text-ink-2">
            {nacitava ? 'Načítava sa náhľad ponuky…' : ''}
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * Náhľad pre klienta (`/ponuka?nahlad=1`, Koncept 3 §4.5 – jediný náhľad v aplikácii): podstránka Ponuky na celú šírku
 * obsahu (dokument ponuky potrebuje od 768 px stĺpce ako v PDF – v dialógu by bol stiesnený). Tiché „Späť na ponuku“
 * nad nadpisom; pás krokov ostáva na kroku 4. Rovnaké práva ako PDF – vidí ho každý prihlásený.
 */
export function StrankaNahladu() {
  return (
    <div data-rz="stranka-nahladu">
      <HlavickaObrazovky
        nadtitul={
          <Link href={TRASY.ponuka} className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 hover:text-ink">
            <Icon name="spat" size={16} strokeWidth={2.2} />
            Späť na ponuku
          </Link>
        }
        nadpis="Náhľad pre klienta"
        popis="Takto ponuku dostane klient – PDF vyzerá rovnako. Náklad, prirážky ani zisk v nej nie sú."
      />
      <NahladZoServera />
    </div>
  )
}
