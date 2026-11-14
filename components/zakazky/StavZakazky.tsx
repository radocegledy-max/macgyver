'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { VyberPola } from '@/components/ui/Pole'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import { odosliVerziu, vytvorNovuVerziu } from '@/lib/data/verzie'
import { upravZakazku } from '@/lib/data/zakazky'
import type { StavZakazky } from '@/lib/db/typy'
import { nazovStavu, potvrdenieStavu, STAVY_ZAKAZKY, type PotvrdenieStavu } from '@/lib/pohlady/evidencia'
import { PATA_DIALOGU } from './pataDialogu'

/** Čo zmena stavu potrebuje vedieť o zákazke. */
export type ZakazkaPreStav = {
  id: string
  nazov: string
  stav: StavZakazky
  /** verzia riadku zákazky (súbežná úprava) */
  verziaRiadku: number
  /** posledná verzia; null = zákazka bez verzie */
  verziaId: string | null
  cisloVerzie: number | null
  /** posledná verzia je odoslaná (uzamknutá) */
  odoslana: boolean
}

type Cakajuce = { ciel: StavZakazky; druh: Exclude<PotvrdenieStavu, null> }

/**
 * Zmena stavu zákazky (Koncept 2 §5) – Rozpočtár aj Admin. Voľná zmena sa uloží hneď; kde je zmena nevratná vo vzťahu
 * k verzii (`potvrdenieStavu`), najprv potvrdenie: pri Odoslanej a ďalej s neodoslanou verziou „Odoslať verziu N
 * a zmeniť stav“ (uzamkne ju) alebo „Iba zmeniť stav“; pri návrate do Rozpracovanej s odoslanou verziou „Vytvoriť novú
 * verziu a zmeniť stav“ alebo „Iba zmeniť stav“. Hlášky idú volajúcemu (`onHlasenie`, tichý riadok stavu).
 */
export function useZmenaStavu(z: ZakazkaPreStav, onHlasenie: (h: Hlasenie | null) => void) {
  const [cakajuce, setCakajuce] = useState<Cakajuce | null>(null)
  const [pracuje, setPracuje] = useState(false)

  const uloz = async (ciel: StavZakazky, krok: 'odoslat' | 'nova' | null) => {
    setCakajuce(null)
    setPracuje(true)
    onHlasenie({ druh: 'pracuje', text: 'Ukladá sa stav zákazky…' })
    try {
      if (krok === 'odoslat' && z.verziaId) {
        const o = await odosliVerziu(z.verziaId)
        if (!o.ok) return onHlasenie({ druh: 'chyba', text: o.sprava })
      } else if (krok === 'nova') {
        const o = await vytvorNovuVerziu(z.id)
        if (!o.ok) return onHlasenie({ druh: 'chyba', text: o.sprava })
      }
      // po odoslaní / novej verzii sa riadok zákazky zmenil (stav, aktívna zákazka) – súbežnosť už overil krok pred tým
      const v = await upravZakazku(z.id, { stav: ciel }, krok ? undefined : z.verziaRiadku)
      if (!v.ok) return onHlasenie({ druh: 'chyba', text: v.sprava })
      const doplnok =
        krok === 'odoslat'
          ? ` Verzia ${z.cisloVerzie} je odoslaná a uzamknutá.`
          : krok === 'nova'
            ? ' Vznikla nová verzia na úpravy (kópia poslednej) a je otvorená.'
            : ''
      onHlasenie({ druh: 'ok', text: `Zákazka „${z.nazov}“ je v stave ${nazovStavu(ciel)}.${doplnok}` })
    } finally {
      setPracuje(false)
    }
  }

  return {
    pracuje,
    cakajuce,
    /** výber v zozname stavov */
    vyber: (ciel: StavZakazky) => {
      if (ciel === z.stav) return
      const druh = potvrdenieStavu(ciel, z.odoslana, z.verziaId !== null)
      if (druh) setCakajuce({ ciel, druh })
      else void uloz(ciel, null)
    },
    potvrd: (krok: 'odoslat' | 'nova' | null) => {
      if (cakajuce) void uloz(cakajuce.ciel, krok)
    },
    zrus: () => setCakajuce(null),
  }
}

