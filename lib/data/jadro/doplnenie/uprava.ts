/**
 * Uplatnenie plánu doplnenia na definíciu konfigurátora (kolo k25, docs/KOLO-K25.md R9) – čisté funkcie bez DB.
 *
 * - **Pridanie** podľa stabilného id: prvok, ktorý v definícii je (kdekoľvek – aj presunutý správcom), sa nepridá ani
 *   neprepíše; prvok, ktorého id je v stope (staršie revízie a História zmien konfigurátora), správca zmazal – nepridá
 *   sa (`zmazane`); prvok s rovnakým názvom pod iným id (správca si ho pridal sám) sa nepridá (`vynechane`). Chýbajúci
 *   rodič (krok, dlaždica, parameter) = nepridá sa (`vynechane`). Miesto: za / pred súrodencom, inak na koniec.
 * - **Zmena hodnoty** z výslovného zoznamu: iba keď sa hodnota ešte rovná pôvodnej zo seedu a konfigurátor doplnenie
 *   ešte nemal (`spracovany`) – inak ostane (`nechane`, pri spracovanom konfigurátore potichu: správca ju mohol vrátiť).
 * - **Overenie**: `upravSOverenim` po uplatnení zavolá overenie (zod, krížové odkazy, zdroje); pridanie alebo zmenu,
 *   na ktorú ukazuje cesta chyby, vynechá a skúsi znova (rodič zmazaný správcom, iná voľba v 01 …). Chyba mimo
 *   doplneného = výnimka (definícia je zlá už pred doplnením).
 */
import type { DefiniciaKonfiguratora, Dlazdica, Krok, Parameter, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miesto, PlanDoplnenia, Pridanie, VolbaDoplnenia, VysledokUpravy, Zmena } from './typy'

export type KontextUpravy = {
  /** text všetkých revízií a záznamov Histórie zmien konfigurátora – id, ktoré tu niekedy boli */
  stopa: string
  /** konfigurátor už doplnenie mal – zmeny hodnôt sa neskúšajú znova (správca ich mohol vrátiť) */
  spracovany: boolean
}

/** Id pridania (prvku) – kľúč stopy. */
export function idPridania(p: Pridanie): string {
  switch (p.druh) {
    case 'krok':
      return p.krok.id
    case 'dlazdica':
      return p.dlazdica.id
    case 'parameter':
      return p.parameter.id
    case 'volba':
      return p.volba.id
    case 'sucast':
      return p.sucast.id
    case 'pole':
      return p.pole
  }
}

/** Názov pridaného prvku do výpisu. */
function nazovPridania(p: Pridanie): string {
  switch (p.druh) {
    case 'krok':
      return p.krok.nazov
    case 'dlazdica':
      return p.dlazdica.nazov
    case 'parameter':
      return p.parameter.nazov
    case 'volba':
      return p.volba.nazov
    case 'sucast':
      return p.sucast.nazov
    case 'pole':
      return p.pole
  }
}

