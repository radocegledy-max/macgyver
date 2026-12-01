/**
 * Zvyklosti – agent sa učí z toho, čo firma robí (docs/AGENT.md §5). Rozbor je **deterministický** (bez AI, nulový
 * kredit): čisté funkcie nad poslednou odoslanou verziou každej zákazky okrem vzorovej. Výsledok sú návrhy so
 * stabilným odtlačkom a dôkazom („v 5 zo 6 ponúk“ + zoznam zákaziek); prijíma ich Admin v Správe → Agent → Zvyklosti.
 *
 * Druhy: skript zo zvyklosti (položky, ktoré sa v konfigurátore opakujú spolu) · zvyčajne aj (k A zvyčajne B) ·
 * zvyčajná prirážka · zvyčajné texty (poznámky, termín, splátky) · opakovaný príkaz prijatý s AI.
 */
import type { Cislo, Platba, Termin } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { plural } from '@/lib/kalkulacia/format'
import { pravidlaModulu, zodpoveda } from '@/lib/ai/suvislosti'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import type { KrokSkriptu, PolozkaKroku } from './kroky'
import type { PredvoleneKonfiguratora } from './zo-zakazky'
import { percenta, vKonfiguratore } from './texty'
import { katalogyDlazdic } from './upravy'
import { zZo } from '@/lib/konfigurator/skladanie'

/** Prahy rozboru – jediné miesto (zadanie: aspoň 3 zákazky a 60 %; zvyčajne aj aspoň 3 výskyty a 80 %). */
export const PRAHY = {
  /** najmenej ponúk s konfigurátorom (aj najmenej odoslaných ponúk, od ktorých sa agent učí) */
  ponuk: 3,
  /** podiel ponúk s konfigurátorom, v ktorých je položka (skript), rovnaká prirážka alebo texty */
  podiel: '0.6',
  /** skript zo zvyklosti má aspoň toľko položiek */
  polozkySkriptu: 2,
  /** zvyčajne aj: aspoň toľko spoločných výskytov a podiel z ponúk s A */
  vyskytovZvycajne: 3,
  podielZvycajne: '0.8',
  /** najviac návrhov „zvyčajne aj“ na konfigurátor (najsilnejšie) */
  zvycajneNaKonfigurator: 12,
  /** opakovaný príkaz: prijatý s AI aspoň toľkokrát */
  opakovanyPrikaz: 2,
} as const

// ---------------------------------------------------------------------------------------------------------------
// Vstupy
// ---------------------------------------------------------------------------------------------------------------

export type PolozkaPonuky = {
  katalogPolozkaId: string | null
  predmet: string
  mnozstvo: Cislo | null
  vazba: string | null
  vazbaPrerusena: boolean
  /** generovaný riadok dynamického konfigurátora (nerozoberá sa) */
  generovana: boolean
}

export type ModulPonuky = {
  kod: string
  zapnuty: boolean
  prirazka: Cislo
  poznamky: string[]
  termin: Termin
  platby: Platba[]
  polozky: PolozkaPonuky[]
}

/** Posledná odoslaná verzia zákazky (bez vzorovej). */
export type PonukaNaRozbor = { zakazkaId: string; cislo: string; nazov: string; moduly: ModulPonuky[] }

/** Príkaz prijatý s AI, ktorý sa dal vyjadriť krokmi skriptu (`agent_uloha` druh `ai`, výsledok `prijaty`). */
export type PrijatyPrikaz = { kluc: string; text: string; kroky: KrokSkriptu[]; zakazka: ZakazkaDokazu | null }

