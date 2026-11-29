/**
 * Náklad volania Claude API z počtu tokenov a cenníka (`konfiguracia.ts`). Iba decimal.js, nikdy float.
 *
 * Tokeny vstupu: `input_tokens` je iba necachovaný zvyšok; celý prompt = vstup + zápis do cache + čítanie z cache
 * (docs: prompt caching). Zápis do cache sa delí podľa TTL (`cache_creation.ephemeral_5m/1h_input_tokens`).
 * Pri záložnom modeli (`usage.iterations`) sa každá iterácia počíta cenníkom svojho modelu.
 */
import { cislo, d, D, NULA } from '@/lib/kalkulacia/desatinne'
import type { Desatinne } from '@/lib/kalkulacia/desatinne'
import type { Cislo } from '@/lib/kalkulacia/typy'

import type { CennikModelu } from './konfiguracia'
import { CENNIK_NEZNAMEHO, MODELY } from './konfiguracia'

/** Spotreba jedného volania v tvare, ktorý ukladá `ai_spotreba`. */
export type Tokeny = {
  vstup: number
  vystup: number
  cacheCitanie: number
  /** zápis do cache spolu (5 min + 1 h) */
  cacheZapis: number
  cacheZapis1h: number
}

/** Časť `usage` z odpovede API, ktorú potrebujeme (rovnaké polia má aj iterácia záložného modelu). */
export type UsageApi = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null
  iterations?: ReadonlyArray<UsageApi & { type?: string; model?: string | null }> | null
}

const MILION = d('1000000')

/** Cenník modelu pre prompt danej dĺžky (Haiku 5.5 má dve pásma). */
export function cennikModelu(model: string, dlzkaPromptu: number): CennikModelu {
  const m = MODELY[model]
  if (!m) return CENNIK_NEZNAMEHO
  return (m.pasma.find((p) => p.doTokenov === null || dlzkaPromptu <= p.doTokenov) ?? m.pasma.at(-1))!.cennik
}

/** Tokeny z `usage` (chýbajúce polia = 0). */
export function tokenyZUsage(u: UsageApi): Tokeny {
  const zapis = Math.max(0, u.cache_creation_input_tokens ?? 0)
  const zapis1h = Math.min(zapis, Math.max(0, u.cache_creation?.ephemeral_1h_input_tokens ?? 0))
  return {
    vstup: Math.max(0, u.input_tokens ?? 0),
    vystup: Math.max(0, u.output_tokens ?? 0),
    cacheCitanie: Math.max(0, u.cache_read_input_tokens ?? 0),
    cacheZapis: zapis,
    cacheZapis1h: zapis1h,
  }
}

function nakladTokenov(t: Tokeny, model: string): Desatinne {
  const dlzka = t.vstup + t.cacheCitanie + t.cacheZapis
  const c = cennikModelu(model, dlzka)
  const zapis5m = t.cacheZapis - t.cacheZapis1h
  const n = (x: number) => d(String(x))
  return n(t.vstup)
    .times(c.vstup)
    .plus(n(t.vystup).times(c.vystup))
    .plus(n(t.cacheCitanie).times(c.cacheCitanie))
    .plus(n(zapis5m).times(c.cacheZapis5m))
    .plus(n(t.cacheZapis1h).times(c.cacheZapis1h))
    .div(MILION)
}

/**
 * Náklad volania v USD (6 desatinných miest ako stĺpec `naklad_usd`, zaokrúhlené nahor – limit nesmie podceniť).
 * `model` = model požiadavky; iterácie záložného modelu majú vlastný model.
 */
export function nakladVolania(usage: UsageApi, model: string): string {
  const iteracie = usage.iterations ?? []
  let spolu: Desatinne = NULA
  if (iteracie.length > 0) {
    for (const it of iteracie) spolu = spolu.plus(nakladTokenov(tokenyZUsage(it), it.model ?? model))
  } else {
    spolu = nakladTokenov(tokenyZUsage(usage), model)
  }
  return cislo(spolu.toDecimalPlaces(6, D.ROUND_UP))
}

/** Súčet tokenov, ktoré sa rátajú do denného limitu (vstup + výstup + cache; čítanie z cache je lacné, ale je to vstup). */
export function tokenyDoLimitu(t: Tokeny): number {
  return t.vstup + t.vystup + t.cacheCitanie + t.cacheZapis
}

// ---------------------------------------------------------------------------------------------------------------
// Rozpis nákladu podľa účelu (kolo k22, zvyšok k21 C11) – Správa → Agent → AI a kredit
// ---------------------------------------------------------------------------------------------------------------