/** Kanonický zápis hodnoty (kľúče zoradené, `undefined` v objekte = kľúč chýba). */
export function kanonicky(x: unknown): string {
  if (x === undefined) return 'undefined'
  if (Array.isArray(x)) return `[${x.map(kanonicky).join(',')}]`
  if (x !== null && typeof x === 'object') {
    const o = x as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${kanonicky(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(x)
}

const rovnake = (a: unknown, b: unknown) => kanonicky(a) === kanonicky(b)

/** Meno na porovnanie (bez okrajových medzier, malými). */
const meno = (x: string) => x.trim().toLowerCase()

/** Všetky dlaždice definície s krokom a zoznamom, v ktorom sú (dlaždice kroku alebo detailov). */
function dlazdiceDefinicie(def: DefiniciaKonfiguratora): { dl: Dlazdica; krok: Krok; zoznam: Dlazdica[] }[] {
  return def.kroky.flatMap((krok) => [
    ...krok.dlazdice.map((dl) => ({ dl, krok, zoznam: krok.dlazdice })),
    ...(krok.detaily ? krok.detaily.dlazdice.map((dl) => ({ dl, krok, zoznam: (krok.detaily as NonNullable<Krok['detaily']>).dlazdice })) : []),
  ])
}

function najdiDlazdicu(def: DefiniciaKonfiguratora, id: string): Dlazdica | undefined {
  return dlazdiceDefinicie(def).find((x) => x.dl.id === id)?.dl
}

/** Vloží prvok do zoznamu podľa miesta (súrodenec nie je = na koniec). */
function vloz<T extends { id: string }>(zoznam: T[], prvok: T, miesto: Miesto): void {
  const i = miesto === null ? -1 : zoznam.findIndex((x) => x.id === ('za' in miesto ? miesto.za : miesto.pred))
  if (i < 0 || miesto === null) zoznam.push(prvok)
  else zoznam.splice('za' in miesto ? i + 1 : i, 0, prvok)
}

function hodnotaNaCeste(x: unknown, cesta: readonly string[]): unknown {
  let out: unknown = x
  for (const k of cesta) {
    if (out === null || typeof out !== 'object') return undefined
    out = (out as Record<string, unknown>)[k]
  }
  return out
}

function nastavNaCeste(x: Record<string, unknown>, cesta: readonly string[], hodnota: unknown): void {
  let o = x
  for (const k of cesta.slice(0, -1)) {
    if (o[k] === null || typeof o[k] !== 'object') o[k] = {}
    o = o[k] as Record<string, unknown>
  }
  const posledny = cesta[cesta.length - 1] as string
  if (hodnota === undefined) delete o[posledny]
  else o[posledny] = structuredClone(hodnota)
}

/**
 * Uplatní plán na kópiu definície (vstup sa nemení). `vynechat` = indexy pridaní a zmien, ktoré sa preskočia (po
 * chybe overenia).
 */
export function upravDefiniciu(
  vstup: DefiniciaKonfiguratora,
  plan: PlanDoplnenia,
  k: KontextUpravy,
  vynechat: { pridania: ReadonlySet<number>; zmeny: ReadonlySet<number> } = { pridania: new Set(), zmeny: new Set() },
): VysledokUpravy & { pouzitePridania: number[]; pouziteZmeny: number[] } {
  const def = structuredClone(vstup) as DefiniciaKonfiguratora
  const out: VysledokUpravy & { pouzitePridania: number[]; pouziteZmeny: number[] } = {
    definicia: def,
    pridane: [],
    zmenene: [],
    nechane: [],
    zmazane: [],
    vynechane: [],
    pouzitePridania: [],
    pouziteZmeny: [],
  }
  const vStope = (id: string) => k.stopa.includes(JSON.stringify(id))

  plan.pridania.forEach((p, i) => {
    if (vynechat.pridania.has(i)) return
    const id = idPridania(p)
    const pridaj = (vykonaj: () => void) => {
      vykonaj()
      out.pridane.push({ id, druh: p.druh })
      out.pouzitePridania.push(i)
    }
    /** prvok s týmto id už je → nič; v stope → zmazal správca; rovnaký názov → pridal si ho sám */
    const skontroluj = (uz: boolean, rovnakyNazov: boolean, kde: string): boolean => {
      if (uz) return false
      if (vStope(id)) {
        out.zmazane.push(`${nazovPridania(p)}${kde}`)
        return false
      }
      if (rovnakyNazov) {
        out.vynechane.push(`„${nazovPridania(p)}“${kde} už je (pridal ho správca) – nepridané`)
        return false
      }
      return true
    }
    switch (p.druh) {
      case 'pole': {
        if (!skontroluj(def[p.pole] !== undefined, false, '')) return
        pridaj(() => {
          ;(def as Record<string, unknown>)[p.pole] = structuredClone(p.hodnota)
        })
        return
      }
      case 'krok': {
        if (!skontroluj(def.kroky.some((x) => x.id === p.krok.id), def.kroky.some((x) => meno(x.nazov) === meno(p.krok.nazov)), ' (krok)')) return
        pridaj(() => vloz(def.kroky, structuredClone(p.krok), p.miesto))
        return
      }
      case 'dlazdica': {
        const krok = def.kroky.find((x) => x.id === p.krok)
        const uz = najdiDlazdicu(def, p.dlazdica.id) !== undefined
        if (!uz && !krok) {
          if (!vStope(id)) out.vynechane.push(`„${p.dlazdica.nazov}“ – krok „${p.krok}“ nie je – nepridané`)
          return
        }
        const vKroku = krok ? [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])] : []
        if (!skontroluj(uz, vKroku.some((x) => meno(x.nazov) === meno(p.dlazdica.nazov)), '')) return
        pridaj(() => vloz((krok as Krok).dlazdice, structuredClone(p.dlazdica), p.miesto))
        return
      }
      case 'parameter':
      case 'sucast': {
        const dl = najdiDlazdicu(def, p.dlazdica)
        if (!dl) {
          if (!vStope(id)) out.vynechane.push(`„${nazovPridania(p)}“ – dlaždica „${p.dlazdica}“ nie je – nepridané`)
          return
        }
        const kde = ` (${dl.nazov})`
        if (p.druh === 'parameter') {
          if (!skontroluj(dl.parametre.some((x) => x.id === p.parameter.id), dl.parametre.some((x) => meno(x.nazov) === meno(p.parameter.nazov)), kde)) return
          pridaj(() => vloz<Parameter>(dl.parametre, structuredClone(p.parameter), p.miesto))
        } else {
          if (!skontroluj(dl.sucasti.some((x) => x.id === p.sucast.id), dl.sucasti.some((x) => meno(x.nazov) === meno(p.sucast.nazov) && rovnake(x.ak, p.sucast.ak) && rovnake(x.podmienka, p.sucast.podmienka)), kde)) return
          pridaj(() => vloz<Sucast>(dl.sucasti, structuredClone(p.sucast), p.miesto))
        }
        return
      }
      case 'volba': {
        const dl = najdiDlazdicu(def, p.dlazdica)
        const par = dl?.parametre.find((x) => x.id === p.parameter)
        if (!dl || !par || !('volby' in par)) {
          if (!vStope(id)) out.vynechane.push(`voľba „${p.volba.nazov}“ – parameter „${p.parameter}“ dlaždice „${p.dlazdica}“ nie je – nepridané`)
          return
        }
        const volby = par.volby as VolbaDoplnenia[]
        if (!skontroluj(volby.some((x) => x.id === p.volba.id), volby.some((x) => meno(x.nazov) === meno(p.volba.nazov)), ` (${dl.nazov} – ${par.nazov})`)) return
        pridaj(() => vloz(volby, structuredClone(p.volba), p.miesto))
        return
      }
    }
  })

  plan.zmeny.forEach((z, i) => {
    if (vynechat.zmeny.has(i)) return
    const dl = najdiDlazdicu(def, z.dlazdica)
    const zoznam: { id: string }[] | undefined = dl ? ('sucast' in z.ciel ? dl.sucasti : dl.parametre) : undefined
    const cielId = 'sucast' in z.ciel ? z.ciel.sucast : z.ciel.parameter
    const index = zoznam ? zoznam.findIndex((x) => x.id === cielId) : -1
    const prvok = index >= 0 ? (zoznam as { id: string }[])[index] : undefined
    if (z.odober) {
      if (!prvok || k.spracovany) return
      if (!rovnake(prvok, z.povodna)) return void out.nechane.push(z.popis)
      ;(zoznam as { id: string }[]).splice(index, 1)
      out.zmenene.push(z.popis)
      out.pouziteZmeny.push(i)
      return
    }
    if (!prvok) {
      if (!k.spracovany) out.nechane.push(z.popis)
      return
    }
    const teraz = z.pole.length === 0 ? prvok : hodnotaNaCeste(prvok, z.pole)
    if (rovnake(teraz, z.nova) || k.spracovany) return
    if (!rovnake(teraz, z.povodna)) return void out.nechane.push(z.popis)
    if (z.pole.length === 0) (zoznam as { id: string }[])[index] = structuredClone(z.nova) as { id: string }
    else nastavNaCeste(prvok as Record<string, unknown>, z.pole, z.nova)
    out.zmenene.push(z.popis)
    out.pouziteZmeny.push(i)
  })

  return out
}

/** Id objektov na ceste chyby overenia („kroky.3.dlazdice.1.sucasti.4.ak“ → id kroku, dlaždice, súčasti). */
function idNaCeste(def: DefiniciaKonfiguratora, cesta: string): string[] {
  const out: string[] = []
  let x: unknown = def
  for (const k of cesta.split('.')) {
    if (x === null || typeof x !== 'object') break
    x = (x as Record<string, unknown>)[k]
    const id = x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as { id?: unknown }).id : undefined
    if (typeof id === 'string') out.push(id)
  }
  return out
}

