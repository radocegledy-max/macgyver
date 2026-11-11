/**
 * Výber zo stavu obchodu so stabilnou referenciou (pre `useSyncExternalStore`): kým sa nezmení snímka ani selektor,
 * vráti sa zapamätaná hodnota; nová hodnota, ktorá sa rovná predchádzajúcej (`rovnake`), vráti predchádzajúci objekt.
 * Komponent sa tak neprekreslí, keď sa zmenilo niečo, čo nečíta.
 */
export type Rovnake<U> = (a: U, b: U) => boolean

export type PamatVyberu<S, U> = { current: { stav: S; selektor: unknown; hodnota: U } | null }

export function vyber<S, U>(pamat: PamatVyberu<S, U>, stav: S, selektor: (s: S) => U, rovnake: Rovnake<U>): U {
  const p = pamat.current
  if (p && p.stav === stav && p.selektor === selektor) return p.hodnota
  const hodnota = selektor(stav)
  const vysledok = p && rovnake(p.hodnota, hodnota) ? p.hodnota : hodnota
  pamat.current = { stav, selektor, hodnota: vysledok }
  return vysledok
}

/** Plytká zhoda objektov a polí (prvky / hodnoty kľúčov cez Object.is). */
export function plytkoRovnake<U>(a: U, b: U): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return (
    ka.length === kb.length &&
    ka.every((k) => Object.hasOwn(b, k) && Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  )
}