export type KontextRozboru = {
  /** predvolené hodnoty konfigurátorov zo Správy */
  predvolene: Readonly<Record<string, PredvoleneKonfiguratora>>
  nazvyKonfiguratorov: Readonly<Record<string, string>>
  /** aktívne položky cenníka: id → názov a konfigurátor (archivované sa nenavrhujú) */
  cennik: ReadonlyMap<string, { nazov: string; modulKod: string }>
  prikazy: readonly PrijatyPrikaz[]
  /**
   * položky cenníka, ktoré dávajú dlaždice aktívnej definície konfigurátora (kód → id; `katalogyDlazdicDefinicie`,
   * kolo k24 b-A5) – skript zo zvyklosti ich v novej zákazke nepridá, návrh skriptu ich preto nezahŕňa; chýba = žiadne
   */
  katalogyDlazdic?: Readonly<Record<string, readonly string[]>>
}

// ---------------------------------------------------------------------------------------------------------------
// Výstup
// ---------------------------------------------------------------------------------------------------------------

export type ZakazkaDokazu = { id: string; cislo: string; nazov: string }
export type Dokaz = { pocet: number; z: number; zakazky: ZakazkaDokazu[] }

export type ObsahNavrhu =
  | { druh: 'skript'; nazov: string; frazy: string[]; kroky: KrokSkriptu[] }
  | { druh: 'zvycajne'; modul: string; ak: { id: string; nazov: string }; pridat: { id: string; nazov: string }; pravidlo: PravidloMnozstva }
  | { druh: 'prirazka'; modul: string; prirazka: Cislo; predvolena: Cislo }
  | { druh: 'texty'; modul: string; pole: 'poznamky'; hodnota: string[]; predvolena: string[] }
  | { druh: 'texty'; modul: string; pole: 'termin'; hodnota: Termin; predvolena: Termin }
  | { druh: 'texty'; modul: string; pole: 'platby'; hodnota: Platba[]; predvolena: Platba[] }
  | { druh: 'prikaz'; text: string; kluc: string; kroky: KrokSkriptu[] }

export type DruhNavrhu = ObsahNavrhu['druh']

export type NavrhZvyklosti = {
  druh: DruhNavrhu
  odtlacok: string
  modul: string | null
  /** jedna veta návrhu („K ‚Obklad stien‘ zvyčajne pridávate ‚Silikónovanie‘.“) */
  veta: string
  obsah: ObsahNavrhu
  dokaz: Dokaz
}

/**
 * „v 5 zo 6 ponúk“; s `ak` (zvyčajne aj – dôkaz sa ráta iba z ponúk s položkou A) „v 3 z 3 ponúk s položkou
 * „Zrkadlo““ – inak by „3 z 3“ pôsobilo ako všetky ponuky firmy (kolo k23 b-C9).
 */
export function textDokazu(x: Pick<Dokaz, 'pocet' | 'z'>, ak?: string): string {
  return `v ${x.pocet} ${zZo(x.z)} ${x.z} ${x.z === 1 ? 'ponuky' : 'ponúk'}${ak ? ` s položkou „${ak}“` : ''}`
}

// ---------------------------------------------------------------------------------------------------------------
// Odtlačok
// ---------------------------------------------------------------------------------------------------------------

/** Krátky stabilný hash textu (cyrb53 → 13 znakov base36) – rovnaký obsah = rovnaký odtlačok. */
export function hashTextu(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0')
}

const odtlacok = (druh: DruhNavrhu, modul: string | null, obsah: unknown) => `${druh}:${modul ?? '-'}:${hashTextu(JSON.stringify(obsah))}`

// ---------------------------------------------------------------------------------------------------------------
// Rozbor
// ---------------------------------------------------------------------------------------------------------------

const zakazkaDokazu = (p: PonukaNaRozbor): ZakazkaDokazu => ({ id: p.zakazkaId, cislo: p.cislo, nazov: p.nazov })

/** Ponuky, v ktorých je konfigurátor zapnutý a má aspoň jednu ručnú položku z cenníka alebo nejakú položku. */
function ponukySKonfiguratorom(ponuky: readonly PonukaNaRozbor[], kod: string): { ponuka: PonukaNaRozbor; modul: ModulPonuky }[] {
  return ponuky.flatMap((p) => {
    const m = p.moduly.find((x) => x.kod === kod && x.zapnuty && x.polozky.length > 0)
    return m ? [{ ponuka: p, modul: m }] : []
  })
}

