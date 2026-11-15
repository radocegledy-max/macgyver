/**
 * Zápis bunky a ďalšie akcie konfigurátora → operácie (správanie `applyCell`, `setMode`, `gridPaste`, `fillPrice`,
 * `acceptSug`, `sugAll`, `addHydro`, `cmdAccept` z Main.dc.html, docs/analyza/dizajn.md §5.3, §5.6, §5.9).
 *
 * Každá funkcia vráti zoznam operácií (prázdny = bez zmeny). Neplatné alebo záporné číslo je „bez zmeny“, nie chyba.
 * Číslo z poľa sa zaokrúhli na presnosť, ktorá sa ukladá (množstvo 3, cena 4, prirážka 10 desatinných miest).
 * Vrátené operácie vždy prejdú `aplikujDavku`.
 */
import type { Ciel, Cislo, Modul, Platba, Polozka, Rozpocet, Termin, VysledokCiela, VysledokPolozky } from '@/lib/kalkulacia'
import { parseNum, prirazkaPreCiel, vyhodnotVymery, vypocitajPolozku } from '@/lib/kalkulacia'
import { d, D } from '@/lib/kalkulacia/desatinne'

import { aplikujDavku, rovnake } from './aplikuj'
import type { DruhCisla } from './cisla'
import { kanonickeN, naPresnost, rovnakeCisla, vRozsahu } from './cisla'
import type { NovaPolozka, Operacia, VysledokAplikovania, ZmenyModulu, ZmenyPolozky, ZmenyRozpoctu, ZmenyVymery } from './typy'

// ---------------------------------------------------------------------------------------------------------------
// Minimálne úpravy (iba polia, ktoré sa naozaj menia)
// ---------------------------------------------------------------------------------------------------------------

const CISLA = new Set(['mnozstvo', 'nakupMj', 'vlastnaPrirazka', 'pevnaCena', 'cennikovaCena', 'rabat', 'hodnota', 'prirazka', 'sadzbaDph'])

function rozdielPoli<T extends object>(entita: T, zmeny: Partial<T>): Partial<T> {
  const out: Partial<T> = {}
  for (const k of Object.keys(zmeny) as (keyof T & string)[]) {
    const nova = zmeny[k]
    const stara = entita[k]
    const rovna = CISLA.has(k) ? rovnakeCisla(stara as Cislo | null, nova as Cislo | null) : rovnake(stara, nova)
    if (!rovna) out[k] = nova
  }
  return out
}

function modulRozpoctu(r: Rozpocet, kod: string): Modul | undefined {
  return r.moduly.find((m) => m.kod === kod)
}

/** `polozka.uprav` iba so zmenenými poliami; neexistujúca položka alebo žiadna zmena → []. */
export function upravPolozku(r: Rozpocet, modulKod: string, id: string, zmeny: ZmenyPolozky): Operacia[] {
  const p = modulRozpoctu(r, modulKod)?.polozky.find((x) => x.id === id)
  if (!p) return []
  const z = rozdielPoli(p, zmeny as Partial<Polozka>)
  return Object.keys(z).length > 0 ? [{ typ: 'polozka.uprav', modul: modulKod, id, zmeny: z }] : []
}

/** `modul.uprav` iba so zmenenými poliami. */
export function upravModul(r: Rozpocet, modulKod: string, zmeny: ZmenyModulu): Operacia[] {
  const m = modulRozpoctu(r, modulKod)
  if (!m) return []
  const z = rozdielPoli(m, zmeny as Partial<Modul>)
  return Object.keys(z).length > 0 ? [{ typ: 'modul.uprav', modul: modulKod, zmeny: z }] : []
}

/** `vymera.uprav` iba so zmenenými poliami (zmena výmery z obrazovky Výmery). */
export function upravVymeru(r: Rozpocet, kod: string, zmeny: ZmenyVymery): Operacia[] {
  const v = r.vymery.find((x) => x.kod === kod)
  if (!v) return []
  const z = rozdielPoli(v, zmeny)
  return Object.keys(z).length > 0 ? [{ typ: 'vymera.uprav', kod, zmeny: z }] : []
}

/** `rozpocet.uprav` (sadzba DPH, prenesenie daňovej povinnosti) iba so zmenenými poliami. */
export function upravRozpocet(r: Rozpocet, zmeny: ZmenyRozpoctu): Operacia[] {
  const z = rozdielPoli(r, zmeny as Partial<Rozpocet>)
  return Object.keys(z).length > 0 ? [{ typ: 'rozpocet.uprav', zmeny: z }] : []
}

