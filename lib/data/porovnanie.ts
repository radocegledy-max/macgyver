/**
 * Porovnanie dvoch verzií rozpočtu – čistá funkcia nad dvoma `Rozpocet` (bez DB, beží aj v klientovi a v AI).
 *
 * Položky a sekcie sa párujú podľa id. Verzie z databázy na porovnanie načítava `nacitajNaPorovnanie`
 * (lib/data/verzie.ts) s id = stabilný `kluc`, ktorý kópia verzie zachová; moduly a výmery sa párujú podľa kódu.
 * Sumy počíta engine (lib/kalkulacia), rozdiel = nová − stará.
 */
import type { Cislo, Modul, Polozka, Rozpocet, Sekcia, VysledokZakazky, Vymera } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { centy, d } from '@/lib/kalkulacia/desatinne'

export type ZmenaPola = { pole: string; stara: unknown; nova: unknown }

export type RozdielSumy = { stara: Cislo; nova: Cislo; rozdiel: Cislo }

export type PolozkaPorovnania = {
  id: string
  modul: string
  predmet: string
  mj: string
  /** predaj riadku bez DPH (zaokrúhlený na centy); null = bez ceny alebo množstva */
  predaj: Cislo | null
  naklad: Cislo | null
}

export type ZmenenaPolozka = {
  id: string
  modul: string
  predmet: string
  /** zmenené vstupné polia (`udaje.<kľúč>` pre voľné údaje, `sekcia` = názov sekcie) */
  zmeny: ZmenaPola[]
  predaj: { stara: Cislo | null; nova: Cislo | null }
  naklad: { stara: Cislo | null; nova: Cislo | null }
}

export type PorovnanieModulu = {
  kod: string
  nazov: string
  /** zmenené polia modulu (prirážka, zapnutie, poznámky, termín, platby) */
  zmeny: ZmenaPola[]
  naklad: RozdielSumy
  predaj: RozdielSumy
  zisk: RozdielSumy
  pridane: number
  odobrate: number
  zmenene: number
}

export type PorovnanieVerzii = {
  polozky: {
    pridane: PolozkaPorovnania[]
    odobrate: PolozkaPorovnania[]
    zmenene: ZmenenaPolozka[]
    /** vstupy sa nezmenili, ale zmenil sa výpočet riadku (výmera, prirážka modulu) */
    prepocitane: ZmenenaPolozka[]
  }
  sekcie: {
    pridane: { id: string; modul: string; nazov: string }[]
    odobrate: { id: string; modul: string; nazov: string }[]
    premenovane: { id: string; modul: string; stara: string; nova: string }[]
  }
  vymery: {
    pridane: Vymera[]
    odobrate: Vymera[]
    zmenene: { kod: string; nazov: string; zmeny: ZmenaPola[]; hodnota: { stara: Cislo | null; nova: Cislo | null } }[]
  }
  moduly: PorovnanieModulu[]
  zakazka: {
    zmeny: ZmenaPola[]
    /** firma verzie je platiteľ DPH (kolo k10) – obe nie = súčty bez DPH (jedna suma „Spolu“) */
    platitelDph: { stara: boolean; nova: boolean }
    naklad: RozdielSumy
    bezDph: RozdielSumy
    dph: RozdielSumy
    sDph: RozdielSumy
    zisk: RozdielSumy
  }
  /** nič sa nezmenilo (vstupy ani sumy) */
  bezZmien: boolean
}

const POLIA_POLOZKY = [
  'predmet',
  'mj',
  'vykres',
  'dodavatel',
  'poznamka',
  'internaPoznamka',
  'mnozstvo',
  'vazba',
  'vazbaPrerusena',
  'nakupMj',
  'rezim',
  'vlastnaPrirazka',
  'pevnaCena',
  'cennikovaCena',
  'rabat',
  'zapocitana',
  'poradie',
] as const satisfies readonly (keyof Polozka)[]

const CISELNE = new Set<string>(['mnozstvo', 'nakupMj', 'vlastnaPrirazka', 'pevnaCena', 'cennikovaCena', 'rabat', 'prirazka', 'hodnota', 'sadzbaDph'])

function rovnake(pole: string, a: unknown, b: unknown): boolean {
  if (CISELNE.has(pole) && typeof a === 'string' && typeof b === 'string') return d(a).eq(d(b))
  if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b)
  return a === b
}

function rozdiel(stara: Cislo, nova: Cislo): RozdielSumy {
  return { stara, nova, rozdiel: centy(d(nova).minus(d(stara))) }
}

function zmenyPoli<T extends object>(stary: T, novy: T, polia: readonly (keyof T & string)[]): ZmenaPola[] {
  return polia
    .filter((p) => !rovnake(p, stary[p], novy[p]))
    .map((p) => ({ pole: p, stara: stary[p], nova: novy[p] }))
}

