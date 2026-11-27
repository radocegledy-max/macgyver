/**
 * Podmienky v editore Správy bez vnárania na obrazovke (docs/KONFIGURATOR-DYNAMICKY.md §3.4):
 *
 * - **podmienka výskytu** sa upravuje ako „a zároveň“ riadkov, z ktorých každý je „alebo“ jednoduchých podmienok
 *   (`Farba má značku farebna · a zároveň · Rozsah je Jedna stena`) – konjunktívny tvar. Každú podmienku schémy sa
 *   dá previesť bez zmeny významu (De Morgan, roznásobenie), uloží sa v tomto tvare;
 * - **podmienka stavu** (detaily, odporúčania) ako „keď je vybraná ktorákoľvek z … a nie je vybraná …“; iný tvar
 *   editor ukáže vetou a ponúkne nahradiť jednoduchým.
 */
import type { Id, PodmienkaPrace, PodmienkaStavu, PodmienkaVyskytu } from '@/lib/kalkulacia/konfigurator/typy'

export type Atom = { parameter: Id; je: Id[] } | { parameter: Id; znacka: string } | { parameter: Id; zapnuty: boolean }
/** jednoduchá podmienka, prípadne zápor („nie je“, „nemá značku“) */
export type Literal = { atom: Atom; nie: boolean }
/** riadok „alebo“ */
export type Klauzula = Literal[]
/** riadky „a zároveň“ */
export type Cnf = Klauzula[]

type Nnf = { a: Nnf[] } | { o: Nnf[] } | { lit: Literal }

function literal(atom: Atom, nie: boolean): Literal {
  // prepínač: „nezaškrtnuté“ je hodnota, nie zápor
  if ('zapnuty' in atom && nie) return { atom: { parameter: atom.parameter, zapnuty: !atom.zapnuty }, nie: false }
  return { atom, nie }
}

function nnf(p: PodmienkaVyskytu, neg: boolean): Nnf {
  if ('nie' in p) return nnf(p.nie, !neg)
  if ('vsetky' in p) return neg ? { o: p.vsetky.map((x) => nnf(x, true)) } : { a: p.vsetky.map((x) => nnf(x, false)) }
  if ('niektora' in p) return neg ? { a: p.niektora.map((x) => nnf(x, true)) } : { o: p.niektora.map((x) => nnf(x, false)) }
  return { lit: literal(p, neg) }
}

function cnf(n: Nnf): Cnf {
  if ('lit' in n) return [[n.lit]]
  if ('a' in n) return n.a.flatMap(cnf)
  return n.o.reduce<Cnf>((acc, x) => acc.flatMap((k) => cnf(x).map((k2) => [...k, ...k2])), [[]])
}

/** Podmienka výskytu → riadky „a zároveň“ z „alebo“ (null = vždy = žiadny riadok). */
export function doCnf(p: PodmienkaVyskytu | null): Cnf {
  return p === null ? [] : cnf(nnf(p, false))
}

function zLiteralu(l: Literal): PodmienkaVyskytu {
  return l.nie ? { nie: l.atom } : l.atom
}

/** Riadky → podmienka výskytu (prázdne riadky vypadnú; žiadny = null = vždy). */
export function zCnf(c: Cnf): PodmienkaVyskytu | null {
  const klauzuly = c.filter((k) => k.length > 0).map((k): PodmienkaVyskytu => (k.length === 1 ? zLiteralu(k[0] as Literal) : { niektora: k.map(zLiteralu) }))
  if (klauzuly.length === 0) return null
  return klauzuly.length === 1 ? (klauzuly[0] as PodmienkaVyskytu) : { vsetky: klauzuly }
}

// ---------------------------------------------------------------------------------------------------------------
// Podmienka stavu
// ---------------------------------------------------------------------------------------------------------------

/**
 * Dlaždica alebo celý krok („čokoľvek v kroku“); dlaždica s `ak` = pridaná a aspoň jeden jej výskyt má takú voľbu
 * („Zásuvky – Čo sa robí je Nový vývod“, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 5).
 */
export type PrvokStavu = { druh: 'dlazdica'; id: Id; ak?: PodmienkaVyskytu; sMiestnostou?: true } | { druh: 'krok'; id: Id }
/** `vsetky` = „keď sú vybrané všetky z“ (inak „ktorákoľvek z“) – iba editor, ktorý to dovolí (odporúčanie z iného konfigurátora). */
export type JednoduchyStav = { je: PrvokStavu[]; nieJe: PrvokStavu[]; vsetky?: boolean }

// `sMiestnostou` (05 – „Podlaha s miestnosťou“) sa pri úprave nesmie stratiť
const prvok = (p: PodmienkaStavu): PrvokStavu | null =>
  'dlazdica' in p
    ? { druh: 'dlazdica', id: p.dlazdica, ...(p.ak !== undefined ? { ak: p.ak } : {}), ...(p.sMiestnostou ? { sMiestnostou: true as const } : {}) }
    : 'krok' in p
      ? { druh: 'krok', id: p.krok }
      : null
const zPrvku = (p: PrvokStavu): PodmienkaStavu =>
  p.druh === 'dlazdica' ? { dlazdica: p.id, ...(p.ak !== undefined ? { ak: p.ak } : {}), ...(p.sMiestnostou ? { sMiestnostou: true as const } : {}) } : { krok: p.id }

