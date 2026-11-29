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

/**
 * Celý zoznam s novým poradím jeho časti (miestnosti s názvom, kódy bez názvu – kolo k20 C7): položky časti idú na
 * miesta, ktoré časť v celom zozname mala, ostatné ostanú na svojom mieste. Keď časť obsahuje všetky položky (celý
 * zoznam zo servera), platí taká, aká je.
 */
export function poradieCasti<T>(cely: readonly T[], cast: readonly T[], kluc: (t: T) => string): T[] {
  const vCasti = new Set(cast.map(kluc))
  if (cely.every((t) => vCasti.has(kluc(t)))) return [...cast]
  const vCelom = new Set(cely.map(kluc))
  const nove = cast.filter((t) => vCelom.has(kluc(t)))[Symbol.iterator]()
  return cely.map((t) => (vCasti.has(kluc(t)) ? (nove.next().value ?? t) : t))
}

/** Oznámenie pre čítačky po posune: „„m²“ je na 3. mieste z 9.“ */
export function textPoradia(nazov: string, index: number, pocet: number): string {
  return `„${nazov}“ je na ${index + 1}. mieste z ${pocet}.`
}
