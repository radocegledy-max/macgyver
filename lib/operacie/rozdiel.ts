/**
 * Rozdiel dávky na zobrazenie pred Prijať / Zamietnuť (AI návrh, príkaz, plán sprievodcu): engine spočíta stav pred
 * a po a výsledok povie, čo sa zmení po poliach (stará → nová hodnota), ako sa zmenia vypočítané hodnoty položiek
 * a o koľko eur sa zmení predaj, náklad a zisk modulov a zákazky.
 */
import type { Cislo, MinimalnaPrirazka, Modul, Rozpocet, VysledokModulu, VysledokPolozky, VysledokZakazky } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { centy, d } from '@/lib/kalkulacia/desatinne'

import { aplikujDavku, rovnake } from './aplikuj'
import type { KlucEntity, TypEntity } from './entity'
import { dotknuteEntity, rozlozKluc } from './entity'
import type { ChybaOperacie, Operacia } from './typy'

export type ZmenaPola = { pole: string; stara: unknown; nova: unknown }

export type ZmenaEntity = {
  kluc: KlucEntity
  typ: TypEntity
  druh: 'pridana' | 'odstranena' | 'zmenena'
  /** kód modulu (pri položke, sekcii a module), inak null */
  modul: string | null
  /** predmet položky, názov sekcie / výmery / modulu, „Zákazka“ */
  nazov: string
  /** zmenené polia (pri pridanej a odstránenej entite prázdne) */
  polia: ZmenaPola[]
}

export type HodnotyPolozky = Pick<
  VysledokPolozky,
  'mnozstvo' | 'nakupMj' | 'predajMj' | 'nakup' | 'predaj' | 'zisk' | 'bezCeny' | 'vSucte'
>

/** Položka, ktorej sa zmenili vypočítané hodnoty (aj nepriamo – výmerou alebo prirážkou modulu). */
export type ZmenaPolozky = {
  id: string
  modul: string
  predmet: string
  /** null = položka pribudla */
  pred: HodnotyPolozky | null
  /** null = položka bola odstránená */
  po: HodnotyPolozky | null
  /** rozdiel riadku (nezaokrúhlený, chýbajúca hodnota = 0) */
  rozdiel: { nakup: Cislo; predaj: Cislo; zisk: Cislo }
}

/** Zaokrúhlené súčty (ako na obrazovke). */
export type SuctyRozdielu = { naklad: Cislo; predaj: Cislo; zisk: Cislo; prirazka: Cislo | null; marza: Cislo | null }

export type RozdielSuctov = {
  pred: SuctyRozdielu
  po: SuctyRozdielu
  /** po − pred zo zaokrúhlených súm, napr. predaj „106.42“ */
  rozdiel: { naklad: Cislo; predaj: Cislo; zisk: Cislo }
}

export type RozdielModulu = RozdielSuctov & {
  kod: string
  nazov: string
  prirazkaModulu: { pred: Cislo; po: Cislo }
  bezCeny: { pred: number; po: number }
  zapnuty: { pred: boolean; po: boolean }
  sDph: { pred: Cislo; po: Cislo }
}

export type RozdielDavky = {
  entity: ZmenaEntity[]
  polozky: ZmenaPolozky[]
  /** moduly, ktorým sa zmenili súčty alebo niektorá ich entita */
  moduly: RozdielModulu[]
  zakazka: RozdielSuctov & { dph: { pred: Cislo; po: Cislo }; sDph: { pred: Cislo; po: Cislo } }
}

export type MoznostiRozdielu = {
  minimalnaPrirazka?: MinimalnaPrirazka
  /** výpočet zákazky (obchod podá svoj zapamätaný); predvolene `vypocitajZakazku` */
  vypocitaj?: (rozpocet: Rozpocet) => VysledokZakazky
}

export type VysledokRozdielu =
  | { ok: true; rozdiel: RozdielDavky; rozpocet: Rozpocet; inverzne: Operacia[] }
  | { ok: false; chyba: ChybaOperacie }

// ---------------------------------------------------------------------------------------------------------------

type Index = {
  polozky: Map<string, { modul: Modul; entita: object; nazov: string }>
  sekcie: Map<string, { modul: Modul; entita: object; nazov: string }>
  vymery: Map<string, { entita: object; nazov: string }>
  moduly: Map<string, Modul>
}

