/**
 * Vznik skriptu (docs/AGENT.md §3): „Uložiť zákazku ako skript“ (`skriptZoZakazky`) a „Uložiť ako skript – nabudúce
 * bez AI“ z prijatého návrhu AI (`krokyZOperacii`; od kola k11 aj s prácami dynamického konfigurátora, ak sa dajú
 * vyjadriť bez straty). Čisté funkcie – prehľad krokov pred uložením kreslí rozhranie, uloží server action `ulozSkript`.
 */
import type { Cislo, Miestnost, Platba, Polozka, Rozpocet, Termin } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { konfigZRychlehoStartu, najdiDlazdicu } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, HodnotaParametra, KonfigModulu, Uuid, VyberMiestnosti, Vyskyt, VyskytStartu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'
import { zostavaZVyberu } from '@/lib/zostavy'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import type { KrokSkriptu, PolozkaKroku } from './kroky'
import { NAJVIAC_POLOZIEK_KROKU } from './kroky'

/** Predvolené hodnoty konfigurátora zo Správy (prirážka, texty) – skript nesie iba to, čo sa od nich líši. */
export type PredvoleneKonfiguratora = { prirazka: Cislo; poznamky: string[]; termin: Termin; platby: Platba[] }

export type KontextZoZakazky = {
  /** aktívne položky cenníka konfigurátora (id → názov) – položka mimo cenníka sa do skriptu nedostane */
  cenniky: Readonly<Record<string, ReadonlyMap<string, { nazov: string }>>>
  predvolene: Readonly<Record<string, PredvoleneKonfiguratora>>
  /** revízie definícií (voľby dynamického konfigurátora) */
  definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>>
}

/** Čo sa do skriptu nedostane (povie to veta pod prehľadom). */
export type Nezahrnute = {
  modul: string
  /** ručné položky mimo cenníka konfigurátora */
  mimoCennika: number
  /** tá istá položka cenníka viackrát (do skriptu raz) */
  opakovane: number
  /** vlastné voľby a vlastné práce dynamického konfigurátora */
  vlastne: number
}

export type NavrhSkriptuZoZakazky = { kroky: KrokSkriptu[]; nezahrnute: Nezahrnute[] }

const rovnakyJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Výber miestností výskytu bez konkrétnych kódov: všetky miestnosti → „všetky“; miestnosti, ktoré presne vymedzujú
 * spoločné značky („mokra“) → „so značkou“; inak null (predvolené miestnosti dlaždice).
 */
export function vyberZMiestnosti(kody: readonly string[], miestnosti: readonly Miestnost[]): VyberMiestnosti | null {
  if (kody.length === 0 || miestnosti.length === 0) return null
  const vybrane = new Set(kody)
  if (miestnosti.every((m) => vybrane.has(m.kod))) return { druh: 'vsetky' }
  const zvolene = miestnosti.filter((m) => vybrane.has(m.kod))
  if (zvolene.length === 0) return null
  const spolocne = (zvolene[0] as Miestnost).znacky.filter((z) => zvolene.every((m) => m.znacky.includes(z)))
  for (const z of spolocne) {
    const soZnackou = miestnosti.filter((m) => m.znacky.includes(z))
    if (soZnackou.length === zvolene.length) return { druh: 'soZnackou', znacky: [z] }
  }
  return null
}

/**
 * Výskyt zákazky → výskyt štartu skriptu (jediný prevod pre „Uložiť zákazku ako skript“ aj návrh AI s prácami):
 * miestnosti ako výber bez kódov (`vyberZMiestnosti`), parametre bez vlastných volieb zákazky (x-… – parameter
 * ostane predvolený), kusy ako pevné množstvo.
 */
export function vyskytStartu(dlazdica: string, v: Vyskyt, miestnosti: readonly Miestnost[]): VyskytStartu {
  const parametre: Record<string, HodnotaParametra> = {}
  for (const [p, h] of Object.entries(v.parametre)) {
    // vlastná voľba zákazky (x-…) sa do skriptu nedá preniesť – parameter ostane predvolený
    if (typeof h === 'string' && h.startsWith('x-')) continue
    parametre[p] = h
  }
  return { dlazdica, miestnosti: vyberZMiestnosti(v.miestnosti, miestnosti), parametre, mnozstvo: v.kusy !== null ? { druh: 'pevne', hodnota: v.kusy } : null }
}

/**
 * Úpravy riadkov skupiny materiálu (02), ktoré štart skriptu nenesie: prepnutý riadok („dodá klient“, „Ešte sa
 * hodí“), ručný počet a „Ako sa to ráta“ – každý riadok raz. Skript skupinu pridá s predvolenými riadkami.
 */
