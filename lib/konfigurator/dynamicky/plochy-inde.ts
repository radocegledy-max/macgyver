/**
 * Plochy práce v inom konfigurátore (kolo k23 a-B10): karta, ktorá ráta z plôch prác iného konfigurátora (zdroj
 * `plochyPrace` – dlažba a obklad 09 nad pokládkou 01), drží **id výskytov** zdroja (`Vyskyt.plochy`). Keď výskyt zdroja
 * zanikne („Začať odznova“, odobratý výskyt), karta ostane „bez plôch“ a jej suma zmizne z ponuky – potichu.
 *
 * - `previazaniePloch` – závislá karta, ktorá stratila výskyt, sa naviaže na nový výskyt **tej istej dlaždice v tých
 *   istých miestnostiach** (jediný taký; rozhoduje tvar väzby, nie kód modulu). Starý výskyt musí volajúci poznať
 *   (voľby zdroja pred zmenou, po „Začať odznova“ voľby spred neho) – inak sa nič nepreviaže;
 * - `bezPlochInde` / `dovetokPlochInde` – čo v inom konfigurátore ostalo bez plôch (oznam po zmene a pás s odkazom).
 *
 * Výstup existujúcich zákaziek sa nemení: väzba sa mení iba v dávke, ktorú spustí rozpočtár (jedno Vrátiť), nikdy pri
 * načítaní.
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import { dlazdiceModulu } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { modulPodlaKodu } from '@/lib/moduly'
import { aplikujDavku, rovnake, type Operacia } from '@/lib/operacie'
import { vKonfiguratore } from './poznamky'
import { zosuladModul, type Definicie } from './zosuladenie'

type Modul = Rozpocet['moduly'][number]

/** Dlaždice definície, ktoré rátajú z plôch práce konfigurátora `zdroj`. */
function dlazdiceZPloch(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, zdroj: string): Dlazdica[] {
  return dlazdiceModulu(definicia, konfig)
    .map((x) => x.dlazdica)
    .filter((dl) => dl.mnozstvo.druh === 'plochyPrace' && dl.mnozstvo.modul === zdroj)
}

/** Id výskytov dlaždice `dlazdica` vo voľbách zdroja (aj vypnutej – výskyty si pamätá). */
const idZdroja = (konfig: KonfigModulu | null | undefined, dlazdica: string) => new Set((konfig?.dlazdice[dlazdica]?.vyskyty ?? []).map((v) => v.id))

/** Iné konfigurátory s voľbami a dlaždicami z plôch práce zdroja (v poradí zákazky). */
function zavisle(r: Pick<Rozpocet, 'moduly'>, definicie: Definicie, zdroj: string): { m: Modul; konfig: KonfigModulu; dlazdice: Dlazdica[] }[] {
  const out: { m: Modul; konfig: KonfigModulu; dlazdice: Dlazdica[] }[] = []
  for (const m of [...r.moduly].sort((a, b) => a.poradie - b.poradie)) {
    const def = m.konfig && m.kod !== zdroj ? definicie[m.konfig.definiciaId] : undefined
    if (!def || !m.konfig) continue
    const dlazdice = dlazdiceZPloch(def, m.konfig, zdroj)
    if (dlazdice.length > 0) out.push({ m, konfig: m.konfig, dlazdice })
  }
  return out
}

/** Niektorý iný konfigurátor s voľbami ráta z plôch práce zdroja (previazanie a dovetok majú zmysel). */
export function maPlochyInde(r: Pick<Rozpocet, 'moduly'>, definicie: Definicie, zdroj: string): boolean {
  return zavisle(r, definicie, zdroj).length > 0
}

/** Výskyt so zapamätanými plochami, z ktorých už žiadna v zdroji nie je (karta „bez plôch“). */
const stratil = (v: Vyskyt, platne: ReadonlySet<string>) => (v.plochy ?? []).length > 0 && !(v.plochy ?? []).some((p) => platne.has(p))