export type ZmenaStavu = ReturnType<typeof useZmenaStavu>

/**
 * Potvrdenie zmeny stavu (`Potvrdenie` – modálne ako odoslanie verzie). Zrušiť aj Esc vrátia focus na prvok, z ktorého
 * prišlo.
 */
export function PotvrdenieStavuZakazky({ z, zmena }: { z: ZakazkaPreStav; zmena: ZmenaStavu }) {
  const c = zmena.cakajuce
  if (!c) return null
  const ciel = nazovStavu(c.ciel)
  const odoslat = c.druh === 'odoslat'
  return (
    <Potvrdenie
      otazka={odoslat ? `Verzia ${z.cisloVerzie} ešte nie je odoslaná. Odoslať ju a zmeniť stav na ${ciel}?` : `Vrátiť zákazku do stavu ${ciel}?`}
      popis={
        odoslat
          ? 'Odoslaná verzia sa uzamkne: ostane presne taká, akú dostal klient, a uzamknutie sa nedá vrátiť. Ďalšie zmeny pôjdu do novej verzie. Stav môžete zmeniť aj bez odoslania verzie.'
          : `Verzia ${z.cisloVerzie} je odoslaná a uzamknutá – ďalšie zmeny rozpočtu urobíte v novej verzii (kópii). Môžete ju vytvoriť hneď.`
      }
      onZrus={zmena.zrus}
      className="mt-4"
    >
      <Button size="md" autoFocus onClick={() => zmena.potvrd(odoslat ? 'odoslat' : 'nova')}>
        {odoslat ? `Odoslať verziu ${z.cisloVerzie} a zmeniť stav` : 'Vytvoriť novú verziu a zmeniť stav'}
      </Button>
      <Button variant="secondary" size="md" onClick={() => zmena.potvrd(null)}>
        Iba zmeniť stav
      </Button>
      <Button variant="quiet" size="md" onClick={zmena.zrus}>
        Zrušiť
      </Button>
    </Potvrdenie>
  )
}

/**
 * Dialóg „Zmeniť stav“ (Zákazky – ponuka ⋯ riadku, údaje zákazky – hlavička): výber stavu a Uložiť stav. Voľná zmena
 * sa uloží hneď (dialóg sa zavrie); kde je zmena nevratná vo vzťahu k verzii, ukáže sa doterajšie potvrdenie a dialóg
 * sa zavrie až po voľbe. Hláška o výsledku ide do riadku stavu obrazovky (`onHlasenie`).
 */
export function DialogZmenyStavu({ karta, onZavri, onHlasenie }: { karta: ZakazkaPreStav; onZavri: () => void; onHlasenie: (h: Hlasenie | null) => void }) {
  const zmena = useZmenaStavu(karta, onHlasenie)
  const [ciel, setCiel] = useState<StavZakazky>(karta.stav)
  const vDialogu: ZmenaStavu = {
    ...zmena,
    potvrd: (krok) => {
      zmena.potvrd(krok)
      onZavri()
    },
  }
  return (
    <Dialog otvoreny onZavri={onZavri} nadpis="Zmeniť stav zákazky" popis={karta.nazov} rz="zmena-stavu">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (ciel === karta.stav) return onZavri()
          const druh = potvrdenieStavu(ciel, karta.odoslana, karta.verziaId !== null)
          zmena.vyber(ciel)
          if (!druh) onZavri()
        }}
      >
        <VyberPola popis="Stav" value={ciel} onChange={(e) => setCiel(e.currentTarget.value as StavZakazky)} data-autofocus="" data-rz="stav-zakazky">
          {STAVY_ZAKAZKY.map((s) => (
            <option key={s.kluc} value={s.kluc}>
              {s.nazov}
            </option>
          ))}
        </VyberPola>
        <p className="mt-2 text-[13px] font-medium text-ink-2">Rozpracovaná → Odoslaná → Schválená → Realizácia → Ukončená.</p>
        <PotvrdenieStavuZakazky z={karta} zmena={vDialogu} />
        <div className={PATA_DIALOGU}>
          <Button type="submit" disabled={zmena.pracuje}>
            Uložiť stav
          </Button>
          <Button variant="quiet" onClick={onZavri}>
            Zrušiť
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