const dostatok = (pocet: number, z: number, podiel: string) => pocet >= 1 && d(String(pocet)).gte(d(String(z)).times(podiel))

/**
 * Položky cenníka, ktoré v konfigurátore dáva niektorá dlaždica aktívnej definície (kolo k24 b-A5) – tá istá množina,
 * ktorú skript zo zvyklosti v novej zákazke preskočí (`dlazdicePoloziek` v lib/agent/spustenie.ts: `katalogyDlazdic` so
 * všetkými súčasťami; skrytá dlaždica a materiál z prác iného konfigurátora sa nerátajú – nová zákazka ich nemá).
 */
export function katalogyDlazdicDefinicie(def: DefiniciaKonfiguratora): string[] {
  const katalogy = katalogyDlazdic(def, { vsetkySucasti: true })
  const out = new Set<string>()
  for (const krok of def.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      if (dl.skryta || dl.mnozstvo.druh === 'zPrace') continue
      for (const id of katalogy[dl.id] ?? []) out.add(id)
    }
  }
  return [...out]
}

/** Položky cenníka v module (každá raz, iba aktívne položky tohto konfigurátora, bez generovaných riadkov). */
function polozkyCennika(m: ModulPonuky, k: KontextRozboru): Map<string, PolozkaPonuky[]> {
  const out = new Map<string, PolozkaPonuky[]>()
  for (const p of m.polozky) {
    if (p.generovana || p.katalogPolozkaId === null) continue
    const c = k.cennik.get(p.katalogPolozkaId)
    if (!c || c.modulKod !== m.kod) continue
    out.set(p.katalogPolozkaId, [...(out.get(p.katalogPolozkaId) ?? []), p])
  }
  return out
}

/**
 * Pravidlo množstva z výskytov položky: väčšinou (≥ 60 %) naviazaná na tú istú výmeru → výmera × 1; všade rovnaké
 * kladné množstvo → pevné; inak podľa cenníka.
 */
export function odvodenePravidlo(vyskyty: readonly PolozkaPonuky[]): PravidloMnozstva {
  const vazby = new Map<string, number>()
  for (const p of vyskyty) if (p.vazba !== null && !p.vazbaPrerusena) vazby.set(p.vazba, (vazby.get(p.vazba) ?? 0) + 1)
  const [najcastejsia] = [...vazby].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  if (najcastejsia && dostatok(najcastejsia[1], vyskyty.length, PRAHY.podiel)) return { druh: 'vymera', kod: najcastejsia[0], koeficient: '1' }
  const mnozstva = vyskyty.map((p) => (p.vazba !== null && !p.vazbaPrerusena ? null : p.mnozstvo))
  const prve = mnozstva[0]
  if (prve != null && d(prve).gt(0) && mnozstva.every((x) => x !== null && d(x).eq(prve))) return { druh: 'pevne', mnozstvo: d(prve).toString() }
  return { druh: 'cennik' }
}

type Statistika = {
  kod: string
  ponuky: { ponuka: PonukaNaRozbor; modul: ModulPonuky; polozky: Map<string, PolozkaPonuky[]> }[]
}

function statistikaKonfiguratora(ponuky: readonly PonukaNaRozbor[], kod: string, k: KontextRozboru): Statistika {
  return { kod, ponuky: ponukySKonfiguratorom(ponuky, kod).map((x) => ({ ...x, polozky: polozkyCennika(x.modul, k) })) }
}

