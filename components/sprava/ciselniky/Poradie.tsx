'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { posun, textPoradia, type Smer } from './poradie'

/**
 * Zmena poradia v zoznamoch Správy: tlačidlá Hore / Dole (ovládateľné klávesnicou), okamžitý posun v zozname,
 * ukladanie na server za sebou (rýchle klikanie nepreskočí ani neprehádže poradie), návrat focusu na to isté
 * tlačidlo po presune riadku (aj na okraji) a oznámenie nového miesta pre čítačky.
 */

const TLACIDLO = 'grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent'

/**
 * Hore / Dole pre jeden riadok. Na okraji je tlačidlo `aria-disabled` (nie `disabled`), aby focus po presune na
 * okraj neodišiel na `body`.
 */
export function TlacidlaPoradia({
  nazov,
  kluc,
  prvy,
  posledny,
  onPosun,
  className,
}: {
  /** názov riadku v popise tlačidla („Posunúť m² vyššie“) */
  nazov: string
  /** kľúč riadku (návrat focusu po presune) */
  kluc: string
  prvy: boolean
  posledny: boolean
  onPosun: (smer: Smer) => void
  className?: string
}) {
  return (
    <span className={cx('flex shrink-0', className)} data-poradie={kluc}>
      <button
        type="button"
        data-smer="hore"
        aria-label={`Posunúť ${nazov} vyššie`}
        aria-disabled={prvy || undefined}
        onClick={() => {
          if (!prvy) onPosun('hore')
        }}
        className={TLACIDLO}
      >
        <Icon name="chevron" size={18} className="-rotate-90" />
      </button>
      <button
        type="button"
        data-smer="dole"
        aria-label={`Posunúť ${nazov} nižšie`}
        aria-disabled={posledny || undefined}
        onClick={() => {
          if (!posledny) onPosun('dole')
        }}
        className={TLACIDLO}
      >
        <Icon name="chevron" size={18} className="rotate-90" />
      </button>
    </span>
  )
}

export type VysledokZoradenia<T> = { ok: true; zoznam: T[] } | { ok: false; sprava: string }

/**
 * Stav poradia zoznamu: `posun(index, smer)` posunie riadok hneď (optimisticky), uloží celé poradie cez `uloz`
 * (za sebou, nie súbežne) a po poslednej odpovedi prevezme zoznam zo servera. Pri chybe vráti posledné potvrdené
 * poradie a zavolá `onChyba`. `oznam` = text pre `role="status"` (čítačky), `kontajner` = callback ref prvku so
 * zoznamom (v ňom sa po presune hľadá tlačidlo na návrat focusu), `uklada` = poradie sa práve ukladá (`aria-busy`).
 */
export function usePoradie<T>({
  polozky,
  nastav,
  kluc,
  nazov,
  uloz,
  onChyba,
}: {
  polozky: readonly T[]
  nastav: (zoznam: T[]) => void
  kluc: (t: T) => string
  nazov: (t: T) => string
  uloz: (kluce: string[]) => Promise<VysledokZoradenia<T>>
  onChyba: (sprava: string) => void
}) {
  const fronta = useRef<Promise<void>>(Promise.resolve())
  const cakajuce = useRef(0)
  const potvrdene = useRef<readonly T[]>(polozky)
  const fokus = useRef<{ kluc: string; smer: Smer } | null>(null)
  const kontajner = useRef<HTMLElement | null>(null)
  const nastavKontajner = useCallback((el: HTMLElement | null) => {
    kontajner.current = el
  }, [])
  const [oznam, setOznam] = useState('')
  const [uklada, setUklada] = useState(false)

  // zoznam zo servera (založenie, úprava, odpoveď poradia) je potvrdený, kým nečaká žiadny posun
  useEffect(() => {
    if (cakajuce.current === 0) potvrdene.current = polozky
  }, [polozky])

  // presun riadku v DOM zoberie focus – vráti sa na to isté tlačidlo
  useLayoutEffect(() => {
    const f = fokus.current
    if (!f || !kontajner.current) return
    fokus.current = null
    const skupina = [...kontajner.current.querySelectorAll<HTMLElement>('[data-poradie]')].find((el) => el.dataset.poradie === f.kluc)
    // aj na okraji ostáva focus na tom istom tlačidle (je `aria-disabled`, nie `disabled`)
    skupina?.querySelector<HTMLButtonElement>(`[data-smer="${f.smer}"]`)?.focus()
  }, [polozky])

  const posunRiadok = useCallback(
    (index: number, smer: Smer) => {
      const novy = posun(polozky, index, smer)
      const riadok = polozky[index]
      if (!novy || riadok === undefined) return
      fokus.current = { kluc: kluc(riadok), smer }
      nastav(novy)
      setOznam(textPoradia(nazov(riadok), smer === 'hore' ? index - 1 : index + 1, novy.length))
      cakajuce.current += 1
      setUklada(true)
      fronta.current = fronta.current.then(async () => {
        let v: VysledokZoradenia<T>
        try {
          v = await uloz(novy.map(kluc))
        } catch {
          v = { ok: false, sprava: 'Poradie sa nepodarilo uložiť. Skontrolujte pripojenie a skúste to znova.' }
        }
        cakajuce.current -= 1
        if (cakajuce.current === 0) setUklada(false)
        if (v.ok) {
          potvrdene.current = v.zoznam
          if (cakajuce.current === 0) nastav(v.zoznam)
        } else {
          onChyba(v.sprava)
          if (cakajuce.current === 0) nastav([...potvrdene.current])
        }
      })
    },
    [polozky, nastav, kluc, nazov, uloz, onChyba],
  )

  return { posun: posunRiadok, oznam, kontajner: nastavKontajner, uklada }
}

/** Oznámenie pre čítačky (posun v poradí) – neviditeľné. */
export function OznamPoradia({ text }: { text: string }) {
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  )
}
