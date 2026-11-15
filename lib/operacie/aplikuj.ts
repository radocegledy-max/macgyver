/**
 * Aplikovanie operácií na rozpočet – čisté funkcie.
 *
 * - Vstup sa nemení; nezmenené časti (moduly, položky, výmery) zdieľa nový stav s pôvodným.
 * - Každá operácia sa overí schémou a aplikuje na stav po predchádzajúcej operácii dávky.
 * - Dávka je atomická: pri chybe ktorejkoľvek operácie sa neaplikuje nič.
 * - `inverzne` sú operácie, ktoré dávku presne vrátia (aj poradie položiek v poli).
 * - Operácia, ktorá nič nemení, vráti ten istý objekt rozpočtu.
 */
import type { Miestnost, Modul, Polozka, Rozpocet, Vymera } from '@/lib/kalkulacia'
import { plural, vyhodnotVymery, zavislostiVyrazu } from '@/lib/kalkulacia'

import { kanonicke, kanonickeN } from './cisla'
import { normalizujKonfig, normalizujMiestnost } from './konfig'
import { bez, nahrad, predchodca, umiestni, vloz, zoradene } from './poradie'
import { TYPY_OPERACII } from './schemy'
import type { KodChybyOperacie, NovaPolozka, Operacia, OperaciaTypu, TypOperacie, VysledokAplikovania } from './typy'
import { overOperaciu } from './validacia'

class ChybaOperacie extends Error {
  constructor(
    readonly kod: KodChybyOperacie,
    readonly dovod: string,
  ) {
    super(dovod)
  }
}

function zlyhaj(kod: KodChybyOperacie, dovod: string): never {
  throw new ChybaOperacie(kod, dovod)
}

type Krok = { rozpocet: Rozpocet; inverzne: Operacia[] }

// ---------------------------------------------------------------------------------------------------------------
// Pomocné funkcie
// ---------------------------------------------------------------------------------------------------------------

