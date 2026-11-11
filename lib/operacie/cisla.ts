/**
 * Desatinné čísla v operáciách: Zod schémy (formát, rozsah, presnosť) a zaokrúhlenie vstupu z polí.
 *
 * Čísla sú reťazce s bodkou bez znamienka a exponentu („12.5“, „0.2143586807“). Záporné hodnoty sú neprípustné.
 * Presnosť sa počíta bez koncových núl („12.50“ má 1 desatinné miesto). Pri aplikovaní sa číslo uloží
 * v kanonickom tvare (`kanonicke`), takže „12.50“ a „12.5“ sú v stave rozpočtu to isté.
 */
import { z } from '@/lib/zod'

import type { Cislo } from '@/lib/kalkulacia'
import { plural } from '@/lib/kalkulacia'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'

const RE_DESATINNE = /^(?:0|[1-9]\d*)(?:\.\d+)?$/

/** Počet platných desatinných miest (bez koncových núl). */
export function pocetDesatinnych(x: string): number {
  const bodka = x.indexOf('.')
  return bodka < 0 ? 0 : x.slice(bodka + 1).replace(/0+$/, '').length
}

/** Pravidlá jednotlivých druhov čísel (presnosť ako v DB: množstvá 3, ceny MJ 4 desatinné miesta). */
export const PRAVIDLA_CISEL = {
  mnozstvo: { nazov: 'Množstvo', miest: 3, max: '1000000000' },
  cena: { nazov: 'Cena', miest: 4, max: '1000000000' },
  /** prirážka ako podiel (0.2 = 20 %); 10 desatinných miest kvôli cieľovej sume (ANALYZA §3) */
  prirazka: { nazov: 'Prirážka', miest: 10, max: '100' },
  rabat: { nazov: 'Rabat', miest: 10, max: '1' },
  podiel: { nazov: 'Podiel splátky', miest: 6, max: '1' },
  sadzbaDph: { nazov: 'Sadzba DPH', miest: 4, max: '1' },
  vymera: { nazov: 'Hodnota výmery', miest: 3, max: '1000000000' },
} as const satisfies Record<string, { nazov: string; miest: number; max: string }>

export type DruhCisla = keyof typeof PRAVIDLA_CISEL

/** Zod schéma nezáporného desatinného čísla daného druhu so slovenskými hláškami a popisom pre AI. */
export function schemaCisla(druh: DruhCisla, popis: string) {
  const { nazov, miest, max } = PRAVIDLA_CISEL[druh]
  const formatOk = (x: string) => RE_DESATINNE.test(x)
  return z
    .string()
    .regex(RE_DESATINNE, {
      error: `${nazov} musí byť nezáporné číslo zapísané ako text s desatinnou bodkou, napr. „12.5“.`,
    })
    .refine((x) => !formatOk(x) || pocetDesatinnych(x) <= miest, {
      error: `${nazov} smie mať najviac ${plural(miest, 'desatinné miesto', 'desatinné miesta', 'desatinných miest')}.`,
    })
    .refine((x) => !formatOk(x) || d(x).lte(max), { error: `${nazov} smie byť najviac ${max}.` })
    .describe(popis)
}

/** Kanonický tvar čísla („12.50“ → „12.5“, „0.0“ → „0“). */
export function kanonicke(x: Cislo): Cislo {
  return cislo(d(x))
}

/** Kanonický tvar alebo null. */
export function kanonickeN(x: Cislo | null): Cislo | null {
  return x === null ? null : kanonicke(x)
}

/** Zaokrúhli číslo na presnosť druhu (ROUND_HALF_UP) – vstup z poľa môže mať viac desatinných miest, než sa ukladá. */
export function naPresnost(x: Cislo, druh: DruhCisla): Cislo {
  return cislo(d(x).toDecimalPlaces(PRAVIDLA_CISEL[druh].miest, D.ROUND_HALF_UP))
}

/** Je číslo v rozsahu druhu (0 až max)? Zápor a väčšie číslo pole zahodí ako neplatné. */
export function vRozsahu(x: Cislo, druh: DruhCisla): boolean {
  const v = d(x)
  return !v.isNeg() && v.lte(PRAVIDLA_CISEL[druh].max)
}

/** Rovnaké čísla (aj „12.5“ a „12.50“); null sa rovná iba null. */
export function rovnakeCisla(a: Cislo | null, b: Cislo | null): boolean {
  if (a === null || b === null) return a === b
  return d(a).eq(d(b))
}