/**
 * Skript zo zvyklosti: položky, ktoré sú aspoň v 60 % ponúk s konfigurátorom (aspoň 2 položky). Dôkaz („v 4 zo 6
 * ponúk“ aj zoznam pod ním) tvoria ponuky, v ktorých sú **všetky** položky skriptu spolu; keď sú spolu v menej ako
 * 3 ponukách, návrh nevznikne – veta „dávate do ponuky spolu“ by nebola pravda.
 *
 * Kolo k24 b-A5 (R7): položky, ktoré dávajú dlaždice (`KontextRozboru.katalogyDlazdic`), v návrhu nie sú – skript by
 * ich v novej zákazke nepridal. Keď po nich ostane menej ako `PRAHY.polozkySkriptu`, návrh sa neukáže (`navrh` null).
 * `polozky` (časté položky pre „zvyčajne aj“) ostávajú ako pred kolom k24 – iné návrhy sa nemenia.
 */
function navrhSkriptu(s: Statistika, k: KontextRozboru): { navrh: NavrhZvyklosti | null; polozky: Set<string> } | null {
  const z = s.ponuky.length
  if (z < PRAHY.ponuk) return null
  const pocty = new Map<string, number>()
  for (const p of s.ponuky) for (const id of p.polozky.keys()) pocty.set(id, (pocty.get(id) ?? 0) + 1)
  const casté = [...pocty].filter(([, n]) => n >= PRAHY.ponuk && dostatok(n, z, PRAHY.podiel))
  if (casté.length < PRAHY.polozkySkriptu) return null
  // poradie: najčastejšie, pri zhode podľa prvého výskytu v ponukách
  const poradie = new Map<string, number>()
  s.ponuky.forEach((p, i) => [...p.polozky.keys()].forEach((id, j) => !poradie.has(id) && poradie.set(id, i * 10_000 + j)))
  casté.sort((a, b) => b[1] - a[1] || (poradie.get(a[0]) as number) - (poradie.get(b[0]) as number))
  const vsetky = casté.map(([id]) => id)
  if (s.ponuky.filter((p) => vsetky.every((id) => p.polozky.has(id))).length < PRAHY.ponuk) return null
  const zDlazdic = new Set(k.katalogyDlazdic?.[s.kod] ?? [])
  const ids = vsetky.filter((id) => !zDlazdic.has(id))
  if (ids.length < PRAHY.polozkySkriptu) return { navrh: null, polozky: new Set(vsetky) }
  const polozky: PolozkaKroku[] = ids.map((id) => ({
    katalogPolozkaId: id,
    nazov: k.cennik.get(id)?.nazov ?? '',
    pravidlo: odvodenePravidlo(s.ponuky.flatMap((p) => p.polozky.get(id) ?? [])),
  }))
  const nazovKonf = k.nazvyKonfiguratorov[s.kod] ?? s.kod
  const nazov = `Zvyčajné položky – ${nazovKonf}`.slice(0, 120)
  const kroky: KrokSkriptu[] = [
    { druh: 'konfiguratory', kody: [s.kod] },
    { druh: 'polozky', modul: s.kod, polozky },
  ]
  // dôkaz = ponuky so všetkými položkami návrhu spolu (počet aj zoznam sú tie isté ponuky; bez položiek dlaždíc ich je
  // aspoň toľko ako so všetkými častými)
  const spolu = s.ponuky.filter((p) => ids.every((id) => p.polozky.has(id)))
  const pocet = spolu.length
  const zakazky = spolu.map((p) => zakazkaDokazu(p.ponuka))
  return {
    polozky: new Set(vsetky),
    navrh: {
      druh: 'skript',
      odtlacok: odtlacok('skript', s.kod, [...ids].sort()),
      modul: s.kod,
      veta: `${plural(ids.length, 'položka', 'položky', 'položiek')} ${vKonfiguratore(nazovKonf)} dávate do ponuky spolu – skript ich pridá jedným klikom.`,
      obsah: { druh: 'skript', nazov, frazy: [], kroky },
      dokaz: { pocet, z, zakazky },
    },
  }
}