// ---------------------------------------------------------------------------------------------------------------
// Zápis bunky
// ---------------------------------------------------------------------------------------------------------------

/** Najdlhšie texty polí (ako v schéme); dlhší text sa oreže. */
const DLZKA = { vykres: 100, dodavatel: 200, internaPoznamka: 4000, poznamka: 4000, udalost: 300 } as const

/** Číslo z poľa v rozsahu druhu, zaokrúhlené na jeho presnosť; neplatné, záporné alebo príliš veľké → null. */
function cisloPola(num: Cislo | null, druh: DruhCisla, delitel = 1): Cislo | null {
  if (num === null) return null
  const x = naPresnost(d(num).div(delitel).toFixed(), druh)
  return d(num).isNeg() || !vRozsahu(x, druh) ? null : x
}

function vysledokPolozky(r: Rozpocet, m: Modul, p: Polozka): VysledokPolozky {
  return vypocitajPolozku(p, { prirazkaModulu: m.prirazka, vymery: vyhodnotVymery(r.vymery) })
}

const blizko = (a: Cislo, b: Cislo, tolerancia: string) => d(a).minus(d(b)).abs().lt(tolerancia)

function zapisPolozky(r: Rozpocet, m: Modul, typ: string, id: string, raw: string): Operacia[] {
  const p = m.polozky.find((x) => x.id === id)
  if (!p) return []
  const prazdne = raw.trim() === ''
  const num = parseNum(raw)
  const uprav = (zmeny: ZmenyPolozky) => upravPolozku(r, m.kod, id, zmeny)
  switch (typ) {
    case 'q': {
      if (prazdne) return uprav(p.vazba ? { mnozstvo: null, vazbaPrerusena: true } : { mnozstvo: null })
      const q = cisloPola(num, 'mnozstvo')
      if (q === null) return []
      if (p.vazba !== null && !p.vazbaPrerusena) {
        const aktualne = vysledokPolozky(r, m, p).mnozstvo
        if (aktualne !== null && blizko(num as Cislo, aktualne, '0.005')) return []
        return uprav({ vazbaPrerusena: true, mnozstvo: q })
      }
      return uprav({ mnozstvo: q })
    }
    case 'c': {
      if (p.rezim === 'list') return []
      if (prazdne) return uprav({ nakupMj: null })
      const c = cisloPola(num, 'cena')
      return c === null ? [] : uprav({ nakupMj: c })
    }
    case 's': {
      if (prazdne) return uprav({ rezim: 'inherit', pevnaCena: null })
      const s = cisloPola(num, 'cena')
      if (s === null) return []
      const predaj = vysledokPolozky(r, m, p).predajMj
      if (predaj !== null && blizko(num as Cislo, predaj, '0.00006')) return []
      return uprav({ rezim: 'fixed', pevnaCena: s })
    }
    case 'om': {
      const pr = cisloPola(num, 'prirazka', 100)
      if (pr === null) return []
      if (p.rezim === 'inherit' && blizko(pr, m.prirazka, '0.00006')) return []
      return uprav({ rezim: 'own', vlastnaPrirazka: pr })
    }
    case 'fp':
    case 'lp': {
      const c = prazdne ? null : cisloPola(num, 'cena')
      if (!prazdne && c === null) return []
      return uprav(typ === 'fp' ? { pevnaCena: c } : { cennikovaCena: c })
    }
    case 'rb': {
      const rb = cisloPola(num, 'rabat', 100)
      return rb === null ? [] : uprav({ rabat: rb })
    }
    case 'vy':
      return uprav({ vykres: raw.trim().slice(0, DLZKA.vykres) })
    case 'do':
      return uprav({ dodavatel: raw.trim().slice(0, DLZKA.dodavatel) })
    case 'nt':
      // „Poznámka“ v detaile riadku je interná (prototyp ju v náhľade pre klienta nezobrazuje, r9 = „bezpecnostne dvere“)
      return uprav({ internaPoznamka: raw.trim().slice(0, DLZKA.internaPoznamka) })
    default:
      return []
  }
}

function indexZoznamu(id: string, dlzka: number): number | null {
  const i = /^\d+$/.test(id) ? Number(id) : -1
  return i >= 0 && i < dlzka ? i : null
}