/** Názov časti rozpisu, kam ide účel, ktorý tabuľka nepozná (aj budúci). */
export const UCEL_INE = 'iné'

/**
 * Ľudské názvy účelov volania (`ai_spotreba.ucel` – všetky hodnoty, ktoré kód zapisuje: `pripravBeh` a generovanie
 * textov podľa typu). Texty ponuky spolu (text, poznámky, e-mail, zhrnutie zmien), voľné príkazy spolu (agent mimo
 * konfigurátora aj v ňom). Ostatné (skúšobné skripty, budúce účely) = `UCEL_INE`.
 */
export const NAZVY_UCELOV: Readonly<Record<string, string>> = {
  sprievodca: 'sprievodca novej zákazky',
  text_ponuky: 'texty ponuky',
  poznamky: 'texty ponuky',
  email: 'texty ponuky',
  zhrnutie_zmien: 'texty ponuky',
  navrh_ceny: 'návrhy cien',
  agent: 'voľné príkazy agenta',
  poradca: 'voľné príkazy agenta',
  suvislosti: 'kontrola súvislostí',
  import_ponuky: 'čítanie ponuky dodávateľa (PDF)',
}

export const nazovUcelu = (ucel: string): string => NAZVY_UCELOV[ucel] ?? UCEL_INE

/** Náklad jedného účelu za obdobie (súčet `naklad_usd`). */
export type NakladUcelu = { ucel: string; nakladUsd: Cislo }

/** Časť rozpisu: ľudský názov a náklad zaokrúhlený tak, aby časti dali presne zaokrúhlený celok. */
export type CastRozpisu = { nazov: string; nakladUsd: Cislo }

/** Rozpis nákladu: celok (súčet všetkých účelov, presne) a časti od najdrahšej, „iné“ na konci. */
export type RozpisNakladu = { spolu: Cislo; casti: CastRozpisu[] }

/** Presnosť, na ktorú sa náklad ukazuje (`usd` – najviac 4 desatinné miesta). */
const MIESTA_ROZPISU = 4
const JEDNOTKA_ROZPISU = d('0.0001')

/**
 * Rozpis nákladu podľa účelu za obdobie: účely s tým istým názvom spolu, neznámy účel = „iné“. Časti sú zaokrúhlené na
 * 4 desatinné miesta (ako ich ukáže `usd`) metódou najväčšieho zvyšku – súčet ukázaných častí sa vždy rovná ukázanému
 * celku (nikdy o jednotku viac ani menej). Časť, ktorá by ukázala nulu, sa vynechá.
 */
export function rozpisNakladu(riadky: readonly NakladUcelu[]): RozpisNakladu {
  const skupiny = new Map<string, Desatinne>()
  for (const r of riadky) {
    const nazov = nazovUcelu(r.ucel)
    skupiny.set(nazov, (skupiny.get(nazov) ?? NULA).plus(d(r.nakladUsd)))
  }
  const spolu = [...skupiny.values()].reduce((s, x) => s.plus(x), NULA)
  const casti = [...skupiny].map(([nazov, x]) => {
    const dole = x.toDecimalPlaces(MIESTA_ROZPISU, D.ROUND_DOWN)
    return { nazov, presne: x, dole, zvysok: x.minus(dole) }
  })
  // chýbajúce jednotky (0,0001 USD) dostanú časti s najväčším zvyškom – pri zhode drahšia, potom podľa názvu
  let chybajuce = spolu.toDecimalPlaces(MIESTA_ROZPISU, D.ROUND_HALF_UP).minus(casti.reduce((s, c) => s.plus(c.dole), NULA)).div(JEDNOTKA_ROZPISU).toNumber()
  for (const c of [...casti].sort((a, b) => b.zvysok.cmp(a.zvysok) || b.presne.cmp(a.presne) || a.nazov.localeCompare(b.nazov, 'sk'))) {
    if (chybajuce <= 0) break
    if (c.zvysok.isZero()) continue
    c.dole = c.dole.plus(JEDNOTKA_ROZPISU)
    chybajuce--
  }
  const vysledok = casti
    .filter((c) => !c.dole.isZero())
    .sort((a, b) => Number(a.nazov === UCEL_INE) - Number(b.nazov === UCEL_INE) || b.dole.cmp(a.dole) || a.nazov.localeCompare(b.nazov, 'sk'))
    .map((c) => ({ nazov: c.nazov, nakladUsd: cislo(c.dole) }))
  return { spolu: cislo(spolu), casti: vysledok }
}