/** Dvojica A → B je už pravidlom v kóde (lib/ai/suvislosti.ts) – nezdvojovať. */
export function pokryteKodom(modul: string, predmetA: string, predmetB: string): boolean {
  return pravidlaModulu(modul).some((p) => zodpoveda(predmetA, p.spustac) && p.poziadavky.some((x) => zodpoveda(predmetB, x)))
}

/**
 * Zvyčajne aj: A∧B aspoň 3× a aspoň 80 % ponúk s A. Vynechá sa B, ktoré je v ponukách tak či tak (v návrhu skriptu
 * alebo v 80 % ponúk s konfigurátorom), a dvojica, ktorú už pokrýva pravidlo v kóde.
 */
function navrhyZvycajne(s: Statistika, vSkripte: ReadonlySet<string>, k: KontextRozboru): NavrhZvyklosti[] {
  const sA = new Map<string, number>()
  const sAB = new Map<string, number>()
  const zakazkyAB = new Map<string, ZakazkaDokazu[]>()
  for (const p of s.ponuky) {
    const ids = [...p.polozky.keys()]
    for (const a of ids) {
      sA.set(a, (sA.get(a) ?? 0) + 1)
      for (const b of ids) {
        if (a === b) continue
        const kluc = `${a}|${b}`
        sAB.set(kluc, (sAB.get(kluc) ?? 0) + 1)
        zakazkyAB.set(kluc, [...(zakazkyAB.get(kluc) ?? []), zakazkaDokazu(p.ponuka)])
      }
    }
  }
  const nazovKonf = k.nazvyKonfiguratorov[s.kod] ?? s.kod
  const out: { n: NavrhZvyklosti; sila: number }[] = []
  for (const [kluc, pocet] of sAB) {
    const [a, b] = kluc.split('|') as [string, string]
    const z = sA.get(a) as number
    if (pocet < PRAHY.vyskytovZvycajne || !dostatok(pocet, z, PRAHY.podielZvycajne)) continue
    // B, ktoré je v ponukách tak či tak (v skripte alebo v 80 % ponúk s konfigurátorom), nie je „zvyčajne aj“
    if (vSkripte.has(b) || dostatok(sA.get(b) ?? 0, s.ponuky.length, PRAHY.podielZvycajne)) continue
    const nazovA = k.cennik.get(a)?.nazov ?? ''
    const nazovB = k.cennik.get(b)?.nazov ?? ''
    if (pokryteKodom(s.kod, nazovA, nazovB)) continue
    const pravidlo = odvodenePravidlo(s.ponuky.flatMap((p) => (p.polozky.has(a) ? (p.polozky.get(b) ?? []) : [])))
    out.push({
      sila: pocet / z,
      n: {
        druh: 'zvycajne',
        odtlacok: odtlacok('zvycajne', s.kod, [a, b]),
        modul: s.kod,
        veta: `K „${nazovA}“ zvyčajne pridávate „${nazovB}“ (${nazovKonf}).`,
        obsah: { druh: 'zvycajne', modul: s.kod, ak: { id: a, nazov: nazovA }, pridat: { id: b, nazov: nazovB }, pravidlo },
        dokaz: { pocet, z, zakazky: zakazkyAB.get(kluc) ?? [] },
      },
    })
  }
  return out
    .sort((x, y) => y.sila - x.sila || y.n.dokaz.pocet - x.n.dokaz.pocet || x.n.odtlacok.localeCompare(y.n.odtlacok))
    .slice(0, PRAHY.zvycajneNaKonfigurator)
    .map((x) => x.n)
}

