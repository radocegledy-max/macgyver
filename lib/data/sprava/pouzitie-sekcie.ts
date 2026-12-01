/**
 * Sekcia šablóny a aktívna definícia konfigurátora (kolo k24 b-A3, b-A4, rozhodnutie R7): kto do sekcie posiela riadky
 * a vety o tom – pri zmazaní (nezmaže sa, aj na serveri) a pri deaktivácii (sekcia s ich riadkami bude v nových
 * zákazkách na konci ponuky). Čisté funkcie bez databázy – volá ich dátová vrstva Správy aj obrazovka Sekcie ponuky.
 *
 * Sekcia riadku = sekcia súčasti, inak dlaždice, inak kroku (`sekciaRiadku` v generátore). Posielateľ je preto krok so
 * sekciou (platí pre jeho dlaždice a vlastné položky bez vlastnej sekcie), dlaždica a súčasť s vlastnou sekciou – aj
 * v detailoch kroku a skrytá (po zobrazení by sekciu znova potrebovala). Slová väzby na zákazku
 * (`kZakazke.obsah.sekcia` – začiatky slov sekcií iného konfigurátora) riadky neposielajú.
 */
import { klucSekcie } from '@/lib/cennik/sekcie'
import { plural } from '@/lib/kalkulacia/format'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import type { PouzitieSekcie } from '@/lib/sprava/typy'

/** Kroky, dlaždice a súčasti definície, ktoré posielajú riadky do sekcie `nazov` (veľkosť písmen a okraje sa nerátajú). */
export function pouzitieSekcieVDefinicii(def: DefiniciaKonfiguratora | null | undefined, nazov: string): PouzitieSekcie[] {
  if (!def) return []
  const kluc = klucSekcie(nazov)
  const je = (s: string | null) => s !== null && klucSekcie(s) === kluc
  const out: PouzitieSekcie[] = []
  for (const k of def.kroky) {
    if (je(k.sekcia)) out.push({ druh: 'krok', nazov: k.nazov, krokId: k.id, dlazdica: null })
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      if (je(dl.sekcia)) out.push({ druh: 'dlazdica', nazov: dl.nazov, krokId: k.id, dlazdica: null })
      for (const s of dl.sucasti) if (je(s.sekcia)) out.push({ druh: 'sucast', nazov: s.nazov, krokId: k.id, dlazdica: dl.nazov })
    }
  }
  return out
}

/** Najviac toľko mien jedného druhu, ďalšie počtom. */
const MAX_MIEN = 3