function zmenyUdajov(a: Record<string, string>, b: Record<string, string>): ZmenaPola[] {
  const kluce = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
  return kluce
    .filter((k) => (a[k] ?? '') !== (b[k] ?? ''))
    .map((k) => ({ pole: `udaje.${k}`, stara: a[k] ?? null, nova: b[k] ?? null }))
}

type Indexovane = { polozka: Polozka; modul: Modul; sekcie: Map<string, Sekcia> }

function indexPoloziek(r: Rozpocet): Map<string, Indexovane> {
  const mapa = new Map<string, Indexovane>()
  for (const m of r.moduly) {
    const sekcie = new Map(m.sekcie.map((s) => [s.id, s]))
    for (const p of m.polozky) mapa.set(p.id, { polozka: p, modul: m, sekcie })
  }
  return mapa
}

/** Predaj a náklad riadku zaokrúhlené na centy (null = bez ceny alebo množstva). */
function sumyRiadku(v: VysledokZakazky, modul: string, id: string): { predaj: Cislo | null; naklad: Cislo | null } {
  const r = v.moduly[modul]?.polozky[id]
  const naCenty = (x: Cislo | null | undefined) => (x === null || x === undefined ? null : centy(d(x)))
  return { predaj: naCenty(r?.predaj), naklad: naCenty(r?.nakup) }
}

/**
 * Porovná dve verzie rozpočtu (`stara` → `nova`). `platitelDph` = firma verzie je platiteľ DPH (kolo k10; odoslaná
 * podľa snímky, rozpracovaná podľa firmy zákazky) – predvolene obe áno.
 */
