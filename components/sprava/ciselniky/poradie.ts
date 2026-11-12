/**
 * Zmena poradia v zoznamoch Správy (číselníky, konfigurátory) tlačidlami Hore / Dole – čisté funkcie bez Reactu.
 */

export type Smer = 'hore' | 'dole'

/** Nový zoznam s položkou `index` posunutou o jedno miesto; na okraji (nedá sa posunúť) null. */
export function posun<T>(zoznam: readonly T[], index: number, smer: Smer): T[] | null {
  const ciel = smer === 'hore' ? index - 1 : index + 1
  if (index < 0 || index >= zoznam.length || ciel < 0 || ciel >= zoznam.length) return null
  const novy = [...zoznam]
  ;[novy[index], novy[ciel]] = [novy[ciel] as T, novy[index] as T]
  return novy
}

/** Oznámenie pre čítačky po posune: „„m²“ je na 3. mieste z 9.“ */
export function textPoradia(nazov: string, index: number, pocet: number): string {
  return `„${nazov}“ je na ${index + 1}. mieste z ${pocet}.`
}