/** „A“, „A a B“, „A, B a C“. */
const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x[x.length - 1]}`)

/** Jeden, viac a „ďalší“ v tvaroch 1 / 2 – 4 / 5+. */
const TVARY: Readonly<Record<PouzitieSekcie['druh'], [string, string, [string, string, string]]>> = {
  krok: ['krok', 'kroky', ['ďalší', 'ďalšie', 'ďalších']],
  dlazdica: ['dlaždica', 'dlaždice', ['ďalšia', 'ďalšie', 'ďalších']],
  sucast: ['súčasť', 'súčasti', ['ďalšia', 'ďalšie', 'ďalších']],
}

/** Meno vo vete: „„Kontajner na odpad““, súčasť s dlaždicou „„Montáž“ (Bidet)“. */
const meno = (p: PouzitieSekcie) => (p.druh === 'sucast' && p.dlazdica ? `„${p.nazov}“ (${p.dlazdica})` : `„${p.nazov}“`)

/**
 * Kto posiela riadky – podmet vety: „dlaždica „Kontajner na odpad““, „krok „Na záver“ a dlaždice „Vešiak“ a „Garniža““,
 * viac ako 3 jedného druhu „dlaždice „A“, „B“, „C“ a 2 ďalšie“. Rovnaké meno toho istého druhu iba raz.
 */
function podmet(p: readonly PouzitieSekcie[]): string {
  const casti = (['krok', 'dlazdica', 'sucast'] as const).flatMap((druh) => {
    const mena = [...new Set(p.filter((x) => x.druh === druh).map(meno))]
    if (mena.length === 0) return []
    const [jeden, viac, dalsi] = TVARY[druh]
    const ukazane = mena.slice(0, MAX_MIEN)
    const dalsie = mena.length - ukazane.length
    return [`${mena.length === 1 ? jeden : viac} ${zoznam(dalsie > 0 ? [...ukazane, plural(dalsie, ...dalsi)] : ukazane)}`]
  })
  return zoznam(casti)
}

const velkym = (t: string) => `${t.charAt(0).toLocaleUpperCase('sk')}${t.slice(1)}`

/** Jeden posielateľ (sloveso a zámená v jednotnom čísle) – rovnaké meno toho istého druhu sa ráta raz. */
const jeden = (p: readonly PouzitieSekcie[]) => new Set(p.map((x) => `${x.druh}\u0000${meno(x)}`)).size === 1

/** Zámeno v datíve („zmeňte jej / mu / im sekciu“) a privlastňovacie („s jej / jeho / ich riadkami“). */
function zamena(p: readonly PouzitieSekcie[]): { komu: string; cie: string } {
  if (!jeden(p)) return { komu: 'im', cie: 'ich' }
  return p[0]?.druh === 'krok' ? { komu: 'mu', cie: 'jeho' } : { komu: 'jej', cie: 'jej' }
}

/**
 * Prečo sa sekcia nedá zmazať (kolo k24 b-A3): „Dlaždica „Kontajner na odpad“ posiela riadky do tejto sekcie – zmeňte
 * jej sekciu v Dlaždiciach a voľbách.“; nič ju nepoužíva = null.
 */
export function vetaPouzitiaSekcie(p: readonly PouzitieSekcie[]): string | null {
  if (p.length === 0) return null
  return `${velkym(podmet(p))} ${jeden(p) ? 'posiela' : 'posielajú'} riadky do tejto sekcie – zmeňte ${zamena(p).komu} sekciu v Dlaždiciach a voľbách.`
}

/** Bez posielateľov – neaktívna sekcia do nových zákaziek naozaj nejde. */
export const VETA_NEAKTIVNEJ_SEKCIE = 'Neaktívna sekcia sa nedáva do nových zákaziek. Položky cenníka v nej ostanú.'

/**
 * Text pri „Deaktivovať“ (kolo k24 b-A4) – pravda o novej zákazke: dynamický konfigurátor chýbajúcu sekciu riadku
 * pridá na koniec. „Dlaždice „Vešiak na uteráky“ a „Garniža“ do nej posielajú riadky – neaktívna bude v nových
 * zákazkách s ich riadkami na konci ponuky, kým im sekciu nezmeníte. Položky cenníka v nej ostanú.“; bez posielateľov
 * `VETA_NEAKTIVNEJ_SEKCIE`.
 */
export function vetaDeaktivacieSekcie(p: readonly PouzitieSekcie[]): string {
  if (p.length === 0) return VETA_NEAKTIVNEJ_SEKCIE
  const z = zamena(p)
  return `${velkym(podmet(p))} do nej ${jeden(p) ? 'posiela' : 'posielajú'} riadky – neaktívna bude v nových zákazkách s ${z.cie} riadkami na konci ponuky, kým ${z.komu} sekciu nezmeníte. Položky cenníka v nej ostanú.`
}

/**
 * Oznam po deaktivácii: „Sekcia „Montáž doplnkov“ je deaktivovaná.“ a pri posielateľoch „… V nových zákazkách bude
 * na konci ponuky s riadkami, ktoré do nej posiela dlaždica „Vešiak“ – kým jej sekciu nezmeníte.“
 */
export function oznamDeaktivacieSekcie(nazov: string, p: readonly PouzitieSekcie[]): string {
  const veta = `Sekcia „${nazov}“ je deaktivovaná.`
  if (p.length === 0) return veta
  return `${veta} V nových zákazkách bude na konci ponuky s riadkami, ktoré do nej ${jeden(p) ? 'posiela' : 'posielajú'} ${podmet(p)} – kým ${zamena(p).komu} sekciu nezmeníte.`
}

/** Adresa Dlaždíc a volieb s otvoreným krokom prvého posielateľa (`?zalozka=dlazdice&krok=<id>`). */
export function adresaPouzitiaSekcie(kod: string, p: readonly PouzitieSekcie[]): string {
  const parametre = new URLSearchParams({ zalozka: 'dlazdice', ...(p[0] ? { krok: p[0].krokId } : {}) })
  return `/sprava/konfiguratory/${encodeURIComponent(kod)}?${parametre.toString()}`
}