/** Konfigurátor, v ktorom karty z plôch práce zdroja stratili plochy: názov, dlaždice a výskyty. */
/**
 * `krok` = krok prvej karty bez plôch v definícii toho konfigurátora – odkaz „Otvoriť konfigurátor …“ skočí tam ako
 * ostatné odkazy do iného konfigurátora (fáza C k23, `adresaKroku`); null = krok nevedno (začiatok)
 */
export type PlochyInde = { kod: string; nazov: string; dlazdice: string[]; vyskyty: string[]; krok: string | null }

/**
 * Zapnuté konfigurátory, ktorých karty (zapnuté dlaždice z plôch práce zdroja `zdroj`) majú zapamätané plochy, no
 * žiadna z nich už v zdroji nie je. Názvy dlaždíc bez opakovania v poradí definície.
 */
export function bezPlochInde(r: Pick<Rozpocet, 'moduly'>, definicie: Definicie, zdroj: string): PlochyInde[] {
  const konfigZdroja = r.moduly.find((m) => m.kod === zdroj)?.konfig
  const out: PlochyInde[] = []
  for (const { m, konfig, dlazdice } of zavisle(r, definicie, zdroj)) {
    if (!m.zapnuty) continue
    const nazvy: string[] = []
    const vyskyty: string[] = []
    let prva: string | null = null
    for (const dl of dlazdice) {
      const s = konfig.dlazdice[dl.id]
      if (!s?.zapnuta || dl.mnozstvo.druh !== 'plochyPrace') continue
      const platne = idZdroja(konfigZdroja, dl.mnozstvo.dlazdica)
      const tieto = s.vyskyty.filter((v) => stratil(v, platne))
      if (tieto.length === 0) continue
      if (!nazvy.includes(dl.nazov)) nazvy.push(dl.nazov)
      vyskyty.push(...tieto.map((v) => v.id))
      prva ??= dl.id
    }
    const def = definicie[konfig.definiciaId]
    const krok = prva !== null && def ? (dlazdiceModulu(def, konfig).find((x) => x.dlazdica.id === prva)?.krok.id ?? null) : null
    if (vyskyty.length > 0) out.push({ kod: m.kod, nazov: modulPodlaKodu(m.kod)?.nazov ?? m.nazov, dlazdice: nazvy, vyskyty, krok })
  }
  return out
}

/** Rovnaká množina miestností (výskyt z miestností bez vlastného množstva). */
const miestaVyskytu = (v: Vyskyt) => (v.vlastne === null && v.miestnosti.length > 0 ? [...new Set(v.miestnosti)].sort().join(' ') : null)

/**
 * Starý výskyt zdroja → nový výskyt tej istej dlaždice v tých istých miestnostiach: starý vo voľbách `stary` už nie je,
 * nový v `novy` pribudol; párujú sa iba jednoznačné dvojice (jeden starý a jeden nový s tou istou množinou miestností).
 */
export function noveVyskytyZdroja(stary: KonfigModulu, novy: KonfigModulu): Map<string, string> {
  const mapa = new Map<string, string>()
  for (const [id, s] of Object.entries(novy.dlazdice)) {
    const predtym = stary.dlazdice[id]?.vyskyty ?? []
    const teraz = new Set(s.vyskyty.map((v) => v.id))
    const zaniknute = predtym.filter((v) => !teraz.has(v.id))
    const pribudnute = s.vyskyty.filter((v) => !predtym.some((x) => x.id === v.id))
    for (const o of zaniknute) {
      const miesta = miestaVyskytu(o)
      if (miesta === null) continue
      const rovnake = pribudnute.filter((n) => miestaVyskytu(n) === miesta)
      const ineStare = zaniknute.filter((x) => x !== o && miestaVyskytu(x) === miesta)
      if (rovnake.length === 1 && ineStare.length === 0) mapa.set(o.id, (rovnake[0] as Vyskyt).id)
    }
  }
  return mapa
}

/**
 * Previazanie kariet iných konfigurátorov po zmene volieb zdroja `zdroj` v rozpočte `r` (voľby zdroja v `r` sú už
 * nové): plocha karty, ktorá v zdroji nie je a má nový výskyt podľa `noveVyskytyZdroja(stary, nove voľby)`, sa nahradí
 * jeho id. Operácie: `konfig.nastav` každého dotknutého konfigurátora a jeho zosúladenie (jedna dávka s volajúcim).
 * Nič na previazanie = prázdne.
 */
