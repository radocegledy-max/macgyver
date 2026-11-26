'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, vyplnZvycajne } from '@/lib/konfigurator/dynamicky/akcie'
import { pasZvycajnych } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/**
 * Adresa Správy – Dlaždice a voľby konfigurátora s otvoreným panelom kroku s mriežkou (zvyčajné počty sa nastavujú pri
 * veciach toho kroku): `/sprava/konfiguratory/<kód>?zalozka=dlazdice&krok=<id kroku>`.
 */
export const adresaZvycajnych = (kod: string, krok: string) => `/sprava/konfiguratory/${encodeURIComponent(kod)}?${new URLSearchParams({ zalozka: 'dlazdice', krok }).toString()}`

/** Tichý odkaz „Zvyčajné počty“ do Správy (iba Admin). */
function OdkazZvycajnych({ krok }: { krok: string }) {
  const { kod } = useDynamicky()
  return (
    <Link
      href={adresaZvycajnych(kod, krok)}
      className="inline-flex min-h-11 items-center rounded-lg px-1 text-[13px] font-bold text-accent-ink underline decoration-1 underline-offset-[3px] transition-colors duration-150 hover:bg-accent-soft"
      data-rz="odkaz-zvycajnych"
    >
      Zvyčajné počty
    </Link>
  )
}

/**
 * Pás návrhu nad mriežkou (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5 `PasZvycajnych`, UKS 3): „Zvyčajne býva v takomto
 * byte 25 zásuviek, 12 vypínačov …“ (veta a čísla z pohľadu `pasZvycajnych`) a „Vyplniť zvyčajné počty“ – vyplní iba
 * prázdne riadky, jedna zmena, oznam „Vyplnené zvyčajnými počtami“ s Vrátiť. Keď nie je čo vyplniť, pás zmizne. Admin
 * má tichý odkaz „Zvyčajné počty“ do Správy (pri páse, inak samostatne nad mriežkou). Vzhľad ako odporúčanie kroku.
 */
export function PasZvycajnych({ krok }: { krok: Krok }) {
  const { z, konfig, zmen, akcia, upravy, data, otvoreny, otvor, idStlpca } = useDynamicky()
  const pas = useMemo(() => (upravy ? pasZvycajnych(z, krok) : null), [upravy, z, krok])
  const vetaRef = useZvyraznenie<HTMLSpanElement>(`pz:${krok.id}`, pas?.veta ?? '')
  if (!pas) {
    return data.admin && upravy ? (
      <div className="-my-2 flex justify-end" data-rz="zvycajne-odkaz">
        <OdkazZvycajnych krok={krok.id} />
      </div>
    ) : null
  }
  const vypln = () => {
    const v = vyplnZvycajne(akcia, konfig, krok.id, pas.kody)
    if (v.pridane.length === 0) return
    // otvorený prázdny stĺpec dostal výskyt s novým id – editor ostane pri ňom
    const otvorena = krok.dlazdice.find((dl) => otvoreny !== null && !jeZapnuta(konfig, dl.id) && idStlpca(dl.id) === otvoreny)
    const novy = otvorena ? v.pridane.find((p) => p.dlazdica === otvorena.id)?.vyskyt : undefined
    flushSync(() => {
      if (zmen(v.konfig, { oznam: 'Vyplnené zvyčajnými počtami', fokus: '[data-rz="nadpis-kroku"]' }) && novy) otvor(novy)
    })
    // pás zmizol – focus na nadpis kroku (nestratí sa na body)
    document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true })
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="pas-zvycajnych">
      <Icon name="ziarovka" size={18} />
      <span ref={vetaRef} className="-mx-1 min-w-0 flex-1 basis-56 rounded-md px-1 num" data-rz="veta-zvycajnych">
        {pas.veta}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Button variant="secondary" size="sm" onClick={vypln} data-rz="vyplnit-zvycajne">
          <Icon name="plus" size={16} />
          Vyplniť zvyčajné počty
        </Button>
        {data.admin && <OdkazZvycajnych krok={krok.id} />}
      </span>
    </div>
  )
}
