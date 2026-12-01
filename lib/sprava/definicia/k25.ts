/**
 * Editor Správy pre polia kola k25 (docs/KOLO-K25.md R3 – R8): číselný parameter s rozsahom a návrhmi pri poli,
 * pásma pri veci podľa plochy, objemu alebo potrebného výkonu miestnosti, potrebný výkon na m³ konfigurátora a cena
 * z cenníka dodávateľa ako nákup. Čisté úpravy definície a ľudské vety – nič tu nepočíta peniaze ani množstvá
 * (čísla náhľadov dáva jadro); platnosť celku overuje `overDefiniciu`.
 *
 * Definícia bez nových polí ostáva po otvorení a uložení bajtovo rovnaká: nezvolené pole sa nezapíše (`bezPoli`),
 * predvolené hodnoty dostane iba pole, ktoré správca zapne.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import type { DefiniciaKonfiguratora, Dlazdica, NavrhCisla, ParameterCeny, ParameterCislo, ParameterInfo, VolbaPodlaPlochy, VykonNaM3 } from '@/lib/kalkulacia/konfigurator/typy'
import { textRozsahu } from './texty'
import { bezPoli, vsetkyDlazdice } from './upravy'

// ---------------------------------------------------------------------------------------------------------------
// Číselný parameter – rozsah a návrhy pri poli (R5)
// ---------------------------------------------------------------------------------------------------------------

/** Najmenej / najviac pri čísle; null = pole preč (bez rozsahu ako doteraz). */
export function nastavRozsahCisla(p: ParameterCislo, x: { min?: Cislo | null; max?: Cislo | null }): ParameterCislo {
  let out: ParameterCislo = { ...p }
  if (x.min !== undefined) out = x.min === null ? bezPoli(out, 'min') : { ...out, min: x.min }
  if (x.max !== undefined) out = x.max === null ? bezPoli(out, 'max') : { ...out, max: x.max }
  return out
}

/** Návrhy pri poli bez prázdneho zoznamu (prázdny = pole preč). */
function sNavrhmi<T extends { navrhy?: NavrhCisla[] }>(o: T, navrhy: readonly NavrhCisla[]): T {
  return navrhy.length > 0 ? { ...o, navrhy: [...navrhy] } : (bezPoli(o, 'navrhy') as T)
}

/** Pridá čip návrhu („novostavba 25“) na koniec; nič z neho nie je v zákazke predoznačené. */
export function pridajNavrh<T extends { navrhy?: NavrhCisla[] }>(o: T, n: NavrhCisla): T {
  return sNavrhmi(o, [...(o.navrhy ?? []), { hodnota: n.hodnota, popis: n.popis.trim().slice(0, 40) }])
}

/** Odoberie čip návrhu; posledný odobratý = pole preč. */
export function odoberNavrh<T extends { navrhy?: NavrhCisla[] }>(o: T, i: number): T {
  return sNavrhmi(o, (o.navrhy ?? []).filter((_, j) => j !== i))
}

/** Najviac návrhov pri poli (zod). */
export const MAX_NAVRHOV = 10

/** „5 cm“ – číslo s jednotkou do vety. */
const sJednotkou = (x: Cislo, jednotka: string) => `${fcislo(x, 0, 3)}${jednotka ? ` ${jednotka}` : ''}`

/** Chyby rozsahu čísla ľudsky pri poli (prázdne = v poriadku); nulu povie samo pole („musí byť viac ako 0“). */
export type ChybyRozsahu = { max?: string; predvolene?: string; navrhy: Record<number, string> }

/**
 * Overenie rozsahu pri poli ľudskou rečou (R5): najmenej nie je viac ako najviac, predvolená a návrhy sú v rozsahu,
 * návrh nie je dvakrát – „Predvolená 10 cm je mimo 3 – 8 cm.“ Tie isté pravidlá ako `overDefiniciu` (pätka panela).
 */
export function chybyRozsahu(p: Pick<ParameterCislo, 'min' | 'max' | 'predvolene' | 'jednotka' | 'navrhy'>): ChybyRozsahu {
  const j = p.jednotka
  const out: ChybyRozsahu = { navrhy: {} }
  const kladne = (x: Cislo | undefined) => x !== undefined && d(x).gt(0)
  const min = kladne(p.min) ? p.min : undefined
  const max = kladne(p.max) ? p.max : undefined
  if (min !== undefined && max !== undefined && d(min).gt(d(max))) {
    out.max = `Najmenej ${sJednotkou(min, j)} je viac ako najviac ${sJednotkou(max, j)}.`
    return out
  }
  const rozsah = textRozsahu(min, max, j)
  const mimo = (x: Cislo): string | null => {
    if (min !== undefined && max !== undefined) return d(x).lt(d(min)) || d(x).gt(d(max)) ? `je mimo ${rozsah}` : null
    if (min !== undefined) return d(x).lt(d(min)) ? `je menej ako najmenej ${sJednotkou(min, j)}` : null
    if (max !== undefined) return d(x).gt(d(max)) ? `je viac ako najviac ${sJednotkou(max, j)}` : null
    return null
  }
  const pred = mimo(p.predvolene)
  if (pred) out.predvolene = `Predvolená ${sJednotkou(p.predvolene, j)} ${pred}.`
  const videne = new Set<string>()
  ;(p.navrhy ?? []).forEach((n, i) => {
    const kluc = d(n.hodnota).toString()
    const m = mimo(n.hodnota)
    if (videne.has(kluc)) out.navrhy[i] = `Návrh ${sJednotkou(n.hodnota, j)} je pri poli dvakrát.`
    else if (m) out.navrhy[i] = `Návrh ${sJednotkou(n.hodnota, j)} ${m}.`
    videne.add(kluc)
  })
  return out
}