function upravySkupiny(v: Vyskyt): number {
  return Object.values(v.sucasti).filter((s) => s.zapnuta !== undefined || s.mnozstvo !== undefined || Object.keys(s.ako ?? {}).length > 0).length
}

/**
 * Voľby dynamického konfigurátora → vložené výskyty (bez vlastných volieb a prác). Skupina materiálu (02) ide ako
 * výskyt s variantom a rezervou (parametre); jej prepnuté riadky, ručné počty a „Ako sa to ráta“ sa pripočítajú do
 * `vlastne` (veta pod prehľadom ich spomenie).
 */
function vyskytyZoZakazky(r: Rozpocet, kod: string, k: KontextZoZakazky): { vyskyty: VyskytStartu[]; vlastne: number } {
  const m = r.moduly.find((x) => x.kod === kod)
  const konfig = m?.konfig
  const definicia = konfig ? k.definicie[konfig.definiciaId] : undefined
  if (!konfig || !definicia) return { vyskyty: [], vlastne: 0 }
  let vlastne = konfig.vlastneDlazdice.length + Object.values(konfig.vlastneVolby).reduce((n, v) => n + v.length, 0)
  const vyskyty: VyskytStartu[] = []
  for (const [id, stav] of Object.entries(konfig.dlazdice)) {
    const dl = najdiDlazdicu(definicia, id)
    if (!stav.zapnuta || !dl) continue
    for (const v of stav.vyskyty) {
      vyskyty.push(vyskytStartu(id, v, r.miestnosti))
      if (dl.mnozstvo.druh === 'zPrace') vlastne += upravySkupiny(v)
    }
  }
  return { vyskyty, vlastne }
}

/** Ručné položky konfigurátora (bez generovaných riadkov) → položky kroku s pravidlom množstva. */
function polozkyZoZakazky(polozky: readonly Polozka[], cennik: ReadonlyMap<string, { nazov: string }>): { polozky: PolozkaKroku[]; mimoCennika: number; opakovane: number } {
  const rucne = polozky.filter((p) => p.konfigKluc === null)
  const v = zostavaZVyberu(rucne, cennik)
  return {
    polozky: v.polozky.slice(0, NAJVIAC_POLOZIEK_KROKU).map((x) => ({ katalogPolozkaId: x.katalogPolozkaId, nazov: cennik.get(x.katalogPolozkaId)?.nazov ?? '', pravidlo: x.pravidlo })),
    mimoCennika: v.mimoCennika,
    opakovane: v.opakovane + Math.max(0, v.polozky.length - NAJVIAC_POLOZIEK_KROKU),
  }
}

/**
 * Zákazka → kroky skriptu: zapnuté konfigurátory; v každom voľby dynamického konfigurátora ako vložené výskyty,
 * položky z cenníka (naviazané na výmeru → výmera × 1, inak pevné, bez množstva → podľa cenníka), prirážka a texty,
 * ktoré sa líšia od predvolených. Generované riadky, ručné položky mimo cenníka a vlastné voľby sa nedostanú –
 * vráti ich počty (`nezahrnute`).
 */
export function skriptZoZakazky(r: Rozpocet, k: KontextZoZakazky): NavrhSkriptuZoZakazky {
  const zapnute = [...r.moduly].filter((m) => m.zapnuty).sort((a, b) => a.poradie - b.poradie)
  const kroky: KrokSkriptu[] = []
  const nezahrnute: Nezahrnute[] = []
  if (zapnute.length > 0) kroky.push({ druh: 'konfiguratory', kody: zapnute.map((m) => m.kod) })
  for (const m of zapnute) {
    const n: Nezahrnute = { modul: m.kod, mimoCennika: 0, opakovane: 0, vlastne: 0 }
    const { vyskyty, vlastne } = vyskytyZoZakazky(r, m.kod, k)
    n.vlastne = vlastne
    if (vyskyty.length > 0) kroky.push({ druh: 'rychlyStart', modul: m.kod, nazov: m.nazov, start: { druh: 'vyskyty', vyskyty: vyskyty.slice(0, 100) } })
    const p = polozkyZoZakazky(m.polozky, k.cenniky[m.kod] ?? new Map())
    n.mimoCennika = p.mimoCennika
    n.opakovane = p.opakovane
    if (p.polozky.length > 0) kroky.push({ druh: 'polozky', modul: m.kod, polozky: p.polozky })
    const pred = k.predvolene[m.kod]
    if (pred && !d(pred.prirazka).eq(m.prirazka)) kroky.push({ druh: 'prirazka', modul: m.kod, prirazka: m.prirazka })
    const texty: Extract<KrokSkriptu, { druh: 'texty' }> = { druh: 'texty', modul: m.kod }
    if (pred && m.poznamky.length > 0 && !rovnakyJson(m.poznamky, pred.poznamky)) texty.poznamky = [...m.poznamky]
    if (pred && !rovnakyJson(m.termin, pred.termin)) texty.termin = { ...m.termin }
    if (pred && m.platby.length > 0 && !rovnakyJson(m.platby, pred.platby)) texty.platby = m.platby.map((x) => ({ ...x }))
    if (texty.poznamky || texty.termin || texty.platby) kroky.push(texty)
    if (n.mimoCennika > 0 || n.opakovane > 0 || n.vlastne > 0) nezahrnute.push(n)
  }
  return { kroky, nezahrnute }
}