export function operaciePreviazania(r: Rozpocet, definicie: Definicie, zdroj: string, stary: KonfigModulu, noveId: () => string): Operacia[] {
  const novy = r.moduly.find((m) => m.kod === zdroj)?.konfig
  if (!novy) return []
  const mapa = noveVyskytyZdroja(stary, novy)
  if (mapa.size === 0) return []
  const ops: Operacia[] = []
  let po = r
  for (const { m, konfig, dlazdice } of zavisle(r, definicie, zdroj)) {
    let zmeneny = konfig
    for (const dl of dlazdice) {
      if (dl.mnozstvo.druh !== 'plochyPrace') continue
      const platne = idZdroja(novy, dl.mnozstvo.dlazdica)
      const s = zmeneny.dlazdice[dl.id]
      if (!s) continue
      const vyskyty = s.vyskyty.map((v) => {
        if (!v.plochy?.some((p) => !platne.has(p) && mapa.has(p))) return v
        return { ...v, plochy: [...new Set(v.plochy.map((p) => (platne.has(p) ? p : (mapa.get(p) ?? p))))].sort() }
      })
      if (!rovnake(vyskyty, s.vyskyty)) zmeneny = { ...zmeneny, dlazdice: { ...zmeneny.dlazdice, [dl.id]: { ...s, vyskyty } } }
    }
    if (zmeneny === konfig) continue
    const nastav: Operacia = { typ: 'konfig.nastav', modul: m.kod, konfig: zmeneny }
    const v = aplikujDavku(po, [nastav])
    if (!v.ok) continue
    const zosuladenie = zosuladModul(v.rozpocet, definicie, m.kod, noveId)
    const w = aplikujDavku(v.rozpocet, zosuladenie)
    if (!w.ok) continue
    ops.push(nastav, ...zosuladenie)
    po = w.rozpocet
  }
  return ops
}

const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x.at(-1)}`)
const velkym = (x: string) => x.charAt(0).toLocaleUpperCase('sk') + x.slice(1)

/** „V konfigurátore Batérie / … sú bez plôch: Dlažba a Obklad.“ (pás s odkazom aj oznam). */
export function vetaBezPloch(p: Pick<PlochyInde, 'nazov' | 'dlazdice'>): string {
  return `${velkym(vKonfiguratore(p.nazov))} ${p.dlazdice.length === 1 ? 'je' : 'sú'} bez plôch: ${zoznam(p.dlazdice)}.`
}

/**
 * Dovetok oznamu po zmene volieb zdroja (kolo k23 a-B10): čo sa previazalo na nové plochy („V konfigurátore … sa Dlažba
 * a Obklad rátajú z nových plôch.“) a čo ostalo bez plôch – nové straty vždy, staré iba pri čine s oznamom (`vzdy` –
 * štart, „Začať odznova“). Nič = null.
 */
export function dovetokPlochInde(pred: Pick<Rozpocet, 'moduly'>, po: Pick<Rozpocet, 'moduly'>, definicie: Definicie, zdroj: string, vzdy = false): string | null {
  const predtym = bezPlochInde(pred, definicie, zdroj)
  const teraz = bezPlochInde(po, definicie, zdroj)
  const vety: string[] = []
  for (const p of predtym) {
    const t = teraz.find((x) => x.kod === p.kod)
    const nazvy = p.dlazdice.filter((n) => !t?.dlazdice.includes(n))
    if (nazvy.length > 0) vety.push(`${velkym(vKonfiguratore(p.nazov))} sa ${zoznam(nazvy)} ${nazvy.length === 1 ? 'ráta' : 'rátajú'} z nových plôch.`)
  }
  for (const t of teraz) {
    const p = predtym.find((x) => x.kod === t.kod)
    const nove = t.vyskyty.some((v) => !p?.vyskyty.includes(v))
    if (nove || vzdy) vety.push(vetaBezPloch(t))
  }
  return vety.length > 0 ? vety.join(' ') : null
}
