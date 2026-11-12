'use client'

import { useSyncExternalStore } from 'react'
import './nabeh.css'

/** Atribút na <html>: obsah rozcestníka čaká na nástup (skrytý pred prvým vykreslením). */
export const ATRIBUT_NABEHU = 'data-rz-nabeh'

/**
 * Pri načítaní stránky rozcestníka zo servera by bol obsah najprv viditeľný a po hydratácii by ho nástup
 * (§6.1) skryl a znova vysunul – bliknutie. Tento inline skript (pred obsahom rozcestníka, s nonce z CSP)
 * preto nastaví atribút na <html>, podľa ktorého nabeh.css obsah na chvíľu skryje; skript nástupu
 * (Rozcestnik) prevezme skrytý stav cez `utils.set` a atribút zmaže.
 *
 * Bez JavaScriptu sa skript nespustí a obsah je viditeľný; pri `prefers-reduced-motion` a mimo rozcestníka
 * (priama URL modulu – rozcestník je pod prekrytím) atribút nenastaví. Ak by sa aplikácia nenačítala,
 * CSS obsah po 4 s ukáže.
 *
 * Skript patrí iba do HTML zo servera (a jeho hydratácie). Pri navigácii v aplikácii (napr. sprievodca → rozcestník)
 * by ho vytvoril až React na klientovi – prehliadač by ho nespustil a React by vo vývojovom režime varoval
 * („Encountered a script tag…“). Preto sa vykreslí iba so serverovým snímkom `useSyncExternalStore` (server
 * a hydratácia), nie pri pripojení na klientovi; nábeh to nemení (skrytý stav pri navigácii nastaví skript nástupu).
 */
const SKRIPT = `(function(){try{if(location.pathname==='/'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.setAttribute('${ATRIBUT_NABEHU}','')}catch(e){}})()`

const bezOdberu = () => () => {}

export function SkriptNabehu({ nonce }: { nonce?: string | undefined }) {
  const zoServera = useSyncExternalStore(
    bezOdberu,
    () => false,
    () => true,
  )
  if (!zoServera) return null
  return (
    <script
      nonce={nonce}
      // prehliadač po načítaní hodnotu nonce v DOM skryje → React by hlásil nezhodu
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SKRIPT }}
    />
  )
}
