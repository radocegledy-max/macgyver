/**
 * Poradie položiek, sekcií a výmer.
 *
 * `poradie` je kľúč triedenia (môže byť aj desatinné číslo). Engine triedi stabilne (sekcia, poradie), pri zhode
 * rozhoduje poradie v poli. Vkladanie preto mení iba vloženú entitu: nová dostane poradie medzi susedmi
 * (alebo o 1 za posledným) a v poli sa vloží hneď za predchodcu. Tak zostane pole zoradené a inverzná operácia
 * (vloženie za pôvodného predchodcu s pôvodným poradím) vráti pole presne do pôvodného stavu.
 */

export type SPoradim = { poradie: number }

export type Umiestnenie = {
  /** index v poli, na ktorý sa entita vloží (v poli bez nej) */
  index: number
  poradie: number
}

export type ChybaUmiestnenia = { chyba: string }

/** Prvky skupiny (napr. položky jednej sekcie) v poradí triedenia s indexmi v poli. */
export function zoradene<T extends SPoradim>(pole: readonly T[], patri: (x: T) => boolean): { x: T; index: number }[] {
  return pole
    .map((x, index) => ({ x, index }))
    .filter((p) => patri(p.x))
    .sort((a, b) => a.x.poradie - b.x.poradie)
}

/** Poradie medzi dvoma susedmi (pri zhode alebo strate presnosti rozhodne poradie v poli). */
export function poradieMedzi(pred: number | null, po: number | null): number {
  if (pred !== null && po !== null) return (pred + po) / 2
  if (pred !== null) return pred + 1
  if (po !== null) return po - 1
  return 1
}

/**
 * Umiestnenie novej entity do skupiny.
 * @param skupina prvky skupiny v poradí triedenia (`zoradene`) – bez vkladanej entity
 * @param za id predchodcu; null = na začiatok; undefined = na koniec
 * @param poradie explicitné poradie (inverzné operácie); musí ležať medzi susedmi
 * @param indexPrazdnej index v poli pre prázdnu skupinu
 */
export function umiestni<T extends SPoradim>(
  skupina: { x: T; index: number }[],
  idPrvku: (x: T) => string,
  za: string | null | undefined,
  poradie: number | undefined,
  indexPrazdnej: () => number,
): Umiestnenie | ChybaUmiestnenia {
  let i: number
  if (za === undefined) {
    i = skupina.length - 1
  } else if (za === null) {
    i = -1
  } else {
    i = skupina.findIndex((p) => idPrvku(p.x) === za)
    if (i < 0) return { chyba: `„${za}“` }
  }
  const pred = skupina[i] ?? null
  const po = skupina[i + 1] ?? null
  const index = pred ? pred.index + 1 : po ? po.index : indexPrazdnej()
  if (poradie === undefined) {
    return { index, poradie: poradieMedzi(pred && pred.x.poradie, po && po.x.poradie) }
  }
  if ((pred && poradie < pred.x.poradie) || (po && poradie > po.x.poradie)) {
    return { chyba: 'poradie' }
  }
  return { index, poradie }
}

/** Id predchodcu entity v skupine (null = je prvá) – pre inverzné vloženie. */
export function predchodca<T extends SPoradim>(
  skupina: { x: T; index: number }[],
  idPrvku: (x: T) => string,
  id: string,
): string | null {
  const i = skupina.findIndex((p) => idPrvku(p.x) === id)
  const pred = skupina[i - 1]
  return pred ? idPrvku(pred.x) : null
}

/** Nové pole s prvkom vloženým na index. */
export function vloz<T>(pole: readonly T[], index: number, prvok: T): T[] {
  return [...pole.slice(0, index), prvok, ...pole.slice(index)]
}

/** Nové pole bez prvku na indexe. */
export function bez<T>(pole: readonly T[], index: number): T[] {
  return [...pole.slice(0, index), ...pole.slice(index + 1)]
}

/** Nové pole s nahradeným prvkom na indexe. */
export function nahrad<T>(pole: readonly T[], index: number, prvok: T): T[] {
  const kopia = [...pole]
  kopia[index] = prvok
  return kopia
}
