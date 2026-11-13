/**
 * Nastavenia konfigurátora – čisté funkcie formulárov (bez Reactu a servera): polia z nastavenia, vstup pre
 * `upravNastavenieKonfiguratora`, zmenené polia, súčet splátok a hlášky pri poliach z tej istej Zod schémy ako na
 * serveri.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, parseNum, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { NastavenieKonfiguratora } from '@/lib/sprava/typy'
import { podielSplatky, zmenyKonfiguratoraSchema, type VstupZmienKonfiguratora } from '@/lib/sprava/vstupy'

// ---------------------------------------------------------------------------------------------------------------
// Základ a ceny
// ---------------------------------------------------------------------------------------------------------------

export type PoliaZakladu = { popis: string; predvoleneZapnuty: boolean; skryty: boolean }
export type PoliaCien = { predvolenaPrirazka: string; minimalnaPrirazka: string }

export function poliaZakladu(n: NastavenieKonfiguratora): PoliaZakladu {
  return { popis: n.popis, predvoleneZapnuty: n.predvoleneZapnuty, skryty: n.skryty }
}

export function poliaCien(n: NastavenieKonfiguratora): PoliaCien {
  return {
    predvolenaPrirazka: n.predvolenaPrirazka === null ? '' : prirazkaVPoli(n.predvolenaPrirazka),
    minimalnaPrirazka: n.minimalnaPrirazka === null ? '' : prirazkaVPoli(n.minimalnaPrirazka),
  }
}

/** Iba polia, ktoré sa zmenili (text porovnáva bez okrajových medzier; čísla podľa hodnoty, nie zápisu). */
export function zmenenePolia<T extends Record<string, string | boolean>>(povodne: T, nove: T, ciselne: readonly (keyof T)[] = []): Partial<T> {
  const out: Partial<T> = {}
  for (const k of Object.keys(nove) as (keyof T)[]) {
    const a = povodne[k]
    const b = nove[k]
    if (typeof a === 'string' && typeof b === 'string') {
      if (ciselne.includes(k)) {
        const x = parseNum(a)
        const y = parseNum(b)
        if (a.trim() === b.trim() || (x !== null && y !== null && d(x).eq(d(y)))) continue
      } else if (a.trim() === b.trim()) continue
    } else if (a === b) continue
    out[k] = b
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Predvolené texty novej zákazky
// ---------------------------------------------------------------------------------------------------------------

/** Riadok formulára s kľúčom (poradie a mazanie bez straty focusu). */
export type RiadokPoznamky = { kluc: string; text: string }
export type RiadokSplatky = { kluc: string; podiel: string; udalost: string }
export type PoliaTextov = { poznamky: RiadokPoznamky[]; termin: string; platby: RiadokSplatky[] }

let pocitadlo = 0
/** Kľúč riadku pridaného v prehliadači (iba pre React, neukladá sa; uložené riadky majú kľúč podľa poradia). */
export function novyKluc(): string {
  pocitadlo += 1
  return `n${pocitadlo}`
}

/** Podiel splátky v poli: 0.5 → „50“, 0.333333 → „33,3333“. */
export function podielVPoli(x: Cislo): string {
  return fcislo(d(x).times(100), 0, 4)
}

export function poliaTextov(n: NastavenieKonfiguratora): PoliaTextov {
  return {
    // kľúče podľa poradia – rovnaké na serveri aj v prehliadači (hydratácia)
    poznamky: n.predvolenePoznamky.map((text, i) => ({ kluc: `p${i}`, text })),
    termin: n.predvolenyTermin.text,
    platby: n.predvolenePlatby.map((p, i) => ({ kluc: `s${i}`, podiel: podielVPoli(p.podiel), udalost: p.udalost })),
  }
}

/** Vstup pre server (podiely v %, ako ich admin napísal; termín vždy dohodou s textom). */
export function vstupTextov(f: PoliaTextov): Pick<VstupZmienKonfiguratora, 'predvolenePoznamky' | 'predvolenyTermin' | 'predvolenePlatby'> {
  return {
    predvolenePoznamky: f.poznamky.map((p) => p.text),
    predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: f.termin },
    predvolenePlatby: f.platby.map((p) => ({ podiel: p.podiel, udalost: p.udalost })),
  }
}

/** Porovnanie formulára s uloženým nastavením (Neuložené zmeny). */
export function textyZmenene(f: PoliaTextov, n: NastavenieKonfiguratora): boolean {
  const a = vstupTextov(f)
  const poznamky = (a.predvolenePoznamky ?? []).map((x) => x.trim()).filter(Boolean)
  if (JSON.stringify(poznamky) !== JSON.stringify(n.predvolenePoznamky)) return true
  if ((a.predvolenyTermin?.text ?? '').trim() !== n.predvolenyTermin.text) return true
  const platby = a.predvolenePlatby ?? []
  if (platby.length !== n.predvolenePlatby.length) return true
  return platby.some((p, i) => {
    const u = n.predvolenePlatby[i]
    const podiel = podielSplatky(p.podiel)
    return !u || p.udalost.trim() !== u.udalost || podiel === null || !d(podiel).eq(d(u.podiel))
  })
}

/** Súčet podielov splátok v % (neplatné polia sa nerátajú); null = žiadna splátka. */
export function sucetPercent(platby: readonly { podiel: string }[]): Cislo | null {
  if (platby.length === 0) return null
  return platby.reduce((s, p) => {
    const x = parseNum(p.podiel)
    return x === null ? s : s.plus(d(x))
  }, d('0')).toFixed()
}

/** Podiel novej splátky: zvyšok do 100 % (aspoň 0). */
export function zvysokDoSto(platby: readonly { podiel: string }[]): string {
  const sucet = d(sucetPercent(platby) ?? '0')
  return sucet.gte(100) ? '0' : fcislo(d('100').minus(sucet), 0, 4)
}

/**
 * Hlášky pri poliach predvolených textov z tej istej schémy ako na serveri: kľúč `poznamky.<i>`, `termin`,
 * `platby.<i>.podiel`, `platby.<i>.udalost`, súčet splátok `platby`.
 */
export function chybyTextov(f: PoliaTextov): Record<string, string> {
  const v = zmenyKonfiguratoraSchema.safeParse(vstupTextov(f))
  if (v.success) return {}
  const out: Record<string, string> = {}
  for (const i of v.error.issues) {
    const [pole, index, podpole] = i.path
    const kluc =
      pole === 'predvolenePoznamky'
        ? typeof index === 'number'
          ? `poznamky.${index}`
          : 'poznamky'
        : pole === 'predvolenyTermin'
          ? 'termin'
          : typeof index === 'number'
            ? `platby.${index}.${String(podpole ?? 'podiel')}`
            : 'platby'
    out[kluc] ??= i.message
  }
  return out
}
