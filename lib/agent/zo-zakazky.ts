/**
 * Vznik skriptu (docs/AGENT.md §3): „Uložiť zákazku ako skript“ (`skriptZoZakazky`) a „Uložiť ako skript – nabudúce
 * bez AI“ z prijatého návrhu AI (`krokyZOperacii`). Čisté funkcie – prehľad krokov pred uložením kreslí rozhranie,
 * uloží server action `ulozSkript`.
 */
import type { Cislo, Miestnost, Platba, Polozka, Rozpocet, Termin } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, HodnotaParametra, Uuid, VyberMiestnosti, VyskytStartu } from '@/lib/kalkulacia/konfigurator/typy'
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

/** Voľby dynamického konfigurátora → vložené výskyty (bez vlastných volieb a prác). */
function vyskytyZoZakazky(r: Rozpocet, kod: string, k: KontextZoZakazky): { vyskyty: VyskytStartu[]; vlastne: number } {
  const m = r.moduly.find((x) => x.kod === kod)
  const konfig = m?.konfig
  const definicia = konfig ? k.definicie[konfig.definiciaId] : undefined
  if (!konfig || !definicia) return { vyskyty: [], vlastne: 0 }
  const vlastne = konfig.vlastneDlazdice.length + Object.values(konfig.vlastneVolby).reduce((n, v) => n + v.length, 0)
  const vyskyty: VyskytStartu[] = []
  for (const [id, stav] of Object.entries(konfig.dlazdice)) {
    if (!stav.zapnuta || !najdiDlazdicu(definicia, id)) continue
    for (const v of stav.vyskyty) {
      const parametre: Record<string, HodnotaParametra> = {}
      for (const [p, h] of Object.entries(v.parametre)) {
        // vlastná voľba zákazky (x-…) sa do skriptu nedá preniesť – parameter ostane predvolený
        if (typeof h === 'string' && h.startsWith('x-')) continue
        parametre[p] = h
      }
      vyskyty.push({
        dlazdica: id,
        miestnosti: vyberZMiestnosti(v.miestnosti, r.miestnosti),
        parametre,
        mnozstvo: v.kusy !== null ? { druh: 'pevne', hodnota: v.kusy } : null,
      })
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

/**
 * Prijatý návrh AI → kroky skriptu, ak sa dá celý vyjadriť krokmi: zapnutie konfigurátorov, položky z cenníka
 * (`katalogPolozkaId`), prirážka a texty konfigurátora; nové sekcie sa vynechajú (vzniknú s položkami). Inak null –
 * napr. zmena ceny, výmery, miestnosti alebo položka mimo cenníka.
 */
export function krokyZOperacii(operacie: readonly Operacia[]): KrokSkriptu[] | null {
  const zapnut: string[] = []
  const polozky = new Map<string, PolozkaKroku[]>()
  const ostatne: KrokSkriptu[] = []
  for (const op of operacie) {
    if (op.typ === 'sekcia.pridaj') continue
    if (op.typ === 'polozka.pridaj') {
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
  for (const [modul, p] of polozky) kroky.push({ druh: 'polozky', modul, polozky: p.slice(0, NAJVIAC_POLOZIEK_KROKU) })
  kroky.push(...ostatne)
  return kroky.length > 0 ? kroky : null
}
