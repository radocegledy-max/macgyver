/**
 * Kontrola súvislostí – pravidlá v kóde ako dáta (fungujú bez AI; PROMPT bod 6, 04_stavba bod 5):
 *   stierkovanie → penetrácia (a sieťka) · obklad → špárovanie (a silikón) · dlažba → nivelizácia ·
 *   sprcha → hydroizolácia.
 *
 * Vyhodnotenie nad položkami modulu, hľadanie bez diakritiky a veľkosti písmen:
 * - spúšťač = započítaná položka, ktorej predmet obsahuje vzor spúšťača a nie je sama požiadavkou pravidla
 *   („Špárovanie obkladu“ nespustí pravidlo obkladu);
 * - požiadavka je splnená započítanou položkou; ak ju spĺňa iba položka „mimo súčtu“, je to chyba (v ponuke nebude),
 *   ak iba položka bez množstva, je to upozornenie;
 * - nesplnené pravidlo dostane návrh „Pridať položku“: položka bez množstva, MJ a ceny na koniec sekcie spúšťača
 *   (ako „Hydroizolácia sprchového kúta“ v dizajne).
 * AI smie pravidlá doplniť a vysvetliť (lib/ai/poradca.ts), nie nahradiť.
 */
import type { Modul, Polozka, Rozpocet, VysledokModulu } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { novaPolozka, pridajPolozku, rozdielDavky } from '@/lib/operacie'

import { normalizuj } from './text'
import type { KontrolaSuvislosti } from './typy'
import type { NovyNavrh } from './prikaz'

export type Poziadavka = {
  kod: string
  /** v akuzatíve do vety „… má penetráciu“ */
  nazov: string
  /** v nominatíve do poznámky „Penetrácia je iba v položke mimo súčtu“ */
  nominativ: string
  /** časti slov bez diakritiky; stačí jedna */
  vzory: string[]
  /** položky s týmito časťami požiadavku nespĺňajú (napr. maliarska penetrácia nie je penetrácia pod stierku) */
  vylucit?: string[]
  /** predmet novej položky v návrhu „Pridať položku“ */
  novaPolozka: string
}

export type Pravidlo = {
  kod: string
  /** moduly, v ktorých pravidlo platí */
  moduly: string[]
  /** podmet vety: „Stierkovanie“, „Sprchový kút“ */
  podmet: string
  spustac: { vzory: string[]; vylucit?: string[] }
  poziadavky: Poziadavka[]
  /** veta pri splnení (presne podľa dizajnu) */
  textSplnene: string
}

export const PRAVIDLA: readonly Pravidlo[] = [
  {
    kod: 'stierkovanie-penetracia',
    moduly: ['stavba-praca'],
    podmet: 'Stierkovanie',
    spustac: { vzory: ['stierk'] },
    poziadavky: [
      { kod: 'penetracia', nazov: 'penetráciu', nominativ: 'Penetrácia', vzory: ['penetr'], vylucit: ['maliar'], novaPolozka: 'Penetrovanie stien pod stierku' },
      { kod: 'sietka', nazov: 'sieťku', nominativ: 'Sieťka', vzory: ['sietk'], novaPolozka: 'Montáž podomietkovej sieťky' },
    ],
    textSplnene: 'Stierkovanie má penetráciu',
  },
  {
    kod: 'obklad-sparovanie',
    moduly: ['stavba-praca'],
    podmet: 'Obklad',
    spustac: { vzory: ['obklad'] },
    poziadavky: [
      { kod: 'sparovanie', nazov: 'špárovanie', nominativ: 'Špárovanie', vzory: ['sparov'], novaPolozka: 'Špárovanie obkladu' },
      { kod: 'silikon', nazov: 'silikón', nominativ: 'Silikón', vzory: ['silikon'], novaPolozka: 'Silikónovanie' },
    ],
    textSplnene: 'Obklad má špárovanie a silikón',
  },
  {
    kod: 'dlazba-nivelizacia',
    moduly: ['stavba-praca'],
    podmet: 'Dlažba',
    spustac: { vzory: ['dlazb'] },
    poziadavky: [{ kod: 'nivelizacia', nazov: 'niveláciu', nominativ: 'Nivelácia', vzory: ['nivel'], novaPolozka: 'Nivelizácia podlahy pod dlažbu' }],
    textSplnene: 'Dlažba má niveláciu',
  },
  {
    kod: 'sprcha-hydroizolacia',
    moduly: ['stavba-praca'],
    podmet: 'Sprchový kút',
    spustac: { vzory: ['sprch'] },
    poziadavky: [{ kod: 'hydroizolacia', nazov: 'hydroizoláciu', nominativ: 'Hydroizolácia', vzory: ['hydroizol'], novaPolozka: 'Hydroizolácia sprchového kúta' }],
    textSplnene: 'Sprchový kút má hydroizoláciu',
  },
]

/** Pravidlá, ktoré platia v module (UI: či zobraziť sekciu „Kontrola súvislostí“). */
export function pravidlaModulu(modulKod: string): Pravidlo[] {
  return PRAVIDLA.filter((p) => p.moduly.includes(modulKod))
}

function zodpoveda(predmet: string, vzory: readonly string[], vylucit: readonly string[] = []): boolean {
  const t = normalizuj(predmet)
  return vzory.some((v) => t.includes(v)) && !vylucit.some((v) => t.includes(v))
}

function zoznamA(slova: string[]): string {
  return slova.length <= 1 ? (slova[0] ?? '') : `${slova.slice(0, -1).join(', ')} a ${slova.at(-1)}`
}

/** Generátor id nových položiek (UUID; testy podajú deterministický). */
export type NoveId = () => string

