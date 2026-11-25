/**
 * Stav rozpočtu na klientovi: obchod s históriou Späť / Znova, automatickým ukladaním, optimistic locking a návrhmi.
 * Bez závislosti na Reacte – väzby pre React sú v `@/lib/store/react`.
 */
export { aplikujIsto, vytvorObchod } from './obchod'
export type {
  DoplnenieDavky,
  Hlaska,
  MoznostiObchodu,
  MoznostiVykonania,
  Navrh,
  NovyNavrh,
  Obchod,
  PociatocnyStav,
  RezimUprav,
  StavObchodu,
  StavUkladania,
  Ukladanie,
  VysledokVykonania,
} from './obchod'

export { vytvorVypocet } from './vypocet'
export type { Vypocitaj } from './vypocet'

export { plytkoRovnake, vyber } from './vyber'
export type { PamatVyberu, Rovnake } from './vyber'

export { formatujCas, nazovEntity, textKonfliktu, TEXTY } from './texty'