/** Hlboká zhoda hodnôt JSON (čísla rozpočtu sú už kanonické reťazce). */
export function rovnake(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  return ka.every((k) => Object.hasOwn(b, k) && rovnake((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

const CISLA_POLOZKY = ['mnozstvo', 'nakupMj', 'vlastnaPrirazka', 'pevnaCena', 'cennikovaCena', 'rabat'] as const

/** Kópia zmien bez polí s hodnotou undefined a s kanonickými číslami. */
function normalizuj<T extends object>(zmeny: T, cisla: readonly string[]): Partial<T> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(zmeny)) {
    if (v === undefined) continue
    out[k] = cisla.includes(k) ? kanonickeN(v as string | null) : v
  }
  return out as Partial<T>
}

/** Položka s pevným poradím kľúčov (rovnaký tvar ako z importu). */
function polozkaZ(p: NovaPolozka, sekciaId: string, poradie: number): Polozka {
  return {
    id: p.id,
    sekciaId,
    poradie,
    predmet: p.predmet,
    mj: p.mj,
    vykres: p.vykres,
    dodavatel: p.dodavatel,
    poznamka: p.poznamka,
    internaPoznamka: p.internaPoznamka,
    mnozstvo: kanonickeN(p.mnozstvo),
    vazba: p.vazba,
    vazbaPrerusena: p.vazbaPrerusena,
    nakupMj: kanonickeN(p.nakupMj),
    rezim: p.rezim,
    vlastnaPrirazka: kanonickeN(p.vlastnaPrirazka),
    pevnaCena: kanonickeN(p.pevnaCena),
    cennikovaCena: kanonickeN(p.cennikovaCena),
    rabat: kanonickeN(p.rabat),
    zapocitana: p.zapocitana,
    udaje: { ...p.udaje },
    katalogPolozkaId: p.katalogPolozkaId,
    konfigKluc: p.konfigKluc,
  }
}

/** Položka bez sekcie a poradia (pre inverzné `polozka.pridaj`). */
function bezUmiestnenia(p: Polozka): NovaPolozka {
  const kopia: Partial<Polozka> = { ...p }
  delete kopia.sekciaId
  delete kopia.poradie
  return kopia as NovaPolozka
}

/** Staré hodnoty menených polí a príznak, či sa niečo zmení. */
function stareHodnoty<T extends object>(entita: T, zmeny: Partial<T>): { stare: Partial<T>; zmena: boolean } {
  const stare: Partial<T> = {}
  let zmena = false
  for (const k of Object.keys(zmeny) as (keyof T)[]) {
    stare[k] = entita[k]
    if (!rovnake(entita[k], zmeny[k])) zmena = true
  }
  return { stare, zmena }
}

function indexModulu(r: Rozpocet, kod: string): number {
  const i = r.moduly.findIndex((m) => m.kod === kod)
  return i >= 0 ? i : zlyhaj('neexistuje', `Modul „${kod}“ neexistuje.`)
}

function indexPolozky(m: Modul, id: string): number {
  const i = m.polozky.findIndex((p) => p.id === id)
  return i >= 0 ? i : zlyhaj('neexistuje', `Položka „${id}“ v module „${m.kod}“ neexistuje.`)
}

function indexSekcie(m: Modul, id: string): number {
  const i = m.sekcie.findIndex((s) => s.id === id)
  return i >= 0 ? i : zlyhaj('neexistuje', `Sekcia „${id}“ v module „${m.kod}“ neexistuje.`)
}

function indexMiestnosti(r: Rozpocet, kod: string): number {
  const i = r.miestnosti.findIndex((m) => m.kod === kod)
  return i >= 0 ? i : zlyhaj('neexistuje', `Miestnosť „${kod}“ neexistuje.`)
}

function indexVymery(r: Rozpocet, kod: string): number {
  const i = r.vymery.findIndex((v) => v.kod === kod)
  return i >= 0 ? i : zlyhaj('neexistuje', `Výmera „${kod}“ neexistuje.`)
}

function sModulom(r: Rozpocet, index: number, modul: Modul): Rozpocet {
  return { ...r, moduly: nahrad(r.moduly, index, modul) }
}

function overVazbu(r: Rozpocet, vazba: string | null | undefined): void {
  if (vazba != null && !r.vymery.some((v) => v.kod === vazba)) {
    zlyhaj('neexistuje', `Výmera „${vazba}“, na ktorú sa má množstvo naviazať, neexistuje.`)
  }
}

const CHYBY_VYRAZU = new Set(['prazdny', 'syntax', 'neznamaVymera', 'cyklus'])

/** Výraz výmery musí byť syntakticky správny, bez neznámych výmer a bez cyklu. */
function overVyraz(vymery: Vymera[], kod: string): void {
  const v = vyhodnotVymery(vymery).vymery[kod]
  if (v?.chyba && CHYBY_VYRAZU.has(v.chyba.kod)) {
    const nazov = (vymery.find((x) => x.kod === kod) as Vymera).nazov
    zlyhaj('vyraz', `Výraz výmery „${nazov}“ je chybný: ${v.chyba.sprava}`)
  }
}

/** Index v poli položiek pre prázdnu sekciu: za položky sekcií, ktoré sú v poradí pred ňou. */
function indexPrazdnejSekcie(m: Modul, sekciaId: string): number {
  const poradieSekcii = new Map(zoradene(m.sekcie, () => true).map((s, i) => [s.x.id, i]))
  const ciel = poradieSekcii.get(sekciaId) as number
  let index = 0
  m.polozky.forEach((p, i) => {
    if ((poradieSekcii.get(p.sekciaId) ?? Infinity) < ciel) index = i + 1
  })
  return index
}

function chybaUmiestnenia(chyba: string, poradie: number | undefined, coho: string, kde: string): never {
  if (chyba === 'poradie') zlyhaj('umiestnenie', `Poradie ${String(poradie)} nezodpovedá umiestneniu ${kde}.`)
  return zlyhaj('umiestnenie', `${coho} ${chyba}, za ktorú sa má vkladať, ${kde} nie je.`)
}

// ---------------------------------------------------------------------------------------------------------------
// Položky
// ---------------------------------------------------------------------------------------------------------------

function polozkaUprav(r: Rozpocet, op: OperaciaTypu<'polozka.uprav'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const pi = indexPolozky(m, op.id)
  const p = m.polozky[pi] as Polozka
  const zmeny = normalizuj(op.zmeny, CISLA_POLOZKY) as Partial<Polozka>
  overVazbu(r, zmeny.vazba)
  if (zmeny.udaje) zmeny.udaje = { ...zmeny.udaje }
  const { stare, zmena } = stareHodnoty(p, zmeny)
  const inverzne: Operacia[] = Object.keys(stare).length > 0 ? [{ typ: 'polozka.uprav', modul: m.kod, id: p.id, zmeny: stare }] : []
  if (!zmena) return { rozpocet: r, inverzne }
  return { rozpocet: sModulom(r, mi, { ...m, polozky: nahrad(m.polozky, pi, { ...p, ...zmeny }) }), inverzne }
}

function polozkaPridaj(r: Rozpocet, op: OperaciaTypu<'polozka.pridaj'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const s = m.sekcie[indexSekcie(m, op.sekciaId)] as Modul['sekcie'][number]
  const id = op.polozka.id
  if (r.moduly.some((x) => x.polozky.some((p) => p.id === id))) {
    zlyhaj('duplicita', `Položka s id „${id}“ už v zákazke existuje.`)
  }
  overVazbu(r, op.polozka.vazba)
  const skupina = zoradene(m.polozky, (p) => p.sekciaId === s.id)
  const u = umiestni(skupina, (p) => p.id, op.za, op.poradie, () => indexPrazdnejSekcie(m, s.id))
  if ('chyba' in u) chybaUmiestnenia(u.chyba, op.poradie, 'Položka', `v sekcii „${s.nazov}“`)
  const nova = polozkaZ(op.polozka, s.id, u.poradie)
  return {
    rozpocet: sModulom(r, mi, { ...m, polozky: vloz(m.polozky, u.index, nova) }),
    inverzne: [{ typ: 'polozka.odstran', modul: m.kod, id }],
  }
}

function polozkaOdstran(r: Rozpocet, op: OperaciaTypu<'polozka.odstran'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const pi = indexPolozky(m, op.id)
  const p = m.polozky[pi] as Polozka
  const za = predchodca(zoradene(m.polozky, (x) => x.sekciaId === p.sekciaId), (x) => x.id, p.id)
  return {
    rozpocet: sModulom(r, mi, { ...m, polozky: bez(m.polozky, pi) }),
    inverzne: [
      { typ: 'polozka.pridaj', modul: m.kod, sekciaId: p.sekciaId, za, poradie: p.poradie, polozka: bezUmiestnenia(p) },
    ],
  }
}

function polozkaPresun(r: Rozpocet, op: OperaciaTypu<'polozka.presun'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const pi = indexPolozky(m, op.id)
  const p = m.polozky[pi] as Polozka
  const s = m.sekcie[indexSekcie(m, op.sekciaId)] as Modul['sekcie'][number]
  if (op.za === p.id) zlyhaj('umiestnenie', 'Položku nemožno vložiť za seba samu.')
  const staryZa = predchodca(zoradene(m.polozky, (x) => x.sekciaId === p.sekciaId), (x) => x.id, p.id)
  const bezPolozky = { ...m, polozky: bez(m.polozky, pi) }
  const skupina = zoradene(bezPolozky.polozky, (x) => x.sekciaId === s.id)
  const u = umiestni(skupina, (x) => x.id, op.za, op.poradie, () => indexPrazdnejSekcie(bezPolozky, s.id))
  if ('chyba' in u) chybaUmiestnenia(u.chyba, op.poradie, 'Položka', `v sekcii „${s.nazov}“`)
  const inverzne: Operacia[] = [
    { typ: 'polozka.presun', modul: m.kod, id: p.id, sekciaId: p.sekciaId, za: staryZa, poradie: p.poradie },
  ]
  if (u.index === pi && s.id === p.sekciaId && u.poradie === p.poradie) return { rozpocet: r, inverzne }
  const nova = { ...p, sekciaId: s.id, poradie: u.poradie }
  return { rozpocet: sModulom(r, mi, { ...bezPolozky, polozky: vloz(bezPolozky.polozky, u.index, nova) }), inverzne }
}

// ---------------------------------------------------------------------------------------------------------------
// Sekcie
// ---------------------------------------------------------------------------------------------------------------

function sekciaPridaj(r: Rozpocet, op: OperaciaTypu<'sekcia.pridaj'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const { id, nazov } = op.sekcia
  if (r.moduly.some((x) => x.sekcie.some((s) => s.id === id))) {
    zlyhaj('duplicita', `Sekcia s id „${id}“ už v zákazke existuje.`)
  }
  const u = umiestni(zoradene(m.sekcie, () => true), (s) => s.id, op.za, op.poradie, () => m.sekcie.length)
  if ('chyba' in u) chybaUmiestnenia(u.chyba, op.poradie, 'Sekcia', `v module „${m.nazov}“`)
  return {
    rozpocet: sModulom(r, mi, { ...m, sekcie: vloz(m.sekcie, u.index, { id, nazov, poradie: u.poradie }) }),
    inverzne: [{ typ: 'sekcia.odstran', modul: m.kod, id }],
  }
}

function sekciaUprav(r: Rozpocet, op: OperaciaTypu<'sekcia.uprav'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const si = indexSekcie(m, op.id)
  const s = m.sekcie[si] as Modul['sekcie'][number]
  const inverzne: Operacia[] = [{ typ: 'sekcia.uprav', modul: m.kod, id: s.id, zmeny: { nazov: s.nazov } }]
  if (s.nazov === op.zmeny.nazov) return { rozpocet: r, inverzne }
  return { rozpocet: sModulom(r, mi, { ...m, sekcie: nahrad(m.sekcie, si, { ...s, nazov: op.zmeny.nazov }) }), inverzne }
}

function sekciaOdstran(r: Rozpocet, op: OperaciaTypu<'sekcia.odstran'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const si = indexSekcie(m, op.id)
  const s = m.sekcie[si] as Modul['sekcie'][number]
  const pocet = m.polozky.filter((p) => p.sekciaId === s.id).length
  if (pocet > 0) {
    zlyhaj(
      'pouzivana',
      `Sekcia „${s.nazov}“ nie je prázdna (${plural(pocet, 'položka', 'položky', 'položiek')}) – najprv presuňte alebo odstráňte jej položky.`,
    )
  }
  const za = predchodca(zoradene(m.sekcie, () => true), (x) => x.id, s.id)
  return {
    rozpocet: sModulom(r, mi, { ...m, sekcie: bez(m.sekcie, si) }),
    inverzne: [{ typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: s.id, nazov: s.nazov }, za, poradie: s.poradie }],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Výmery
// ---------------------------------------------------------------------------------------------------------------

function vymeraPridaj(r: Rozpocet, op: OperaciaTypu<'vymera.pridaj'>): Krok {
  const { kod } = op.vymera
  if (r.vymery.some((v) => v.kod === kod)) zlyhaj('duplicita', `Výmera s kódom „${kod}“ už existuje.`)
  const u = umiestni(zoradene(r.vymery, () => true), (v) => v.kod, op.za, op.poradie, () => r.vymery.length)
  if ('chyba' in u) chybaUmiestnenia(u.chyba, op.poradie, 'Výmera', 'medzi výmerami zákazky')
  const nova: Vymera = {
    kod,
    nazov: op.vymera.nazov,
    mj: op.vymera.mj,
    poradie: u.poradie,
    hodnota: kanonickeN(op.vymera.hodnota),
    vyraz: op.vymera.vyraz,
  }
  const vymery = vloz(r.vymery, u.index, nova)
  if (nova.vyraz !== null) overVyraz(vymery, kod)
  return { rozpocet: { ...r, vymery }, inverzne: [{ typ: 'vymera.odstran', kod }] }
}

function vymeraUprav(r: Rozpocet, op: OperaciaTypu<'vymera.uprav'>): Krok {
  const vi = indexVymery(r, op.kod)
  const v = r.vymery[vi] as Vymera
  const zmeny = normalizuj(op.zmeny, ['hodnota']) as Partial<Vymera>
  const { stare, zmena } = stareHodnoty(v, zmeny)
  const inverzne: Operacia[] = Object.keys(stare).length > 0 ? [{ typ: 'vymera.uprav', kod: v.kod, zmeny: stare }] : []
  if (!zmena) return { rozpocet: r, inverzne }
  const vymery = nahrad(r.vymery, vi, { ...v, ...zmeny })
  if (zmeny.vyraz != null) overVyraz(vymery, v.kod)
  return { rozpocet: { ...r, vymery }, inverzne }
}

function vymeraOdstran(r: Rozpocet, op: OperaciaTypu<'vymera.odstran'>): Krok {
  const vi = indexVymery(r, op.kod)
  const v = r.vymery[vi] as Vymera
  const naviazane = r.moduly.flatMap((m) => m.polozky.filter((p) => p.vazba === v.kod))
  if (naviazane.length > 0) {
    const pocet = plural(naviazane.length, 'položka', 'položky', 'položiek')
    zlyhaj(
      'pouzivana',
      `Výmeru „${v.nazov}“ používa ${pocet} (napr. „${(naviazane[0] as Polozka).predmet}“) – najprv zrušte väzby.`,
    )
  }
  const vyraz = r.vymery.find((x) => x.vyraz !== null && zavislostiVyrazu(x.vyraz).includes(v.kod))
  if (vyraz) zlyhaj('pouzivana', `Výmeru „${v.nazov}“ používa výraz výmery „${vyraz.nazov}“.`)
  const za = predchodca(zoradene(r.vymery, () => true), (x) => x.kod, v.kod)
  const { poradie, ...vymera } = v
  return {
    rozpocet: { ...r, vymery: bez(r.vymery, vi) },
    inverzne: [{ typ: 'vymera.pridaj', vymera, za, poradie }],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti a voľby konfigurátora
// ---------------------------------------------------------------------------------------------------------------

function miestnostPridaj(r: Rozpocet, op: OperaciaTypu<'miestnost.pridaj'>): Krok {
  const { kod } = op.miestnost
  if (r.miestnosti.some((m) => m.kod === kod)) zlyhaj('duplicita', `Miestnosť s kódom „${kod}“ už existuje.`)
  const u = umiestni(zoradene(r.miestnosti, () => true), (m) => m.kod, op.za, op.poradie, () => r.miestnosti.length)
  if ('chyba' in u) chybaUmiestnenia(u.chyba, op.poradie, 'Miestnosť', 'medzi miestnosťami zákazky')
  const nova = normalizujMiestnost({ ...op.miestnost, poradie: u.poradie })
  return { rozpocet: { ...r, miestnosti: vloz(r.miestnosti, u.index, nova) }, inverzne: [{ typ: 'miestnost.odstran', kod }] }
}

function miestnostUprav(r: Rozpocet, op: OperaciaTypu<'miestnost.uprav'>): Krok {
  const mi = indexMiestnosti(r, op.kod)
  const m = r.miestnosti[mi] as Miestnost
  const zmeny = normalizuj(op.zmeny, ['dlzka', 'sirka', 'vyska']) as Partial<Miestnost>
  if (zmeny.znacky) zmeny.znacky = [...zmeny.znacky]
  const { stare, zmena } = stareHodnoty(m, zmeny)
  const inverzne: Operacia[] = Object.keys(stare).length > 0 ? [{ typ: 'miestnost.uprav', kod: m.kod, zmeny: stare }] : []
  if (!zmena) return { rozpocet: r, inverzne }
  return { rozpocet: { ...r, miestnosti: nahrad(r.miestnosti, mi, { ...m, ...zmeny }) }, inverzne }
}

function miestnostOdstran(r: Rozpocet, op: OperaciaTypu<'miestnost.odstran'>): Krok {
  const mi = indexMiestnosti(r, op.kod)
  const m = r.miestnosti[mi] as Miestnost
  const za = predchodca(zoradene(r.miestnosti, () => true), (x) => x.kod, m.kod)
  const { poradie, ...miestnost } = m
  return {
    rozpocet: { ...r, miestnosti: bez(r.miestnosti, mi) },
    inverzne: [{ typ: 'miestnost.pridaj', miestnost, za, poradie }],
  }
}

function konfigNastav(r: Rozpocet, op: OperaciaTypu<'konfig.nastav'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const konfig = op.konfig && normalizujKonfig(op.konfig)
  const inverzne: Operacia[] = [{ typ: 'konfig.nastav', modul: m.kod, konfig: m.konfig }]
  if (rovnake(m.konfig, konfig)) return { rozpocet: r, inverzne }
  return { rozpocet: sModulom(r, mi, { ...m, konfig }), inverzne }
}

// ---------------------------------------------------------------------------------------------------------------
// Modul a rozpočet
// ---------------------------------------------------------------------------------------------------------------

function modulUprav(r: Rozpocet, op: OperaciaTypu<'modul.uprav'>): Krok {
  const mi = indexModulu(r, op.modul)
  const m = r.moduly[mi] as Modul
  const zmeny = normalizuj(op.zmeny, ['prirazka']) as Partial<Modul>
  if (zmeny.platby) zmeny.platby = zmeny.platby.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost }))
  if (zmeny.poznamky) zmeny.poznamky = [...zmeny.poznamky]
  if (zmeny.termin) zmeny.termin = { ...zmeny.termin }
  const { stare, zmena } = stareHodnoty(m, zmeny)
  const inverzne: Operacia[] = Object.keys(stare).length > 0 ? [{ typ: 'modul.uprav', modul: m.kod, zmeny: stare }] : []
  if (!zmena) return { rozpocet: r, inverzne }
  return { rozpocet: sModulom(r, mi, { ...m, ...zmeny }), inverzne }
}

function rozpocetUprav(r: Rozpocet, op: OperaciaTypu<'rozpocet.uprav'>): Krok {
  const zmeny = normalizuj(op.zmeny, ['sadzbaDph']) as Partial<Rozpocet>
  const { stare, zmena } = stareHodnoty(r, zmeny)
  const inverzne: Operacia[] = Object.keys(stare).length > 0 ? [{ typ: 'rozpocet.uprav', zmeny: stare }] : []
  return { rozpocet: zmena ? { ...r, ...zmeny } : r, inverzne }
}

// ---------------------------------------------------------------------------------------------------------------
// Verejné API
// ---------------------------------------------------------------------------------------------------------------

function aplikujJednu(r: Rozpocet, op: Operacia): Krok {
  switch (op.typ) {
    case 'polozka.uprav':
      return polozkaUprav(r, op)
    case 'polozka.pridaj':
      return polozkaPridaj(r, op)
    case 'polozka.odstran':
      return polozkaOdstran(r, op)
    case 'polozka.presun':
      return polozkaPresun(r, op)
    case 'sekcia.pridaj':
      return sekciaPridaj(r, op)
    case 'sekcia.uprav':
      return sekciaUprav(r, op)
    case 'sekcia.odstran':
      return sekciaOdstran(r, op)
    case 'vymera.pridaj':
      return vymeraPridaj(r, op)
    case 'vymera.uprav':
      return vymeraUprav(r, op)
    case 'vymera.odstran':
      return vymeraOdstran(r, op)
    case 'modul.uprav':
      return modulUprav(r, op)
    case 'rozpocet.uprav':
      return rozpocetUprav(r, op)
    case 'miestnost.pridaj':
      return miestnostPridaj(r, op)
    case 'miestnost.uprav':
      return miestnostUprav(r, op)
    case 'miestnost.odstran':
      return miestnostOdstran(r, op)
    case 'konfig.nastav':
      return konfigNastav(r, op)
  }
}

function typOperacie(op: unknown): TypOperacie | null {
  const typ = typeof op === 'object' && op !== null ? (op as { typ?: unknown }).typ : undefined
  return (TYPY_OPERACII as readonly unknown[]).includes(typ) ? (typ as TypOperacie) : null
}

/**
 * Aplikuje dávku operácií. Každá operácia sa overí schémou a aplikuje na stav po predchádzajúcej.
 * Pri chybe sa neaplikuje nič a výsledok povie, ktorá operácia a prečo zlyhala.
 */
export function aplikujDavku(rozpocet: Rozpocet, operacie: readonly Operacia[]): VysledokAplikovania {
  let r = rozpocet
  const inverzne: Operacia[][] = []
  for (let index = 0; index < operacie.length; index++) {
    const surova = operacie[index]
    const chyba = (kod: KodChybyOperacie, dovod: string): VysledokAplikovania => {
      const typ = typOperacie(surova)
      const sprava = `Operácia ${index + 1} z ${operacie.length} (${typ ?? 'neznámy typ'}): ${dovod}`
      return { ok: false, chyba: { index, typ, kod, dovod, sprava } }
    }
    const overenie = overOperaciu(surova)
    if (!overenie.ok) return chyba('neplatna', overenie.dovod)
    try {
      const krok = aplikujJednu(r, overenie.operacia)
      r = krok.rozpocet
      inverzne.push(krok.inverzne)
    } catch (e) {
      if (e instanceof ChybaOperacie) return chyba(e.kod, e.dovod)
      throw e
    }
  }
  return { ok: true, rozpocet: r, inverzne: inverzne.reverse().flat() }
}

/** Aplikuje jednu operáciu (= dávka s jednou operáciou). */
export function aplikujOperaciu(rozpocet: Rozpocet, operacia: Operacia): VysledokAplikovania {
  return aplikujDavku(rozpocet, [operacia])
}