/**
 * Zápis bunky s kľúčom `typ:id` (data-k v dizajne) → operácie. Kľúče: `q` množstvo, `c` nákup, `s` predaj, `om`
 * prirážka položky v %, `fp` pevná cena, `lp` cenníková cena, `rb` rabat v %, `vy` výkres, `do` dodávateľ,
 * `nt` poznámka v detaile (interná), `v:<kód>` výmera, `mk:m` prirážka modulu v %, `pl:<index>` podiel splátky v %,
 * `pu:<index>` udalosť splátky (text), `note:<index>` poznámka modulu. Vypočítané polia (`x1`–`x3`) a neznáme kľúče → [].
 */
export function zapisBunku(rozpocet: Rozpocet, modulKod: string, kluc: string, text: string | null | undefined): Operacia[] {
  const i = kluc.indexOf(':')
  if (i < 0) return []
  const typ = kluc.slice(0, i)
  const id = kluc.slice(i + 1)
  const raw = String(text ?? '')
  const num = parseNum(raw)
  if (typ === 'v') {
    const v = rozpocet.vymery.find((x) => x.kod === id)
    const h = cisloPola(num, 'vymera')
    return v && v.vyraz === null && h !== null ? upravVymeru(rozpocet, id, { hodnota: h }) : []
  }
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return []
  switch (typ) {
    case 'mk': {
      const pr = cisloPola(num, 'prirazka', 100)
      return pr === null ? [] : upravModul(rozpocet, m.kod, { prirazka: pr })
    }
    case 'pl': {
      const j = indexZoznamu(id, m.platby.length)
      const podiel = cisloPola(num, 'podiel', 100)
      if (j === null || podiel === null) return []
      return upravModul(rozpocet, m.kod, { platby: m.platby.map((p, k) => (k === j ? { ...p, podiel } : p)) })
    }
    case 'pu': {
      const j = indexZoznamu(id, m.platby.length)
      if (j === null) return []
      return upravSplatku(rozpocet, m.kod, j, { udalost: raw })
    }
    case 'note': {
      const j = indexZoznamu(id, m.poznamky.length)
      if (j === null) return []
      const poznamky = m.poznamky.map((t, k) => (k === j ? raw.slice(0, DLZKA.poznamka) : t))
      return upravModul(rozpocet, m.kod, { poznamky })
    }
    default:
      return zapisPolozky(rozpocet, m, typ, id, raw)
  }
}

/**
 * Vloženie zo schránky (`gridPaste`): ak text obsahuje nový riadok alebo tabulátor, prvý stĺpec každého riadku sa
 * zapíše do buniek `kluce` (rovnaký stĺpec v nasledujúcich riadkoch, v poradí) – celé ako jedna dávka.
 * Vráti null, ak text nie je tabuľka (nech prehliadač vloží text normálne).
 */
export function vlozZoSchranky(rozpocet: Rozpocet, modulKod: string, kluce: readonly string[], text: string): Operacia[] | null {
  if (!/[\n\t]/.test(text.replace(/\s+$/, ''))) return null
  const hodnoty = text
    .replace(/\r/g, '')
    .replace(/\n+$/, '')
    .split('\n')
    .map((riadok) => riadok.split('\t')[0] as string)
  let stav = rozpocet
  const operacie: Operacia[] = []
  hodnoty.forEach((h, i) => {
    const kluc = kluce[i]
    if (kluc === undefined) return
    const o = zapisBunku(stav, modulKod, kluc, h)
    if (o.length === 0) return
    // zapisBunku vracia iba platné operácie
    stav = (aplikujDavku(stav, o) as Extract<VysledokAplikovania, { ok: true }>).rozpocet
    operacie.push(...o)
  })
  return operacie
}

// ---------------------------------------------------------------------------------------------------------------
// Režim ceny, väzba, doplnenie ceny, cieľová suma
// ---------------------------------------------------------------------------------------------------------------

/** Segment „Režim ceny“ v detaile: Nákup + prirážka / Pevná predajná / Cenník − rabat. */
export type RezimEditora = 'prirazka' | 'fixed' | 'list'

function najdiPolozku(r: Rozpocet, modulKod: string, id: string): { m: Modul; p: Polozka } | null {
  const m = modulRozpoctu(r, modulKod)
  const p = m?.polozky.find((x) => x.id === id)
  return m && p ? { m, p } : null
}

/**
 * Zmena režimu ceny (`setMode`): „prirazka“ z pevnej alebo cenníkovej ceny → inherit (z own nič); „fixed“ → pevná =
 * aktuálny predaj; „list“ → cenník = aktuálny predaj a rabat = max(0, 1 − nákup / cenník), nákup ostane (na 10 des. miest).
 */
