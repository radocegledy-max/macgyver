/**
 * Úpravy položky z detailu riadku (R53, R54, R58) → operácie: ďalšie údaje položky, väzba množstva na výmeru,
 * odstránenie a presun do inej sekcie. Rovnako ako `bunka.ts`: neexistujúca položka alebo žiadna zmena = [], vrátené
 * operácie vždy prejdú `aplikujDavku` a každá funkcia je jeden krok histórie.
 */
import type { Cislo, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { vyhodnotVymery, vypocitajPolozku } from '@/lib/kalkulacia'

import { upravPolozku } from './bunka'
import { naPresnost, vRozsahu } from './cisla'
import type { Operacia, ZmenyPolozky } from './typy'

/** Najdlhší kľúč a hodnota údaja (ako v schéme `udaje`). */
const DLZKA_KLUCA = 60
const DLZKA_HODNOTY = 4000

/** MJ výmery, keď ju výmera nemá (rovnako ako stránka Výmery a čipy výmer). */
const MJ_VYMERY = 'm2'

function najdi(r: Rozpocet, modulKod: string, id: string) {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const p = m?.polozky.find((x) => x.id === id)
  return m && p ? { m, p } : null
}

/**
 * Údaj položky (`udaje[pole]`, napr. „vyrobca“) z poľa detailu: text sa oreže na okrajoch (riadky viacriadkového
 * popisu ostanú), prázdny kľúč odstráni. Mení sa celý objekt `udaje` – ostatné kľúče (aj interné `cislo`, `blok`,
 * výrazy) ostanú.
 */
export function upravUdajPolozky(r: Rozpocet, modulKod: string, id: string, pole: string, text: string): Operacia[] {
  const n = najdi(r, modulKod, id)
  if (!n || pole === '' || pole.length > DLZKA_KLUCA) return []
  const hodnota = text.replace(/\r\n?/g, '\n').trim().slice(0, DLZKA_HODNOTY)
  const udaje: Record<string, string> = { ...n.p.udaje }
  if (hodnota === '') delete udaje[pole]
  else udaje[pole] = hodnota
  return upravPolozku(r, modulKod, id, { udaje })
}

/** Množstvo vypočítané enginom na presnosť, ktorá sa ukladá; mimo rozsahu (napr. záporný výraz výmery) → null. */
function aktualneMnozstvo(r: Rozpocet, prirazkaModulu: Cislo, p: Polozka): Cislo | null {
  const q = vypocitajPolozku(p, { prirazkaModulu, vymery: vyhodnotVymery(r.vymery) }).mnozstvo
  if (q === null) return null
  const x = naPresnost(q, 'mnozstvo')
  return vRozsahu(x, 'mnozstvo') ? x : null
}

/**
 * Väzba množstva na výmeru z výberu v detaile (R53). Výmera = `{ vazba, vazbaPrerusena: false }`; položka bez MJ
 * dostane MJ výmery (inak sa MJ nemení – nesúlad ukáže detail). „Bez väzby“ (`null`) = `{ vazba: null,
 * vazbaPrerusena: false }` a pri aktívnej väzbe aj množstvo, ktoré engine práve vypočítal z výmery – položka tak
 * neostane bez množstva. Neexistujúca výmera → [].
 */
export function nastavVazbuPolozky(r: Rozpocet, modulKod: string, id: string, vymera: string | null): Operacia[] {
  const n = najdi(r, modulKod, id)
  if (!n) return []
  const { m, p } = n
  if (vymera === null) {
    const zmeny: ZmenyPolozky = { vazba: null, vazbaPrerusena: false }
    if (p.vazba !== null && !p.vazbaPrerusena) zmeny.mnozstvo = aktualneMnozstvo(r, m.prirazka, p)
    return upravPolozku(r, modulKod, id, zmeny)
  }
  const v = r.vymery.find((x) => x.kod === vymera)
  if (!v) return []
  const zmeny: ZmenyPolozky = { vazba: vymera, vazbaPrerusena: false }
  if (p.mj.trim() === '') zmeny.mj = v.mj.trim() || MJ_VYMERY
  return upravPolozku(r, modulKod, id, zmeny)
}

/** „Odstrániť položku“ (R58): `polozka.odstran` – Späť ju vráti na pôvodné miesto (inverzná operácia `aplikujDavku`). */
export function odstranPolozku(r: Rozpocet, modulKod: string, id: string): Operacia[] {
  return najdi(r, modulKod, id) ? [{ typ: 'polozka.odstran', modul: modulKod, id }] : []
}

/** „Presunúť do sekcie“ (R58): `polozka.presun` na koniec inej sekcie toho istého modulu; tá istá sekcia → []. */
export function presunPolozku(r: Rozpocet, modulKod: string, id: string, sekciaId: string): Operacia[] {
  const n = najdi(r, modulKod, id)
  if (!n || n.p.sekciaId === sekciaId || !n.m.sekcie.some((s) => s.id === sekciaId)) return []
  return [{ typ: 'polozka.presun', modul: modulKod, id, sekciaId }]
}