/** Pravidlo množstva novej položky z návrhu (väzba → výmera × 1, množstvo → pevné, inak podľa cenníka). */
function pravidloPolozky(p: { mnozstvo: Cislo | null; vazba: string | null }): PravidloMnozstva {
  if (p.vazba !== null) return { druh: 'vymera', kod: p.vazba, koeficient: '1' }
  if (p.mnozstvo !== null && d(p.mnozstvo).gt(0)) return { druh: 'pevne', mnozstvo: p.mnozstvo }
  return { druh: 'cennik' }
}

/** Stav pred návrhom a definície – na prevod prác dynamického konfigurátora (kolo k11). */
export type KontextKrokov = { rozpocet: Rozpocet; definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>> }

const kanonicky = (x: unknown): string => {
  if (Array.isArray(x)) return `[${x.map(kanonicky).join(',')}]`
  if (x && typeof x === 'object') return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${kanonicky((x as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(x)
}

/** Výskyt bez id (porovnanie: miestnosti ako množina, parametre bez ohľadu na poradie kľúčov). */
const otlacokVyskytu = (v: Vyskyt) => kanonicky({ ...v, id: null, miestnosti: [...v.miestnosti].sort() })

/**
 * Voľby dynamického konfigurátora z návrhu (`konfig.nastav`) → krok `rychlyStart` s vloženými výskytmi – iba keď
 * návrh **pridal celé nové dlaždice** a prevod je bez straty: rovnaký prevod ako „Uložiť zákazku ako skript“
 * (`vyskytStartu`) spustený nad stavom pred návrhom (`konfigZRychlehoStartu`, ako skript) vyrobí presne tie isté
 * výskyty (miestnosti, voľby, kusy, rozmer, súčasti). Inak null: zmena existujúcej dlaždice (aj ďalší výskyt –
 * skript zapnutú dlaždicu preskočí), vlastné voľby a práce, prepis ceny, konkrétne miestnosti, ktoré iná zákazka mať
 * nebude (výber bez kódov by vyšiel inak), vlastné množstvo, rozmer či súčasti, ktoré štart skriptu nenesie.
 */
function krokPrac(op: Extract<Operacia, { typ: 'konfig.nastav' }>, k: KontextKrokov): KrokSkriptu | null {
  const novy = op.konfig
  const m = k.rozpocet.moduly.find((x) => x.kod === op.modul)
  const definicia = novy ? k.definicie[novy.definiciaId] : undefined
  if (!novy || !m || !definicia) return null
  const stary: KonfigModulu = m.konfig ?? { definiciaId: novy.definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  if (stary.definiciaId !== novy.definiciaId) return null
  if (kanonicky([stary.vlastneVolby, stary.vlastneDlazdice, stary.prepisyCien]) !== kanonicky([novy.vlastneVolby, novy.vlastneDlazdice, novy.prepisyCien])) return null
  const nove: string[] = []
  for (const [id, s] of Object.entries(novy.dlazdice)) {
    const predtym = stary.dlazdice[id]
    if (predtym && predtym.vyskyty.length > 0) {
      if (kanonicky(predtym) !== kanonicky(s)) return null
      continue
    }
    if (s.zapnuta && s.vyskyty.length > 0) nove.push(id)
    else if (s.vyskyty.length > 0) return null
  }
  // dlaždica, ktorú návrh odobral (bola, už nie je)
  if (Object.entries(stary.dlazdice).some(([id, s]) => s.vyskyty.length > 0 && !novy.dlazdice[id])) return null
  if (nove.length === 0) return null
  const starty = nove.flatMap((id) => (novy.dlazdice[id]?.vyskyty ?? []).map((v) => vyskytStartu(id, v, k.rozpocet.miestnosti)))
  if (starty.length > 100) return null
  // bez straty: štart skriptu nad stavom pred návrhom vyrobí tie isté výskyty
  let n = 0
  const sim = konfigZRychlehoStartu(definicia, { id: 'skript', nazov: '', ikona: 'skript', vyskyty: starty }, stary, k.rozpocet.miestnosti, k.rozpocet.vypocetMiestnosti, () => `s${++n}`)
  for (const id of nove) {
    const a = (sim.dlazdice[id]?.vyskyty ?? []).map(otlacokVyskytu)
    const b = (novy.dlazdice[id]?.vyskyty ?? []).map(otlacokVyskytu)
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) return null
  }
  return { druh: 'rychlyStart', modul: op.modul, nazov: m.nazov, start: { druh: 'vyskyty', vyskyty: starty } }
}

/**
 * Prijatý návrh AI → kroky skriptu, ak sa dá celý vyjadriť krokmi: zapnutie konfigurátorov, položky z cenníka
 * (`katalogPolozkaId`), prirážka a texty konfigurátora; nové sekcie sa vynechajú (vzniknú s položkami). S `k` (stav
 * pred návrhom) aj práce dynamického konfigurátora ako `rychlyStart` s vloženými výskytmi (`krokPrac` – iba bez
 * straty); generované riadky ich voľieb sa vynechajú (skript ich vyrobí sám). Inak null – napr. zmena ceny, výmery,
 * miestnosti alebo položka mimo cenníka.
 */
export function krokyZOperacii(operacie: readonly Operacia[], k?: KontextKrokov): KrokSkriptu[] | null {
  const zapnut: string[] = []
  const polozky = new Map<string, PolozkaKroku[]>()
  const prace: KrokSkriptu[] = []
  const ostatne: KrokSkriptu[] = []
  // moduly s voľbami (návrh ich mení, alebo ich zákazka má a návrh mení voľby či zapnutie) – ich generované riadky sú
  // dôsledok volieb, nie samostatné kroky; aj riadky závislého modulu (materiál 02), ktoré prepočítala zmena 01 –
  // skript ich vyrobí sám (krok `rychlyStart` 01 aj zapnutie)
  const zmenaVolieb = operacie.some((o) => o.typ === 'konfig.nastav' || (o.typ === 'modul.uprav' && o.zmeny.zapnuty !== undefined))
  const sVolbami = new Set([
    ...operacie.flatMap((o) => (o.typ === 'konfig.nastav' ? [o.modul] : [])),
    ...(zmenaVolieb ? (k?.rozpocet.moduly.filter((m) => m.konfig !== null).map((m) => m.kod) ?? []) : []),
  ])
  const generovany = (modul: string, id: string) => k?.rozpocet.moduly.find((m) => m.kod === modul)?.polozky.some((p) => p.id === id && p.konfigKluc !== null) === true
  for (const op of operacie) {
    if (op.typ === 'sekcia.pridaj') continue
    if (op.typ === 'konfig.nastav') {
      const krok = k ? krokPrac(op, k) : null
      if (!krok) return null
      prace.push(krok)
      continue
    }
    if ((op.typ === 'polozka.uprav' || op.typ === 'polozka.odstran') && sVolbami.has(op.modul) && generovany(op.modul, op.id)) continue
    if (op.typ === 'polozka.pridaj') {
      if (op.polozka.konfigKluc !== null && sVolbami.has(op.modul)) continue
      if (op.polozka.katalogPolozkaId === null || op.polozka.konfigKluc !== null) return null
      const zoznam = polozky.get(op.modul) ?? []
      if (!zoznam.some((x) => x.katalogPolozkaId === op.polozka.katalogPolozkaId)) {
        zoznam.push({ katalogPolozkaId: op.polozka.katalogPolozkaId as string, nazov: op.polozka.predmet.slice(0, 500), pravidlo: pravidloPolozky(op.polozka) })
      }
      polozky.set(op.modul, zoznam)
      continue
    }
    if (op.typ === 'modul.uprav') {
      const { zapnuty, prirazka, poznamky, termin, platby } = op.zmeny
      if (zapnuty === false) return null
      if (zapnuty === true && !zapnut.includes(op.modul)) zapnut.push(op.modul)
      if (prirazka !== undefined) ostatne.push({ druh: 'prirazka', modul: op.modul, prirazka })
      if (poznamky !== undefined || termin !== undefined || platby !== undefined) {
        ostatne.push({ druh: 'texty', modul: op.modul, ...(poznamky ? { poznamky } : {}), ...(termin ? { termin } : {}), ...(platby ? { platby } : {}) })
      }
      continue
    }
    return null
  }
  const kroky: KrokSkriptu[] = []
  if (zapnut.length > 0) kroky.push({ druh: 'konfiguratory', kody: zapnut })
  kroky.push(...prace)
  for (const [modul, p] of polozky) kroky.push({ druh: 'polozky', modul, polozky: p.slice(0, NAJVIAC_POLOZIEK_KROKU) })
  kroky.push(...ostatne)
  return kroky.length > 0 ? kroky : null
}