export function zmenRezim(rozpocet: Rozpocet, modulKod: string, id: string, rezim: RezimEditora): Operacia[] {
  const n = najdiPolozku(rozpocet, modulKod, id)
  if (!n) return []
  const { m, p } = n
  if (rezim === 'prirazka') {
    return p.rezim === 'inherit' || p.rezim === 'own' ? [] : upravPolozku(rozpocet, m.kod, id, { rezim: 'inherit' })
  }
  if (p.rezim === rezim) return []
  const v = vysledokPolozky(rozpocet, m, p)
  const predaj = v.predajMj === null ? null : naPresnost(v.predajMj, 'cena')
  if (rezim === 'fixed') return upravPolozku(rozpocet, m.kod, id, { rezim: 'fixed', pevnaCena: predaj })
  const rabat =
    predaj !== null && !d(predaj).isZero() && v.nakupMj !== null
      ? naPresnost(D.max('0', d('1').minus(d(v.nakupMj).div(predaj))).toFixed(), 'rabat')
      : '0'
  return upravPolozku(rozpocet, m.kod, id, { rezim: 'list', cennikovaCena: predaj, rabat })
}

/** „vrátiť väzbu ↔ …“: obnoví prerušenú väzbu na výmeru. */
export function vratVazbu(rozpocet: Rozpocet, modulKod: string, id: string): Operacia[] {
  const n = najdiPolozku(rozpocet, modulKod, id)
  return n && n.p.vazba !== null && n.p.vazbaPrerusena ? upravPolozku(rozpocet, modulKod, id, { vazbaPrerusena: false }) : []
}

/** Prijatie návrhu ceny (`acceptSug`): nákup / MJ položky. Neplatná cena → []. */
export function doplnCenu(rozpocet: Rozpocet, modulKod: string, id: string, nakupMj: Cislo): Operacia[] {
  const c = cisloPola(parseNum(nakupMj), 'cena')
  return c === null ? [] : upravPolozku(rozpocet, modulKod, id, { nakupMj: c })
}

/** „Prijať všetky“ (`sugAll`): ceny pre položky modulu bez nákupu (null) jednou dávkou; ostatné sa preskočia. */
export function doplnCeny(rozpocet: Rozpocet, modulKod: string, ceny: Readonly<Record<string, Cislo>>): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return []
  return m.polozky.filter((p) => p.nakupMj === null && Object.hasOwn(ceny, p.id)).flatMap((p) => doplnCenu(rozpocet, m.kod, p.id, ceny[p.id] as Cislo))
}

export type VysledokCielovejPrirazky =
  | { ok: true; operacie: Operacia[]; vysledok: Extract<VysledokCiela, { ok: true }> }
  | { ok: false; chyba: string }

/**
 * Príkaz na cieľový predaj alebo zisk modulu (`cmdAccept`): engine spätne vypočíta prirážku a výsledok je jedna
 * operácia `modul.uprav` (jedno Späť).
 */
export function cielovaPrirazka(rozpocet: Rozpocet, modulKod: string, ciel: Ciel): VysledokCielovejPrirazky {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return { ok: false, chyba: `Modul „${modulKod}“ neexistuje.` }
  const vysledok = prirazkaPreCiel(m, ciel, { vymery: vyhodnotVymery(rozpocet.vymery) })
  if (!vysledok.ok) return { ok: false, chyba: vysledok.chyba.sprava }
  return { ok: true, operacie: upravModul(rozpocet, m.kod, { prirazka: vysledok.prirazka }), vysledok }
}

// ---------------------------------------------------------------------------------------------------------------
// Pridanie položky
// ---------------------------------------------------------------------------------------------------------------

/** Nová položka s predvolenými hodnotami: bez množstva, MJ a ceny, režim inherit, započítaná, mimo cenníka. */
export function novaPolozka(id: string, zmeny: Partial<Omit<NovaPolozka, 'id'>> = {}): NovaPolozka {
  return {
    id,
    predmet: '',
    mj: '',
    vykres: '',
    dodavatel: '',
    poznamka: '',
    internaPoznamka: '',
    mnozstvo: null,
    vazba: null,
    vazbaPrerusena: false,
    nakupMj: null,
    rezim: 'inherit',
    vlastnaPrirazka: null,
    pevnaCena: null,
    cennikovaCena: null,
    rabat: null,
    zapocitana: true,
    udaje: {},
    katalogPolozkaId: null,
    konfigKluc: null,
    ...zmeny,
  }
}

/**
 * Pridanie položky (ANALYZA R23, `addHydro`): predvolene na koniec sekcie, s `za` za danú položku (null = na začiatok).
 * Položku aj id pripraví volajúci (`novaPolozka`); kontrolu (duplicitné id, sekcia) robí `aplikujDavku`.
 */