function indexuj(r: Rozpocet): Index {
  const polozky: Index['polozky'] = new Map()
  const sekcie: Index['sekcie'] = new Map()
  for (const m of r.moduly) {
    for (const p of m.polozky) polozky.set(p.id, { modul: m, entita: p, nazov: p.predmet })
    for (const s of m.sekcie) sekcie.set(s.id, { modul: m, entita: s, nazov: s.nazov })
  }
  return {
    polozky,
    sekcie,
    vymery: new Map(r.vymery.map((v) => [v.kod, { entita: v, nazov: v.nazov }])),
    moduly: new Map(r.moduly.map((m) => [m.kod, m])),
  }
}

const POLIA_MODULU = ['prirazka', 'zapnuty', 'poznamky', 'termin', 'platby'] as const
const POLIA_ROZPOCTU = ['sadzbaDph', 'prenesenieDanovejPovinnosti'] as const

type Najdena = { modul: string | null; entita: Record<string, unknown>; nazov: string } | null

function najdi(ix: Index, r: Rozpocet, typ: TypEntity, id: string): Najdena {
  if (typ === 'rozpocet') {
    const entita = Object.fromEntries(POLIA_ROZPOCTU.map((k) => [k, r[k]]))
    return { modul: null, entita, nazov: 'Zákazka' }
  }
  if (typ === 'modul') {
    // operácie moduly nepridávajú ani neodoberajú
    const m = ix.moduly.get(id) as Modul
    return { modul: m.kod, entita: Object.fromEntries(POLIA_MODULU.map((k) => [k, m[k]])), nazov: m.nazov }
  }
  if (typ === 'vymera') {
    const v = ix.vymery.get(id)
    return v ? { modul: null, entita: v.entita as Record<string, unknown>, nazov: v.nazov } : null
  }
  const x = (typ === 'polozka' ? ix.polozky : ix.sekcie).get(id)
  return x ? { modul: x.modul.kod, entita: x.entita as Record<string, unknown>, nazov: x.nazov } : null
}

function zmenyEntit(pred: Rozpocet, po: Rozpocet, kluce: KlucEntity[]): ZmenaEntity[] {
  const ixPred = indexuj(pred)
  const ixPo = indexuj(po)
  const out: ZmenaEntity[] = []
  for (const kluc of kluce) {
    const { typ, id } = rozlozKluc(kluc)
    const a = najdi(ixPred, pred, typ, id)
    const b = najdi(ixPo, po, typ, id)
    if (!a && !b) continue
    if (!a || !b) {
      const x = (a ?? b) as NonNullable<Najdena>
      out.push({ kluc, typ, druh: a ? 'odstranena' : 'pridana', modul: x.modul, nazov: x.nazov, polia: [] })
      continue
    }
    const polia = Object.keys(b.entita)
      .filter((pole) => !rovnake(a.entita[pole], b.entita[pole]))
      .map((pole) => ({ pole, stara: a.entita[pole], nova: b.entita[pole] }))
    if (polia.length > 0) out.push({ kluc, typ, druh: 'zmenena', modul: b.modul, nazov: b.nazov, polia })
  }
  return out
}

function hodnoty(v: VysledokPolozky): HodnotyPolozky {
  const { mnozstvo, nakupMj, predajMj, nakup, predaj, zisk, bezCeny, vSucte } = v
  return { mnozstvo, nakupMj, predajMj, nakup, predaj, zisk, bezCeny, vSucte }
}

const rozdielN = (a: Cislo | null | undefined, b: Cislo | null | undefined): Cislo =>
  d(b ?? '0')
    .minus(d(a ?? '0'))
    .toFixed()

function zmenyPoloziek(pred: VysledokZakazky, po: VysledokZakazky, rPred: Rozpocet, rPo: Rozpocet): ZmenaPolozky[] {
  const predmety = new Map<string, string>()
  for (const r of [rPred, rPo]) for (const m of r.moduly) for (const p of m.polozky) predmety.set(p.id, p.predmet)
  const out: ZmenaPolozky[] = []
  // operácie moduly nepridávajú ani neodoberajú – oba výsledky majú tie isté moduly
  for (const kod of po.poradieModulov) {
    const a = pred.moduly[kod] as VysledokModulu
    const b = po.moduly[kod] as VysledokModulu
    if (a === b) continue
    const ids = [...new Set([...a.poradiePoloziek, ...b.poradiePoloziek])]
    for (const id of ids) {
      const x = a.polozky[id]
      const y = b.polozky[id]
      const hx = x ? hodnoty(x) : null
      const hy = y ? hodnoty(y) : null
      if (rovnake(hx, hy)) continue
      out.push({
        id,
        modul: kod,
        predmet: predmety.get(id) as string,
        pred: hx,
        po: hy,
        rozdiel: { nakup: rozdielN(hx?.nakup, hy?.nakup), predaj: rozdielN(hx?.predaj, hy?.predaj), zisk: rozdielN(hx?.zisk, hy?.zisk) },
      })
    }
  }
  return out
}