/** Veta pod rozsahom: čo rozpočtár uvidí pri poli („Rozpočtár uvidí pri poli „3 – 8 cm“ …“). */
export function vetaRozsahu(p: Pick<ParameterCislo, 'min' | 'max' | 'jednotka'>): string {
  const rozsah = textRozsahu(p.min, p.max, p.jednotka)
  if (!rozsah) return 'Bez rozsahu rozpočtár napíše akékoľvek číslo. S rozsahom ho pri poli uvidí a mimo neho dostane iba upozornenie – nič sa nezablokuje.'
  return `Rozpočtár uvidí pri poli „${rozsah}“. Mimo rozsahu dostane iba upozornenie a bod v Kontrole pred odoslaním – nič sa nezablokuje.`
}

// ---------------------------------------------------------------------------------------------------------------
// Pásma pri veci – podľa plochy, objemu alebo potrebného výkonu miestnosti (R7, R8)
// ---------------------------------------------------------------------------------------------------------------

export type VelicinaPasiem = VolbaPodlaPlochy['velicina']

/** Veličiny pásiem na výber („Navrhnúť typ podľa …“) s jednotkou hranice. */
export const VELICINY_PASIEM: readonly { velicina: VelicinaPasiem; nazov: string; jednotka: string; miest: number }[] = [
  { velicina: 'podlaha', nazov: 'plochy miestnosti (m²)', jednotka: 'm²', miest: 2 },
  { velicina: 'objem', nazov: 'objemu miestnosti (m³)', jednotka: 'm³', miest: 2 },
  { velicina: 'vykon', nazov: 'potrebného výkonu miestnosti (W)', jednotka: 'W', miest: 0 },
]

/** Jednotka hranice pásma („m²“, „m³“, „W“). */
export function jednotkaPasiem(velicina: VelicinaPasiem): string {
  return VELICINY_PASIEM.find((v) => v.velicina === velicina)?.jednotka ?? 'm²'
}

/** Začiatok a krok predvolených hraníc: plocha 25 m² po 10, objem 30 m³ po 15, výkon 1 000 W po 500. */
const HRANICE: Record<VelicinaPasiem, { od: number; krok: number }> = { podlaha: { od: 25, krok: 10 }, objem: { od: 30, krok: 15 }, vykon: { od: 1000, krok: 500 } }

/** Predvolená hranica i-teho pásma pre veličinu. */
export function hranicaPasma(velicina: VelicinaPasiem, i: number): Cislo {
  const h = HRANICE[velicina]
  return String(h.od + h.krok * i)
}

/** Krok hranice novo pridaného pásma nad predošlým. */
export function krokPasma(velicina: VelicinaPasiem): number {
  return HRANICE[velicina].krok
}

type ParameterPlochy = ParameterCeny | ParameterInfo

/**
 * Iná veličina pásiem: voľby pásiem ostávajú, hranice sa nastavia na predvolené pre novú jednotku (m² → W by nedávalo
 * zmysel). Rovnaká veličina alebo parameter bez pásiem = bez zmeny.
 */
export function nastavVelicinuPasiem<P extends ParameterPlochy>(p: P, velicina: VelicinaPasiem): P {
  if (!p.podlaPlochy || p.podlaPlochy.velicina === velicina) return p
  const pasma = p.podlaPlochy.pasma.map((x, i) => ({ do: x.do === null ? null : hranicaPasma(velicina, i), volba: x.volba }))
  return { ...p, podlaPlochy: { velicina, pasma } }
}