/** Najčastejšia hodnota (podľa JSON) a v koľkých ponukách je. */
function najcastejsia<T>(hodnoty: readonly { hodnota: T; ponuka: PonukaNaRozbor }[]): { hodnota: T; pocet: number; zakazky: ZakazkaDokazu[] } | null {
  const pocty = new Map<string, { hodnota: T; zakazky: ZakazkaDokazu[] }>()
  for (const h of hodnoty) {
    const kluc = JSON.stringify(h.hodnota)
    const x = pocty.get(kluc) ?? { hodnota: h.hodnota, zakazky: [] }
    x.zakazky.push(zakazkaDokazu(h.ponuka))
    pocty.set(kluc, x)
  }
  const [prva] = [...pocty.entries()].sort((a, b) => b[1].zakazky.length - a[1].zakazky.length || a[0].localeCompare(b[0]))
  return prva ? { hodnota: prva[1].hodnota, pocet: prva[1].zakazky.length, zakazky: prva[1].zakazky } : null
}

function navrhyPredvolenych(s: Statistika, k: KontextRozboru): NavrhZvyklosti[] {
  const z = s.ponuky.length
  const pred = k.predvolene[s.kod]
  if (z < PRAHY.ponuk || !pred) return []
  const nazovKonf = k.nazvyKonfiguratorov[s.kod] ?? s.kod
  const out: NavrhZvyklosti[] = []
  const vyhovuje = (pocet: number) => pocet >= PRAHY.ponuk && dostatok(pocet, z, PRAHY.podiel)

  const pr = najcastejsia(s.ponuky.map((p) => ({ hodnota: d(p.modul.prirazka).toString(), ponuka: p.ponuka })))
  if (pr && vyhovuje(pr.pocet) && !d(pr.hodnota).eq(pred.prirazka)) {
    const obsah: ObsahNavrhu = { druh: 'prirazka', modul: s.kod, prirazka: pr.hodnota, predvolena: pred.prirazka }
    out.push({
      druh: 'prirazka',
      odtlacok: odtlacok('prirazka', s.kod, pr.hodnota),
      modul: s.kod,
      veta: `Prirážka ${nazovKonf} býva ${percenta(pr.hodnota)}, predvolená je ${percenta(pred.prirazka)}.`,
      obsah,
      dokaz: { pocet: pr.pocet, z, zakazky: pr.zakazky },
    })
  }
  const textove = [
    { pole: 'poznamky' as const, nazov: 'poznámky', hodnoty: s.ponuky.map((p) => ({ hodnota: p.modul.poznamky, ponuka: p.ponuka })), predvolena: pred.poznamky, prazdne: (x: string[]) => x.length === 0 },
    { pole: 'termin' as const, nazov: 'termín', hodnoty: s.ponuky.map((p) => ({ hodnota: p.modul.termin, ponuka: p.ponuka })), predvolena: pred.termin, prazdne: (x: Termin) => x.rezim === 'dohoda' && x.text === '' && x.od === null && x.do === null },
    { pole: 'platby' as const, nazov: 'splátky', hodnoty: s.ponuky.map((p) => ({ hodnota: p.modul.platby, ponuka: p.ponuka })), predvolena: pred.platby, prazdne: (x: Platba[]) => x.length === 0 },
  ]
  for (const t of textove) {
    const n = najcastejsia<unknown>(t.hodnoty)
    if (!n || !vyhovuje(n.pocet) || JSON.stringify(n.hodnota) === JSON.stringify(t.predvolena) || (t.prazdne as (x: unknown) => boolean)(n.hodnota)) continue
    out.push({
      druh: 'texty',
      odtlacok: odtlacok('texty', s.kod, [t.pole, n.hodnota]),
      modul: s.kod,
      veta: `${t.nazov.charAt(0).toLocaleUpperCase('sk')}${t.nazov.slice(1)} ${nazovKonf} píšete v ponukách rovnako – môžu byť predvolené.`,
      obsah: { druh: 'texty', modul: s.kod, pole: t.pole, hodnota: n.hodnota, predvolena: t.predvolena } as ObsahNavrhu,
      dokaz: { pocet: n.pocet, z, zakazky: n.zakazky },
    })
  }
  return out
}