type ZdrojSuctov = Pick<VysledokModulu, 'naklad' | 'predaj' | 'zisk' | 'prirazka' | 'marza'>

function sucty(v: ZdrojSuctov): SuctyRozdielu {
  return {
    naklad: v.naklad.zaokruhlene,
    predaj: v.predaj.zaokruhlene,
    zisk: v.zisk.zaokruhlene,
    prirazka: v.prirazka,
    marza: v.marza,
  }
}

function rozdielSuctov(a: ZdrojSuctov, b: ZdrojSuctov): RozdielSuctov {
  const pred = sucty(a)
  const po = sucty(b)
  const r = (x: Cislo, y: Cislo) => centy(d(y).minus(d(x)))
  return { pred, po, rozdiel: { naklad: r(pred.naklad, po.naklad), predaj: r(pred.predaj, po.predaj), zisk: r(pred.zisk, po.zisk) } }
}

function rozdielyModulov(
  pred: VysledokZakazky,
  po: VysledokZakazky,
  rPo: Rozpocet,
  entity: ZmenaEntity[],
  polozky: ZmenaPolozky[],
): RozdielModulu[] {
  const dotknute = new Set([...entity.map((e) => e.modul), ...polozky.map((p) => p.modul)])
  const out: RozdielModulu[] = []
  for (const m of rPo.moduly) {
    const a = pred.moduly[m.kod] as VysledokModulu
    const b = po.moduly[m.kod] as VysledokModulu
    const zmena =
      dotknute.has(m.kod) ||
      a.naklad.presne !== b.naklad.presne ||
      a.predaj.presne !== b.predaj.presne ||
      a.zapnuty !== b.zapnuty ||
      a.dph.sDph !== b.dph.sDph
    if (!zmena) continue
    out.push({
      kod: m.kod,
      nazov: m.nazov,
      ...rozdielSuctov(a, b),
      prirazkaModulu: { pred: a.prirazkaModulu, po: b.prirazkaModulu },
      bezCeny: { pred: a.bezCeny, po: b.bezCeny },
      zapnuty: { pred: a.zapnuty, po: b.zapnuty },
      sDph: { pred: a.dph.sDph, po: b.dph.sDph },
    })
  }
  return out
}

/**
 * Spočíta rozdiel, ktorý by dávka urobila (nič neuloží). Chybná dávka vráti chybu ako `aplikujDavku`.
 */
export function rozdielDavky(rozpocet: Rozpocet, operacie: readonly Operacia[], moznosti: MoznostiRozdielu = {}): VysledokRozdielu {
  const v = aplikujDavku(rozpocet, operacie)
  if (!v.ok) return v
  const vypocitaj = moznosti.vypocitaj ?? ((r: Rozpocet) => vypocitajZakazku(r, { minimalnaPrirazka: moznosti.minimalnaPrirazka ?? null }))
  const pred = vypocitaj(rozpocet)
  const po = v.rozpocet === rozpocet ? pred : vypocitaj(v.rozpocet)
  const entity = zmenyEntit(rozpocet, v.rozpocet, dotknuteEntity(operacie))
  const polozky = zmenyPoloziek(pred, po, rozpocet, v.rozpocet)
  return {
    ok: true,
    rozpocet: v.rozpocet,
    inverzne: v.inverzne,
    rozdiel: {
      entity,
      polozky,
      moduly: rozdielyModulov(pred, po, v.rozpocet, entity, polozky),
      zakazka: {
        ...rozdielSuctov(pred, po),
        dph: { pred: pred.dph.dph, po: po.dph.dph },
        sDph: { pred: pred.dph.sDph, po: po.dph.sDph },
      },
    },
  }
}
