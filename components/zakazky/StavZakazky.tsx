'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { cx } from '@/components/ui/cx'
import { odosliVerziu, vytvorNovuVerziu } from '@/lib/data/verzie'
import { upravZakazku } from '@/lib/data/zakazky'
import type { StavZakazky } from '@/lib/db/typy'
import { nazovStavu, potvrdenieStavu, STAVY_ZAKAZKY, tonStavu, type PotvrdenieStavu } from '@/lib/pohlady/evidencia'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import { Stitok } from './spolocne'

/** Štítok stavu zákazky (Rozpracovaná neutrálne, Odoslaná … Realizácia farbou skupiny, Ukončená ako hotové). */
export function StitokStavu({ stav }: { stav: StavZakazky }) {
  return <Stitok ton={tonStavu(stav)}>{nazovStavu(stav)}</Stitok>
}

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

/** Výber stavu (natívny `select` v štýle polí Prehľadu zákaziek); hodnota ostáva pôvodná, kým sa zmena neuloží. */
export function VyberStavu({ z, zmena, className }: { z: ZakazkaPreStav; zmena: ZmenaStavu; className?: string }) {
  const id = useId()
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <label htmlFor={id} className="sr-only">
        Stav zákazky {z.nazov}
      </label>
      <select
        id={id}
        data-rz="stav-zakazky"
        value={z.stav}
        disabled={zmena.pracuje}
        onChange={(e) => zmena.vyber(e.currentTarget.value as StavZakazky)}
        className="h-11 min-w-0 rounded-xl bg-card-2 px-3 text-sm font-semibold disabled:opacity-50"
      >
        {STAVY_ZAKAZKY.map((s) => (
          <option key={s.kluc} value={s.kluc}>
            {s.nazov}
          </option>
        ))}
      </select>
    </span>
  )
}

/**
 * Potvrdenie zmeny stavu (`Potvrdenie` – modálne ako „Odoslať verziu“ v paneli verzií). Zrušiť aj Esc vrátia focus na
 * výber stavu, z ktorého prišlo.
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
      className="mt-2"
    >
      <Button size="md" autoFocus onClick={() => zmena.potvrd(odoslat ? 'odoslat' : 'nova')}>
        {odoslat ? `Odoslať verziu ${z.cisloVerzie} a zmeniť stav` : 'Vytvoriť novú verziu a zmeniť stav'}
      </Button>
      <Button variant="plain" size="md" onClick={() => zmena.potvrd(null)}>
        Iba zmeniť stav
      </Button>
      <Button variant="plain" size="md" onClick={zmena.zrus}>
        Zrušiť
      </Button>
    </Potvrdenie>
  )
}