function navrhyPrikazov(k: KontextRozboru): NavrhZvyklosti[] {
  const podlaKluca = new Map<string, PrijatyPrikaz[]>()
  for (const p of k.prikazy) if (p.kluc) podlaKluca.set(p.kluc, [...(podlaKluca.get(p.kluc) ?? []), p])
  const out: NavrhZvyklosti[] = []
  for (const [kluc, zoznam] of podlaKluca) {
    if (zoznam.length < PRAHY.opakovanyPrikaz) continue
    const posledny = zoznam.at(-1) as PrijatyPrikaz
    const zakazky = [...new Map(zoznam.flatMap((p) => (p.zakazka ? [[p.zakazka.id, p.zakazka] as const] : []))).values()]
    out.push({
      druh: 'prikaz',
      odtlacok: odtlacok('prikaz', null, kluc),
      modul: null,
      veta: `Príkaz „${posledny.text}“ ste s AI prijali ${zoznam.length}-krát – ako skript pobeží bez AI.`,
      obsah: { druh: 'prikaz', text: posledny.text, kluc, kroky: posledny.kroky },
      dokaz: { pocet: zoznam.length, z: zoznam.length, zakazky },
    })
  }
  return out
}

/**
 * Rozbor zvyklostí nad odoslanými ponukami. Poradie návrhov: skripty, zvyčajne aj, prirážky, texty (podľa poradia
 * konfigurátorov v `nazvyKonfiguratorov`), opakované príkazy. Málo ponúk (pod `PRAHY.ponuk`) → iba opakované príkazy.
 */
export function rozborZvyklosti(ponuky: readonly PonukaNaRozbor[], k: KontextRozboru): NavrhZvyklosti[] {
  const kody = Object.keys(k.nazvyKonfiguratorov)
  const skripty: NavrhZvyklosti[] = []
  const zvycajne: NavrhZvyklosti[] = []
  const predvolene: NavrhZvyklosti[] = []
  if (ponuky.length >= PRAHY.ponuk) {
    for (const kod of kody) {
      const s = statistikaKonfiguratora(ponuky, kod, k)
      const skript = navrhSkriptu(s, k)
      if (skript?.navrh) skripty.push(skript.navrh)
      zvycajne.push(...navrhyZvycajne(s, skript?.polozky ?? new Set(), k))
      predvolene.push(...navrhyPredvolenych(s, k))
    }
  }
  return [...skripty, ...zvycajne, ...predvolene, ...navrhyPrikazov(k)]
}

/**
 * Z čoho sa skripty a „zvyčajne aj“ učia (kolo k22 A5, R5): iba z položiek cenníka pridaných mimo dlaždíc
 * (`polozkyCennika` – riadky dlaždíc `generovana` sa nerátajú). Obrazovka Zvyklostí to povie pri prázdnom stave aj nad
 * návrhmi; čo sa majú učiť z dlaždíc, je otázka pre zadávateľa (rozbor sa nemení).
 */
export const VETA_ZDROJA_ZVYKLOSTI = 'Skripty a „zvyčajne aj“ sa učia iba z položiek pridaných mimo dlaždíc – zo starších zákaziek a zákaziek zo vzoru. Práca zložená dlaždicami sa nepočíta.'

/** Veta pri malom počte ponúk („Agent sa učí z odoslaných ponúk. Zatiaľ sú 2 – návrhy pribudnú od 3.“); dosť → null. */
export function vetaMalaPonuk(pocet: number): string | null {
  if (pocet >= PRAHY.ponuk) return null
  const su = pocet === 0 ? 'Zatiaľ nie je žiadna' : pocet === 1 ? 'Zatiaľ je 1' : `Zatiaľ sú ${pocet}`
  return `Agent sa učí z odoslaných ponúk. ${su} – návrhy pribudnú od ${PRAHY.ponuk}.`
}