export function pridajPolozku(
  modulKod: string,
  sekciaId: string,
  polozka: NovaPolozka,
  za?: string | null,
): Operacia[] {
  const op: Operacia = { typ: 'polozka.pridaj', modul: modulKod, sekciaId, polozka }
  return [za === undefined ? op : { ...op, za }]
}

// ---------------------------------------------------------------------------------------------------------------
// Termín, poznámky, splátky
// ---------------------------------------------------------------------------------------------------------------

/** Termín: režim (Dohodou / Dátumy), dátumy („“ = null) alebo voľný text. */
export function zmenTermin(rozpocet: Rozpocet, modulKod: string, zmena: Partial<Termin>): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return []
  const termin: Termin = { ...m.termin, ...zmena }
  if (termin.od === '') termin.od = null
  if (termin.do === '') termin.do = null
  return upravModul(rozpocet, m.kod, { termin })
}

/** Pridá poznámku modulu (predvolene prázdnu, na koniec). */
export function pridajPoznamku(rozpocet: Rozpocet, modulKod: string, text = '', index?: number): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return []
  const j = index === undefined ? m.poznamky.length : Math.max(0, Math.min(index, m.poznamky.length))
  return upravModul(rozpocet, m.kod, { poznamky: [...m.poznamky.slice(0, j), text, ...m.poznamky.slice(j)] })
}

/** Zmení text poznámky modulu (= zápis bunky `note:<index>`). */
export function upravPoznamku(rozpocet: Rozpocet, modulKod: string, index: number, text: string): Operacia[] {
  return zapisBunku(rozpocet, modulKod, `note:${index}`, text)
}

/** Odstráni poznámku modulu. */
export function odstranPoznamku(rozpocet: Rozpocet, modulKod: string, index: number): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m || indexZoznamu(String(index), m.poznamky.length) === null) return []
  return upravModul(rozpocet, m.kod, { poznamky: m.poznamky.filter((_, k) => k !== index) })
}

/** Zmení splátku: podiel v percentách (text z poľa, napr. „40“) a/alebo udalosť. */
export function upravSplatku(
  rozpocet: Rozpocet,
  modulKod: string,
  index: number,
  zmena: { podielPercenta?: string; udalost?: string },
): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m || indexZoznamu(String(index), m.platby.length) === null) return []
  const p = m.platby[index] as Platba
  const podiel = zmena.podielPercenta === undefined ? p.podiel : cisloPola(parseNum(zmena.podielPercenta), 'podiel', 100)
  if (podiel === null) return []
  const udalost = zmena.udalost === undefined ? p.udalost : zmena.udalost.trim().slice(0, DLZKA.udalost)
  return upravModul(rozpocet, m.kod, { platby: m.platby.map((x, k) => (k === index ? { podiel, udalost } : x)) })
}

/** Pridá splátku (predvolene 0 % s prázdnou udalosťou na koniec). */
export function pridajSplatku(rozpocet: Rozpocet, modulKod: string, platba: Platba = { podiel: '0', udalost: '' }, index?: number): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return []
  const j = index === undefined ? m.platby.length : Math.max(0, Math.min(index, m.platby.length))
  const nova = { podiel: kanonickeN(platba.podiel) as Cislo, udalost: platba.udalost }
  return upravModul(rozpocet, m.kod, { platby: [...m.platby.slice(0, j), nova, ...m.platby.slice(j)] })
}

/**
 * Pridá splátku na koniec s podielom, ktorý dopĺňa súčet do 100 % (pri plnom alebo vyššom súčte 0 %) – tlačidlo
 * „Pridať splátku“ v Platobných podmienkach.
 */
export function pridajSplatkuDoSuctu(rozpocet: Rozpocet, modulKod: string, udalost = ''): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m) return []
  const zvysok = m.platby.reduce((s, p) => s.minus(p.podiel), d('1'))
  return pridajSplatku(rozpocet, m.kod, { podiel: zvysok.gt(0) ? (zvysok.toFixed() as Cislo) : '0', udalost })
}

/** Odstráni splátku. */
export function odstranSplatku(rozpocet: Rozpocet, modulKod: string, index: number): Operacia[] {
  const m = modulRozpoctu(rozpocet, modulKod)
  if (!m || indexZoznamu(String(index), m.platby.length) === null) return []
  return upravModul(rozpocet, m.kod, { platby: m.platby.filter((_, k) => k !== index) })
}