/**
 * Vyhodnotí pravidlá modulu. Návrhy na doplnenie majú operácie `polozka.pridaj` a rozdiel od enginu;
 * id návrhu pridelí server pri uložení do `ai_navrh`.
 */
export function vyhodnotSuvislosti(
  rozpocet: Rozpocet,
  modulKod: string,
  moznosti: { noveId?: NoveId; vysledok?: VysledokModulu } = {},
): (KontrolaSuvislosti & { novyNavrh: NovyNavrh | null })[] {
  const modul = rozpocet.moduly.find((m) => m.kod === modulKod)
  if (!modul) return []
  const noveId = moznosti.noveId ?? (() => crypto.randomUUID())
  const vysledok = moznosti.vysledok ?? vypocitajZakazku(rozpocet).moduly[modulKod]
  const poradie = vysledok?.poradiePoloziek ?? modul.polozky.map((p) => p.id)
  const polozky = poradie.map((id) => modul.polozky.find((p) => p.id === id)).filter((p): p is Polozka => p !== undefined)
  const bezMnozstva = (p: Polozka) => vysledok?.polozky[p.id]?.bezMnozstva ?? p.mnozstvo === null

  const out: (KontrolaSuvislosti & { novyNavrh: NovyNavrh | null })[] = []
  for (const pravidlo of pravidlaModulu(modulKod)) {
    const jePoziadavkou = (p: Polozka) => pravidlo.poziadavky.some((z) => zodpoveda(p.predmet, z.vzory, z.vylucit))
    const spustace = polozky.filter(
      (p) => p.zapocitana && zodpoveda(p.predmet, pravidlo.spustac.vzory, pravidlo.spustac.vylucit) && !jePoziadavkou(p),
    )
    if (spustace.length === 0) continue

    const chybajuce: Poziadavka[] = []
    const lenMimo: Poziadavka[] = []
    const lenBezMnozstva: Poziadavka[] = []
    const splnajuce: Polozka[] = []
    for (const z of pravidlo.poziadavky) {
      const vsetky = polozky.filter((p) => zodpoveda(p.predmet, z.vzory, z.vylucit))
      const zapocitane = vsetky.filter((p) => p.zapocitana)
      if (zapocitane.length === 0) {
        if (vsetky.length > 0) lenMimo.push(z)
        else chybajuce.push(z)
        continue
      }
      splnajuce.push(...zapocitane)
      if (zapocitane.every(bezMnozstva)) lenBezMnozstva.push(z)
    }

    const nesplnene = [...chybajuce, ...lenMimo]
    const stav = nesplnene.length > 0 ? 'chyba' : lenBezMnozstva.length > 0 ? 'upozornenie' : 'splnene'
    const text = nesplnene.length > 0 ? `${pravidlo.podmet} nemá ${zoznamA(nesplnene.map((z) => z.nazov))}` : pravidlo.textSplnene
    const poznamky: string[] = []
    if (lenMimo.length > 0) {
      poznamky.push(`${zoznamA(lenMimo.map((z) => z.nominativ))} ${lenMimo.length > 1 ? 'sú' : 'je'} iba v položke mimo súčtu – v ponuke nebude.`)
    }
    if (lenBezMnozstva.length > 0) {
      poznamky.push(`${zoznamA(lenBezMnozstva.map((z) => z.nominativ))} ${lenBezMnozstva.length > 1 ? 'nemajú' : 'nemá'} zadané množstvo.`)
    }

    let novyNavrh: NovyNavrh | null = null
    if (chybajuce.length > 0) {
      novyNavrh = navrhDoplnenia(rozpocet, modul, spustace.at(-1) as Polozka, chybajuce, pravidlo, noveId)
    }
    out.push({
      pravidlo: pravidlo.kod,
      stav,
      text,
      poznamka: poznamky.length > 0 ? poznamky.join(' ') : null,
      spustace: spustace.map((p) => ({ id: p.id, predmet: p.predmet })),
      splnajuce: unikatne(splnajuce).map((p) => ({ id: p.id, predmet: p.predmet })),
      navrh: null,
      novyNavrh,
      povod: 'pravidlo',
    })
  }
  return out
}

function unikatne(p: Polozka[]): Polozka[] {
  return [...new Map(p.map((x) => [x.id, x])).values()]
}

/** Návrh „Pridať položku“: nové položky bez množstva, MJ a ceny na koniec sekcie (posledného) spúšťača. */
function navrhDoplnenia(
  rozpocet: Rozpocet,
  modul: Modul,
  spustac: Polozka,
  chybajuce: Poziadavka[],
  pravidlo: Pravidlo,
  noveId: NoveId,
): NovyNavrh | null {
  const operacie: Operacia[] = chybajuce.flatMap((z) => pridajPolozku(modul.kod, spustac.sekciaId, novaPolozka(noveId(), { predmet: z.novaPolozka })))
  const r = rozdielDavky(rozpocet, operacie)
  if (!r.ok) return null
  const nazvy = chybajuce.map((z) => `„${z.novaPolozka}“`)
  const sekcia = modul.sekcie.find((s) => s.id === spustac.sekciaId)?.nazov
  return {
    typ: 'suvislost',
    nazov: `Pridať ${nazvy.join(' a ')}`,
    modul: modul.kod,
    operacie,
    rozdiel: r.rozdiel,
    vysvetlenie:
      `${pravidlo.podmet} vyžaduje aj ${zoznamA(chybajuce.map((z) => z.nazov))}. Položka sa pridá na koniec sekcie` +
      `${sekcia ? ` „${sekcia}“` : ''} bez množstva, MJ a ceny – doplňte ich. Zdroj: pravidlo kontroly súvislostí.`,
    zdroje: [{ typ: 'pravidlo', popis: 'pravidlo kontroly súvislostí', pravidlo: pravidlo.kod }],
    povod: 'engine',
  }
}
