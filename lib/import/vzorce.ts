/**
 * Práca so vzorcami Excelu: vzorce z konštánt, odkazy na bunky a pokrytie súčtových vzorcov.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { vyhodnotVyraz } from '@/lib/kalkulacia'

import type { Harok } from './zosit'

const RE_KONST = /^=[0-9.+\-*/() ]+$/
// odkaz na bunku v tom istom hárku (nie „Zhrnutie!$H$3“), rozsah „G7:G74“ alebo jedna bunka „G3“
const RE_ROZSAH = /(?<![A-Za-z0-9_!$])\$?([A-Z]{1,3})\$?(\d+):\$?([A-Z]{1,3})\$?(\d+)/g
const RE_ODKAZ = /(?<![A-Za-z0-9_!$])\$?([A-Z]{1,3})\$?(\d+)(?![\d(])/g

/** Je to vzorec iba z čísel a + − × / () (napr. „=3.426+2.934“)? */
export function jeKonstVzorec(vzorec: string | null): vzorec is string {
  return vzorec !== null && RE_KONST.test(vzorec)
}

/** Vyhodnotí vzorec z konštánt (desatinná bodka) presne; null, ak sa nedá vyhodnotiť. */
export function vyhodnotKonstVzorec(vzorec: string): Cislo | null {
  const r = vyhodnotVyraz(vzorec.slice(1), {})
  return r.ok ? r.hodnota : null
}

export type Odkaz = { stlpec: string; riadok: number }

/** Odkazy vzorca na bunky toho istého hárku; rozsah sa rozbalí po riadkoch (stĺpec začiatku rozsahu). */
export function odkazy(vzorec: string): Odkaz[] {
  const out: Odkaz[] = []
  for (const m of vzorec.matchAll(RE_ROZSAH)) {
    const od = Number(m[2])
    const po = Number(m[4])
    for (let r = od; r <= po; r++) out.push({ stlpec: m[1] as string, riadok: r })
  }
  for (const m of vzorec.replace(RE_ROZSAH, ' ').matchAll(RE_ODKAZ)) {
    out.push({ stlpec: m[1] as string, riadok: Number(m[2]) })
  }
  return out
}

/**
 * Riadky položiek, ktoré súčtová bunka `stlpec{riadok}` zahŕňa (rekurzívne cez súčty sekcií), s násobnosťou.
 * Odkaz na riadok, ktorý nie je položkou (súčet sekcie), sa rozbalí; iné stĺpce sa ignorujú.
 */
export function pokrytie(harok: Harok, stlpec: string, riadok: number, riadkyPoloziek: Set<number>, hlbka = 0): Map<number, number> {
  const out = new Map<number, number>()
  const vzorec = harok.bunka(stlpec, riadok).vzorec
  if (vzorec === null || hlbka > 5) return out
  for (const o of odkazy(vzorec)) {
    if (o.stlpec !== stlpec) continue
    if (riadkyPoloziek.has(o.riadok)) {
      out.set(o.riadok, (out.get(o.riadok) ?? 0) + 1)
    } else {
      for (const [r, n] of pokrytie(harok, stlpec, o.riadok, riadkyPoloziek, hlbka + 1)) out.set(r, (out.get(r) ?? 0) + n)
    }
  }
  return out
}