export function porovnajRozpocty(stara: Rozpocet, nova: Rozpocet, platitelDph: { stara: boolean; nova: boolean } = { stara: true, nova: true }): PorovnanieVerzii {
  const vStara = vypocitajZakazku(stara, { platitelDph: platitelDph.stara })
  const vNova = vypocitajZakazku(nova, { platitelDph: platitelDph.nova })
  const ps = indexPoloziek(stara)
  const pn = indexPoloziek(nova)

  const popis = (x: Indexovane, v: VysledokZakazky): PolozkaPorovnania => ({
    id: x.polozka.id,
    modul: x.modul.kod,
    predmet: x.polozka.predmet,
    mj: x.polozka.mj,
    ...sumyRiadku(v, x.modul.kod, x.polozka.id),
  })

  const pridane = [...pn.values()].filter((x) => !ps.has(x.polozka.id)).map((x) => popis(x, vNova))
  const odobrate = [...ps.values()].filter((x) => !pn.has(x.polozka.id)).map((x) => popis(x, vStara))
  const zmenene: ZmenenaPolozka[] = []
  const prepocitane: ZmenenaPolozka[] = []
  for (const [id, n] of pn) {
    const s = ps.get(id)
    if (!s) continue
    const zmeny = [...zmenyPoli(s.polozka, n.polozka, POLIA_POLOZKY), ...zmenyUdajov(s.polozka.udaje, n.polozka.udaje)]
    if (s.modul.kod !== n.modul.kod) zmeny.unshift({ pole: 'modul', stara: s.modul.kod, nova: n.modul.kod })
    if (s.polozka.sekciaId !== n.polozka.sekciaId) {
      zmeny.unshift({
        pole: 'sekcia',
        stara: s.sekcie.get(s.polozka.sekciaId)?.nazov ?? null,
        nova: n.sekcie.get(n.polozka.sekciaId)?.nazov ?? null,
      })
    }
    const a = sumyRiadku(vStara, s.modul.kod, id)
    const b = sumyRiadku(vNova, n.modul.kod, id)
    const zaznam: ZmenenaPolozka = {
      id,
      modul: n.modul.kod,
      predmet: n.polozka.predmet,
      zmeny,
      predaj: { stara: a.predaj, nova: b.predaj },
      naklad: { stara: a.naklad, nova: b.naklad },
    }
    if (zmeny.length > 0) zmenene.push(zaznam)
    else if (a.predaj !== b.predaj || a.naklad !== b.naklad) prepocitane.push(zaznam)
  }

  // sekcie
  const sekcie: PorovnanieVerzii['sekcie'] = { pridane: [], odobrate: [], premenovane: [] }
  const sekcieStare = new Map(stara.moduly.flatMap((m) => m.sekcie.map((s) => [s.id, { s, modul: m.kod }] as const)))
  const sekcieNove = new Map(nova.moduly.flatMap((m) => m.sekcie.map((s) => [s.id, { s, modul: m.kod }] as const)))
  for (const [id, n] of sekcieNove) {
    const s = sekcieStare.get(id)
    if (!s) sekcie.pridane.push({ id, modul: n.modul, nazov: n.s.nazov })
    else if (s.s.nazov !== n.s.nazov) sekcie.premenovane.push({ id, modul: n.modul, stara: s.s.nazov, nova: n.s.nazov })
  }
  for (const [id, s] of sekcieStare) if (!sekcieNove.has(id)) sekcie.odobrate.push({ id, modul: s.modul, nazov: s.s.nazov })

  // výmery
  const vymeryStare = new Map(stara.vymery.map((v) => [v.kod, v]))
  const vymeryNove = new Map(nova.vymery.map((v) => [v.kod, v]))
  const vymery: PorovnanieVerzii['vymery'] = {
    pridane: nova.vymery.filter((v) => !vymeryStare.has(v.kod)),
    odobrate: stara.vymery.filter((v) => !vymeryNove.has(v.kod)),
    zmenene: [],
  }
  for (const n of nova.vymery) {
    const s = vymeryStare.get(n.kod)
    if (!s) continue
    const zmeny = zmenyPoli(s, n, ['nazov', 'mj', 'hodnota', 'vyraz'])
    const hodnota = { stara: vStara.vymery.hodnoty[n.kod] ?? null, nova: vNova.vymery.hodnoty[n.kod] ?? null }
    const inaHodnota = !rovnake('hodnota', hodnota.stara, hodnota.nova)
    if (zmeny.length > 0 || inaHodnota) vymery.zmenene.push({ kod: n.kod, nazov: n.nazov, zmeny, hodnota })
  }

  // moduly (aj modul, ktorý je iba v jednej verzii – sumy 0)
  const kody = [...new Set([...stara.moduly.map((m) => m.kod), ...nova.moduly.map((m) => m.kod)])]
  const modulStary = new Map(stara.moduly.map((m) => [m.kod, m]))
  const modulNovy = new Map(nova.moduly.map((m) => [m.kod, m]))
  const pocet = (zoznam: { modul: string }[], kod: string) => zoznam.filter((x) => x.modul === kod).length
  const poradieModulu = (kod: string) => (modulNovy.get(kod) ?? modulStary.get(kod))?.poradie ?? 0
  const moduly: PorovnanieModulu[] = kody
    .map((kod) => {
      const ms = modulStary.get(kod)
      const mn = modulNovy.get(kod)
      const rs = vStara.moduly[kod]
      const rn = vNova.moduly[kod]
      const sumy = (r: typeof rs, k: 'naklad' | 'predaj' | 'zisk') => (r && r.zapnuty ? r[k].zaokruhlene : '0.00')
      return {
        kod,
        nazov: (mn ?? ms)?.nazov ?? kod,
        zmeny: ms && mn ? zmenyPoli(ms, mn, ['nazov', 'zapnuty', 'prirazka', 'poznamky', 'termin', 'platby']) : [],
        naklad: rozdiel(sumy(rs, 'naklad'), sumy(rn, 'naklad')),
        predaj: rozdiel(sumy(rs, 'predaj'), sumy(rn, 'predaj')),
        zisk: rozdiel(sumy(rs, 'zisk'), sumy(rn, 'zisk')),
        pridane: pocet(pridane, kod),
        odobrate: pocet(odobrate, kod),
        zmenene: pocet(zmenene, kod),
      }
    })
    .sort((a, b) => poradieModulu(a.kod) - poradieModulu(b.kod))

  const zakazka: PorovnanieVerzii['zakazka'] = {
    zmeny: zmenyPoli(stara, nova, ['sadzbaDph', 'prenesenieDanovejPovinnosti']),
    platitelDph: { stara: vStara.platitelDph, nova: vNova.platitelDph },
    naklad: rozdiel(vStara.naklad.zaokruhlene, vNova.naklad.zaokruhlene),
    bezDph: rozdiel(vStara.dph.zaklad, vNova.dph.zaklad),
    dph: rozdiel(vStara.dph.dph, vNova.dph.dph),
    sDph: rozdiel(vStara.dph.sDph, vNova.dph.sDph),
    zisk: rozdiel(vStara.zisk.zaokruhlene, vNova.zisk.zaokruhlene),
  }

  const bezZmien =
    pridane.length === 0 &&
    odobrate.length === 0 &&
    zmenene.length === 0 &&
    prepocitane.length === 0 &&
    sekcie.pridane.length + sekcie.odobrate.length + sekcie.premenovane.length === 0 &&
    vymery.pridane.length + vymery.odobrate.length + vymery.zmenene.length === 0 &&
    moduly.every((m) => m.zmeny.length === 0 && d(m.predaj.rozdiel).isZero() && d(m.naklad.rozdiel).isZero()) &&
    zakazka.zmeny.length === 0

  return { polozky: { pridane, odobrate, zmenene, prepocitane }, sekcie, vymery, moduly, zakazka, bezZmien }
}