/** Dlaždica má pásma potrebného výkonu (potrebuje „Potrebný výkon na m³“ konfigurátora). */
export function maPasmaVykonu(dl: Pick<Dlazdica, 'parametre'>): boolean {
  return dl.parametre.some((p) => (p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy?.velicina === 'vykon')
}

/** Veci definície s pásmami výkonu (mená do vety „Používajú ho pásma výkonu pri: Radiátor“). */
export function veciSPasmamiVykonu(def: DefiniciaKonfiguratora): string[] {
  return vsetkyDlazdice(def)
    .filter((m) => maPasmaVykonu(m.dlazdica))
    .map((m) => m.dlazdica.nazov)
}

// ---------------------------------------------------------------------------------------------------------------
// Potrebný výkon na m³ konfigurátora (R7)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Predvolený výkon podľa zadávateľa (D5): 40 W na m³ (rekonštrukcie starších bytov) a návrhy pri poli v zákazke
 * „novostavba 25 · zateplený 35 · nezateplený 45“. Hodnota je v poli predvolená, žiadny čip nie je zvolený.
 */
export const VYKON_NA_M3_PREDVOLENY: VykonNaM3 = {
  predvolene: '40',
  navrhy: [
    { hodnota: '25', popis: 'novostavba' },
    { hodnota: '35', popis: 'zateplený' },
    { hodnota: '45', popis: 'nezateplený' },
  ],
}

/** Zapne potrebný výkon na m³ s predvolenými hodnotami (už zapnutý ostáva); vypnutie = pole preč. */
export function nastavVykonNaM3(def: DefiniciaKonfiguratora, zapnuty: boolean): DefiniciaKonfiguratora {
  if (!zapnuty) return bezPoli(def, 'vykonNaM3')
  if (def.vykonNaM3) return def
  return { ...def, vykonNaM3: { predvolene: VYKON_NA_M3_PREDVOLENY.predvolene, navrhy: [...(VYKON_NA_M3_PREDVOLENY.navrhy ?? [])] } }
}

/** Zmena predvolenej hodnoty alebo návrhov potrebného výkonu (konfigurátor bez neho sa nemení). */
export function zmenVykonNaM3(def: DefiniciaKonfiguratora, v: VykonNaM3): DefiniciaKonfiguratora {
  if (!def.vykonNaM3) return def
  return { ...def, vykonNaM3: sNavrhmi<VykonNaM3>({ predvolene: v.predvolene }, v.navrhy ?? []) }
}

/**
 * Definícia, ktorej niektorá vec dostala pásma výkonu, dostane aj potrebný výkon na m³ s predvolenými hodnotami (inak
 * by ju overenie neuložilo); ostatné definície ostávajú bez zmeny.
 */
export function sVykonomNaM3(def: DefiniciaKonfiguratora): DefiniciaKonfiguratora {
  if (def.vykonNaM3 || !vsetkyDlazdice(def).some((m) => maPasmaVykonu(m.dlazdica))) return def
  return nastavVykonNaM3(def, true)
}

/** „40 W na m³ · novostavba 25 · zateplený 35 · nezateplený 45“ – súhrn potrebného výkonu. */
export function textVykonuNaM3(v: VykonNaM3): string {
  const navrhy = (v.navrhy ?? []).map((n) => `${n.popis} ${fcislo(n.hodnota, 0, 3)}`)
  return [`${fcislo(v.predvolene, 0, 3)} W na m³`, ...navrhy].join(' · ')
}

// ---------------------------------------------------------------------------------------------------------------
// Cena z cenníka dodávateľa ako nákup (R3)
// ---------------------------------------------------------------------------------------------------------------

/** Voľba ceny z cenníka dodávateľa: `predaj` = predávam za cenníkovú (dnes), `nakup` = cenník − rabat je nákup. */
export type CenaZCennika = 'predaj' | 'nakup'

/** `nakup` = `cennikAkoNakup: true`; `predaj` = pole preč (dnešné správanie, dokument bez zmeny). */
export function nastavCenuZCennika(def: DefiniciaKonfiguratora, v: CenaZCennika): DefiniciaKonfiguratora {
  return v === 'nakup' ? { ...def, cennikAkoNakup: true } : bezPoli(def, 'cennikAkoNakup')
}

/** Voľby s vetou a príkladom na číslach zadávateľa (cenník 4,10 € · rabat 10 % · prirážka 10 %). */
export const VOLBY_CENY_Z_CENNIKA: readonly { kod: CenaZCennika; nazov: string; priklad: string }[] = [
  {
    kod: 'predaj',
    nazov: 'Predávam za cenníkovú cenu (zarábam rabat)',
    priklad: 'Napríklad cenník 4,10 € · rabat 10 % → predaj 4,10 €, zarobíte rabat 0,41 €. Prirážka konfigurátora sa pri takej položke neuplatní.',
  },
  {
    kod: 'nakup',
    nazov: 'Cenník − rabat je nákup a pridám prirážku',
    priklad: 'Napríklad cenník 4,10 € · rabat 10 % → naša 3,69 € → predaj 4,06 € pri prirážke 10 % (marža z predaja 9,09 %). Cenníková cena ostane v zákazke na porovnanie.',
  },
]

/** Veta, keď správca ešte nevybral: platí dnešné správanie. */
export const VETA_BEZ_VOLBY_CENY = 'Kým nevyberiete, platí prvé – predávam za cenníkovú cenu a zarábam rabat (tak to bolo doteraz).'
