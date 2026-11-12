/**
 * Pamäť asistenta počas práce s jednou verziou rozpočtu (jeden obchod): čo sa už hľadalo a čo používateľ zamietol.
 * Prežije zatvorenie a znovuotvorenie modulu aj prepnutie Interné / Pre klienta (obchod ostáva), zabudne sa s obchodom
 * (iná verzia, obnovenie stránky).
 *
 * - `overene` – položky, pre ktoré hľadanie ceny v katalógu a histórii (bez AI) nenašlo zdroj,
 * - `skusaneAi` – položky, pre ktoré ani AI nenašla podobný predmet (AI sa pre ne znova nevolá – šetrí limit),
 * - `zamietnute` – položky, ktorých návrh ceny používateľ zamietol (v zozname ani v mriežke sa už neukážu),
 * - `zdroje` – id návrhu → popis zdroja („priemer zo 6 zákaziek za 12 mesiacov“) do zoznamu návrhov cien.
 */
export type PamatAsistenta = {
  readonly overene: Set<string>
  readonly skusaneAi: Set<string>
  readonly zamietnute: Set<string>
  readonly zdroje: Map<string, string>
  /** zvýši sa pri každej zmene (pre `useSyncExternalStore`) */
  verzia: number
  readonly posluchaci: Set<() => void>
}

const pamate = new WeakMap<object, PamatAsistenta>()

/** Pamäť pre obchod (vytvorí sa pri prvom použití). */
export function pamatAsistenta(obchod: object): PamatAsistenta {
  let p = pamate.get(obchod)
  if (!p) {
    p = { overene: new Set(), skusaneAi: new Set(), zamietnute: new Set(), zdroje: new Map(), verzia: 0, posluchaci: new Set() }
    pamate.set(obchod, p)
  }
  return p
}

/** Zmena pamäte: upraví ju a upozorní poslucháčov. */
export function zmenPamat(p: PamatAsistenta, zmena: (p: PamatAsistenta) => void): void {
  zmena(p)
  p.verzia++
  for (const f of [...p.posluchaci]) f()
}

/** Prihlásenie na zmeny pamäte; vráti odhlásenie. */
export function odoberajPamat(p: PamatAsistenta, f: () => void): () => void {
  p.posluchaci.add(f)
  return () => p.posluchaci.delete(f)
}