/**
 * Podmienka stavu v jednoduchom tvare, inak null (zložitú editor ukáže vetou). S `vsetky` aj „všetky z“ – dva a viac
 * kladných prvkov naraz (stierkovanie a maľba); bez nej ako doteraz iba „ktorákoľvek z“.
 */
export function jednoduchyStav(p: PodmienkaStavu, moznosti: { vsetky?: boolean } = {}): JednoduchyStav | null {
  const casti = 'vsetky' in p ? p.vsetky : [p]
  const out: JednoduchyStav = { je: [], nieJe: [] }
  let kladne = 0
  let sNiektorou = false
  for (const c of casti) {
    const x = prvok(c)
    if (x) {
      out.je.push(x)
      kladne++
    } else if ('niektora' in c) {
      const prvky = c.niektora.map(prvok)
      if (prvky.some((y) => y === null)) return null
      out.je.push(...(prvky as PrvokStavu[]))
      kladne++
      sNiektorou = true
    } else if ('nie' in c) {
      const y = prvok(c.nie)
      if (!y) return null
      out.nieJe.push(y)
    } else {
      return null
    }
  }
  // dva kladné členy znamenajú „a zároveň“ – „ktorákoľvek z“ to nevie, „všetky z“ áno (iba samé prvky)
  if (kladne <= 1) return out
  return moznosti.vsetky && !sNiektorou ? { ...out, vsetky: true } : null
}

/** Jednoduchý tvar → podmienka stavu; bez „je vybraná“ null (podmienka chýba). */
export function zJednoduchehoStavu(s: JednoduchyStav): PodmienkaStavu | null {
  if (s.je.length === 0) return null
  const nie = s.nieJe.map((x): PodmienkaStavu => ({ nie: zPrvku(x) }))
  if (s.vsetky && s.je.length > 1) return { vsetky: [...s.je.map(zPrvku), ...nie] }
  const kladna: PodmienkaStavu = s.je.length === 1 ? zPrvku(s.je[0] as PrvokStavu) : { niektora: s.je.map(zPrvku) }
  if (nie.length === 0) return kladna
  return { vsetky: [kladna, ...nie] }
}

// ---------------------------------------------------------------------------------------------------------------
// Podmienka nad prácou (materiál k práci – docs/KONFIGURATOR-MATERIAL.md §7)
// ---------------------------------------------------------------------------------------------------------------

/** Jednoduchá podmienka nad prácou: parameter práce alebo jej súčasť („práca má zapnuté Sieťka“). */
export type AtomPrace = Atom | { sucast: Id; zapnuta: boolean }
export type LiteralPrace = { atom: AtomPrace; nie: boolean }
/** riadky „a zároveň“ z „alebo“ – ako pri podmienke výskytu */
export type CnfPrace = LiteralPrace[][]

type NnfPrace = { a: NnfPrace[] } | { o: NnfPrace[] } | { lit: LiteralPrace }

function literalPrace(atom: AtomPrace, nie: boolean): LiteralPrace {
  // súčasť „vypnutá“ je hodnota, nie zápor (ako prepínač)
  if ('sucast' in atom && nie) return { atom: { sucast: atom.sucast, zapnuta: !atom.zapnuta }, nie: false }
  if ('zapnuty' in atom && nie) return { atom: { parameter: atom.parameter, zapnuty: !atom.zapnuty }, nie: false }
  return { atom, nie }
}

function nnfPrace(p: PodmienkaPrace, neg: boolean): NnfPrace {
  if ('nie' in p) return nnfPrace(p.nie, !neg)
  if ('vsetky' in p) return neg ? { o: p.vsetky.map((x) => nnfPrace(x, true)) } : { a: p.vsetky.map((x) => nnfPrace(x, false)) }
  if ('niektora' in p) return neg ? { a: p.niektora.map((x) => nnfPrace(x, true)) } : { o: p.niektora.map((x) => nnfPrace(x, false)) }
  return { lit: literalPrace(p, neg) }
}

function cnfPrace(n: NnfPrace): CnfPrace {
  if ('lit' in n) return [[n.lit]]
  if ('a' in n) return n.a.flatMap(cnfPrace)
  return n.o.reduce<CnfPrace>((acc, x) => acc.flatMap((k) => cnfPrace(x).map((k2) => [...k, ...k2])), [[]])
}

/** Podmienka nad prácou → riadky „a zároveň“ z „alebo“ (null = pri každej práci = žiadny riadok). */
export function doCnfPrace(p: PodmienkaPrace | null): CnfPrace {
  return p === null ? [] : cnfPrace(nnfPrace(p, false))
}

function zLiteraluPrace(l: LiteralPrace): PodmienkaPrace {
  return l.nie ? { nie: l.atom } : l.atom
}

/** Riadky → podmienka nad prácou (prázdne riadky vypadnú; žiadny = null). */
export function zCnfPrace(c: CnfPrace): PodmienkaPrace | null {
  const klauzuly = c.filter((k) => k.length > 0).map((k): PodmienkaPrace => (k.length === 1 ? zLiteraluPrace(k[0] as LiteralPrace) : { niektora: k.map(zLiteraluPrace) }))
  if (klauzuly.length === 0) return null
  return klauzuly.length === 1 ? (klauzuly[0] as PodmienkaPrace) : { vsetky: klauzuly }
}
