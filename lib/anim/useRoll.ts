/**
 * Pretáčanie čísel (Main:1093–1111, rozbor §6.3).
 *
 * Komponent vykresľuje cieľový text sám (presný formát z enginu); hook pri zmene cieľa animuje pomocný
 * objekt `{ v }` zo starej hodnoty na novú a medzihodnoty zapisuje do textového uzla prvku. Na konci vráti
 * presne ten text, ktorý vykreslil React. Prvé vykreslenie sa neanimuje (okrem voliteľného `nabeh`).
 * Pri obmedzenom pohybe sa hodnota zobrazí hneď.
 *
 * ```tsx
 * import { eur } from '@/lib/kalkulacia/format'
 * const ref = useRoll<HTMLElement>(sumy.bezDph, eur)
 * return <dd ref={ref} className="… num">{eur(sumy.bezDph)}</dd>
 * ```
 *
 * Podmienky: cieľový text je jediný (alebo prvý) textový uzol v prvku. Medzihodnoty formátuje `formatuj` – tá istá
 * funkcia enginu ako pre cieľ (`eur`, `pct` z lib/kalkulacia/format). Medzihodnota animácie je `number`; na
 * desatinný reťazec ju prevedie jediné miesto, `cisloZMedzihodnoty`, takže formátovanie je iba v engine.
 * `ciel` = null (napr. prirážka pri nulovom náklade, „—“) sa nepretáča.
 */
import { animate, type EasingParam, type JSAnimation } from 'animejs'
import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react'
import type { Cislo } from '@/lib/kalkulacia/typy'
import { jeObmedzenyPohyb } from './pohyb'

/** Zmena menšia ako toto sa neanimuje (Main:1097). */
export const PRAH_ZMENY = 0.00005

export type MoznostiRoll = {
  /** Trvanie pretočenia v ms (predvolene 280). */
  trvanie?: number
  /** Krivka (predvolene 'outCubic'). */
  ease?: EasingParam
  /** Zasvietenie farbou skupiny `--g` (inak `--color-stavba`) na 300 ms pri zmene (predvolene áno). */
  zasvietit?: boolean
  /** Úvodný nábeh pri pripojení, napr. suma zákazky `{ od: 0, trvanie: 1100, ease: 'outExpo' }` (Main:1255). */
  nabeh?: { od: number; trvanie?: number; ease?: EasingParam }
}

/**
 * Odkiaľ pretáčať, alebo null, ak sa nemá pretáčať nič.
 * `predosla` = predchádzajúci cieľ (null pri prvom vykreslení), `bezi` = aktuálna medzihodnota bežiacej animácie.
 */
export function zaciatokPretocenia(
  predosla: number | null,
  nova: number,
  bezi: number | null,
  nabehOd?: number,
): number | null {
  if (!Number.isFinite(nova)) return null
  if (predosla === null) return nabehOd === undefined ? null : nabehOd
  if (Math.abs(predosla - nova) <= PRAH_ZMENY) return null
  return bezi ?? predosla
}

/**
 * Medzihodnota animácie (`number`) → desatinný reťazec pre formátovanie enginu. Jediné miesto, kde sa číslo
 * z animácie mení na `Cislo`; zápis s exponentom („1e-7“) decimal.js prijme. Neplatné číslo → „0“.
 */
export function cisloZMedzihodnoty(hodnota: number): Cislo {
  return Number.isFinite(hodnota) && hodnota !== 0 ? String(hodnota) : '0'
}

type Beh = { animacia: JSAnimation; pomocny: { v: number }; text: Text; koncovy: string }

/** Zastaví bežiace pretáčanie a vráti do textu cieľovú hodnotu (nikdy neostane visieť medzihodnota). */
function zastav(beh: { current: Beh | null }) {
  const b = beh.current
  beh.current = null
  if (!b) return
  b.animacia.cancel()
  if (b.text.nodeValue !== b.koncovy) b.text.nodeValue = b.koncovy
}

function prvyTextovyUzol(prvok: Element): Text | null {
  const prechod = document.createTreeWalker(prvok, NodeFilter.SHOW_TEXT)
  return prechod.nextNode() as Text | null
}

function premenna(prvok: Element, meno: string): string {
  return getComputedStyle(prvok).getPropertyValue(meno).trim()
}

export function useRoll<T extends HTMLElement = HTMLElement>(
  ciel: Cislo | null,
  formatuj: (hodnota: Cislo) => string,
  moznosti: MoznostiRoll = {},
): RefObject<T | null> {
  const ref = useRef<T | null>(null)
  const predosla = useRef<number | null>(null)
  const beh = useRef<Beh | null>(null)
  const sviet = useRef(false)
  const cislo = ciel === null ? Number.NaN : Number(ciel)
  const { trvanie = 280, ease = 'outCubic', zasvietit = true, nabeh } = moznosti

  const pretoc = useEffectEvent((prvok: T) => {
    const text = prvyTextovyUzol(prvok)
    const bezi = beh.current && !beh.current.animacia.completed ? beh.current.pomocny.v : null
    const prvy = predosla.current === null
    const od = zaciatokPretocenia(predosla.current, cislo, bezi, nabeh?.od)
    predosla.current = Number.isFinite(cislo) ? cislo : predosla.current
    if (od === null || !text) return

    zastav(beh)
    // cieľový text = to isté, čo vykreslil React (rovnaká funkcia formátovania); nie text.nodeValue – ten môže
    // po prerušenej animácii ukazovať medzihodnotu, ktorú React neprepíše (jeho text sa nezmenil)
    const koncovy = ciel === null ? (text.nodeValue ?? '') : formatuj(ciel)
    if (jeObmedzenyPohyb()) {
      if (text.nodeValue !== koncovy) text.nodeValue = koncovy
      return
    }

    const pomocny = { v: od }
    text.nodeValue = formatuj(cisloZMedzihodnoty(od))
    const animacia = animate(pomocny, {
      v: cislo,
      duration: prvy && nabeh ? (nabeh.trvanie ?? 1100) : trvanie,
      ease: prvy && nabeh ? (nabeh.ease ?? 'outExpo') : ease,
      onUpdate: () => {
        text.nodeValue = formatuj(cisloZMedzihodnoty(pomocny.v))
      },
      onComplete: () => {
        text.nodeValue = koncovy
      },
    })
    beh.current = { animacia, pomocny, text, koncovy }

    if (zasvietit && !prvy && !sviet.current) {
      sviet.current = true
      const zaklad = getComputedStyle(prvok).color
      const farba = premenna(prvok, '--g') || premenna(document.documentElement, '--color-stavba')
      animate(prvok, {
        color: [farba, zaklad],
        duration: 300,
        ease: 'outCubic',
        onComplete: () => {
          sviet.current = false
          prvok.style.color = ''
        },
      })
    }
  })

  useLayoutEffect(() => {
    if (ref.current) pretoc(ref.current)
  }, [cislo])

  // pri odpojení zastaviť a zabudnúť predchádzajúci cieľ (v StrictMode sa nábeh po opätovnom pripojení zopakuje)
  useLayoutEffect(() => {
    const stav = { beh, predosla }
    return () => {
      zastav(stav.beh)
      stav.predosla.current = null
    }
  }, [])

  return ref
}