export class ChybaDoplnenia extends Error {}

/**
 * Uplatní plán a overí výsledok (`over` vráti cesty chýb, prázdne = v poriadku). Pridanie alebo zmenu, na ktorú ukazuje
 * chyba, vynechá a skúsi znova (najviac 10-krát) – vynechané povie `vynechane`. Chyba, ktorá neukazuje na nič doplnené,
 * = výnimka `ChybaDoplnenia` (s textom chýb).
 */
export function upravSOverenim(
  vstup: DefiniciaKonfiguratora,
  plan: PlanDoplnenia,
  k: KontextUpravy,
  over: (d: DefiniciaKonfiguratora) => { cesta: string; sprava: string }[],
): VysledokUpravy {
  const vynechat = { pridania: new Set<number>(), zmeny: new Set<number>() }
  const dovod: string[] = []
  for (let pokus = 0; pokus < 10; pokus++) {
    const v = upravDefiniciu(vstup, plan, k, vynechat)
    const chyby = over(v.definicia)
    if (chyby.length === 0) {
      return { definicia: v.definicia, pridane: v.pridane, zmenene: v.zmenene, nechane: v.nechane, zmazane: v.zmazane, vynechane: [...v.vynechane, ...dovod] }
    }
    let nieco = false
    for (const c of chyby) {
      const ids = idNaCeste(v.definicia, c.cesta)
      const pole = c.cesta.split('.')[0]
      // najhlbšie pridané id na ceste
      const pi = [...v.pouzitePridania].reverse().find((i) => {
        const id = idPridania(plan.pridania[i] as Pridanie)
        return ids.includes(id) || id === pole
      })
      if (pi !== undefined && !vynechat.pridania.has(pi)) {
        vynechat.pridania.add(pi)
        dovod.push(`„${nazovPridania(plan.pridania[pi] as Pridanie)}“ – nepridané: ${c.sprava}`)
        nieco = true
        continue
      }
      const zi = v.pouziteZmeny.find((i) => {
        const z = plan.zmeny[i] as Zmena
        return ids.includes(z.dlazdica) && ids.includes('sucast' in z.ciel ? z.ciel.sucast : z.ciel.parameter)
      })
      if (zi !== undefined && !vynechat.zmeny.has(zi)) {
        vynechat.zmeny.add(zi)
        dovod.push(`${(plan.zmeny[zi] as Zmena).popis} – nezmenené: ${c.sprava}`)
        nieco = true
      }
    }
    if (!nieco) throw new ChybaDoplnenia(chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; '))
  }
  throw new ChybaDoplnenia('Doplnenie sa nepodarilo overiť ani po vynechaní chybných častí.')
}
