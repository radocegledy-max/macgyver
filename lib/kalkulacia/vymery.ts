/**
 * Výmery zákazky: bezpečný parser a vyhodnotenie výrazov nad kódmi výmer (ANALYZA R10, R11).
 *
 * Gramatika (bez `eval` a `Function`):
 *   výraz    = súčin (('+' | '-') súčin)*
 *   súčin    = činiteľ (('*' | '/') činiteľ)*
 *   činiteľ  = '-' činiteľ | číslo | kód | '(' výraz ')'
 *   číslo    = číslice, voliteľne desatinná čiarka alebo bodka a číslice („2,5“ aj „2.5“)
 *   kód      = [a-z_][a-z0-9_]*
 * Operátory: + a − (aj „-“), × (aj „*“), /. Medzery (aj pevné) sa ignorujú.
 *
 * Hodnoty sa počítajú v decimal.js bez zaokrúhľovania (výmera je množstvo, nie suma).
 */
import type { Desatinne } from './desatinne'
import { cislo, d, D } from './desatinne'
import type { ChybaVyrazu, Cislo, TokenVyrazu, VyhodnoteneVymery, Vymera, VysledokVymery } from './typy'

type Operator = '+' | '-' | '*' | '/'

const OPERATORY: Record<string, Operator> = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', '/': '/' }

const RE_CISLO = /^\d+(?:[.,]\d+)?$/
const RE_KOD = /^[a-z_][a-z0-9_]*$/
const RE_BEH_CISLA = /[0-9.,]+/y
const RE_BEH_SLOVA = /[\p{L}\p{N}_]+/uy

function chyba(
  kod: ChybaVyrazu['kod'],
  sprava: string,
  pozicia: number | null,
  dlzka: number,
  doplnok?: Pick<ChybaVyrazu, 'vymera' | 'cesta'>,
): ChybaVyrazu {
  return { kod, sprava, pozicia, dlzka, ...doplnok }
}

/** Úsek textu od pozície `od`, ktorý zodpovedá lepkavému regulárnemu výrazu (vždy aspoň 1 znak). */
function beh(re: RegExp, text: string, od: number): string {
  re.lastIndex = od
  return (re.exec(text) as RegExpExecArray)[0]
}

// ---------------------------------------------------------------------------------------------------------------
// Tokenizácia
// ---------------------------------------------------------------------------------------------------------------

export type VysledokTokenizacie = { tokeny: TokenVyrazu[]; chyba: ChybaVyrazu | null }

/** Rozloží výraz na tokeny (čísla, kódy výmer, operátory, zátvorky) s pozíciami – UI z nich kreslí čipy. */
export function tokenizujVyraz(text: string): VysledokTokenizacie {
  const tokeny: TokenVyrazu[] = []
  let i = 0
  while (i < text.length) {
    const z = text.charAt(i)
    const op = OPERATORY[z]
    if (/\s/.test(z)) {
      i++
    } else if (op) {
      tokeny.push({ typ: 'operator', znak: op, text: z, od: i, do: i + 1 })
      i++
    } else if (z === '(' || z === ')') {
      tokeny.push({ typ: 'zatvorka', znak: z, od: i, do: i + 1 })
      i++
    } else if (/[0-9.,]/.test(z)) {
      const t = beh(RE_BEH_CISLA, text, i)
      if (!RE_CISLO.test(t)) return { tokeny, chyba: chyba('syntax', `Neplatné číslo „${t}“.`, i, t.length) }
      tokeny.push({ typ: 'cislo', text: t, hodnota: cislo(d(t.replace(',', '.'))), od: i, do: i + t.length })
      i += t.length
    } else if (/[\p{L}_]/u.test(z)) {
      const t = beh(RE_BEH_SLOVA, text, i)
      if (!RE_KOD.test(t)) {
        const sprava = `Neplatný kód výmery „${t}“ – kód smie obsahovať iba malé písmená bez diakritiky, číslice a podčiarkovník.`
        return { tokeny, chyba: chyba('syntax', sprava, i, t.length) }
      }
      tokeny.push({ typ: 'vymera', kod: t, od: i, do: i + t.length })
      i += t.length
    } else {
      return { tokeny, chyba: chyba('syntax', `Neočakávaný znak „${z}“.`, i, 1) }
    }
  }
  return { tokeny, chyba: null }
}

/** Kódy výmer, ktoré výraz používa (v poradí prvého výskytu, bez opakovania; aj pri neskoršej chybe). */
export function zavislostiVyrazu(text: string): string[] {
  const kody: string[] = []
  for (const t of tokenizujVyraz(text).tokeny) {
    if (t.typ === 'vymera' && !kody.includes(t.kod)) kody.push(t.kod)
  }
  return kody
}

// ---------------------------------------------------------------------------------------------------------------
// Syntaktická analýza
// ---------------------------------------------------------------------------------------------------------------

export type UzolVyrazu =
  | { typ: 'cislo'; hodnota: Cislo; od: number; do: number }
  | { typ: 'vymera'; kod: string; od: number; do: number }
  | { typ: 'zaporne'; operand: UzolVyrazu; od: number }
  | { typ: 'binarny'; op: Operator; lavy: UzolVyrazu; pravy: UzolVyrazu; od: number }

export type VysledokRozboru =
  | { ok: true; strom: UzolVyrazu; zavislosti: string[] }
  | { ok: false; chyba: ChybaVyrazu; zavislosti: string[] }

class ChybaRozboru extends Error {
  constructor(readonly chyba: ChybaVyrazu) {
    super(chyba.sprava)
  }
}

/** Rozoberie výraz na strom. Chyba má slovenskú hlášku a pozíciu. */
export function rozoberVyraz(text: string): VysledokRozboru {
  const { tokeny, chyba: chybaTokenu } = tokenizujVyraz(text)
  const zavislosti = zavislostiVyrazu(text)
  if (chybaTokenu) return { ok: false, chyba: chybaTokenu, zavislosti }
  if (tokeny.length === 0) return { ok: false, chyba: chyba('prazdny', 'Výraz je prázdny.', null, 0), zavislosti }

  const usek = (t: TokenVyrazu) => text.slice(t.od, t.do)
  const zlyhaj = (sprava: string, t: TokenVyrazu): never => {
    throw new ChybaRozboru(chyba('syntax', sprava, t.od, t.do - t.od))
  }
  let i = 0

  const binarne = (dalsi: () => UzolVyrazu, ops: Operator[]): UzolVyrazu => {
    let lavy = dalsi()
    for (let t = tokeny[i]; t?.typ === 'operator' && ops.includes(t.znak); t = tokeny[i]) {
      i++
      lavy = { typ: 'binarny', op: t.znak, lavy, pravy: dalsi(), od: t.od }
    }
    return lavy
  }
  const vyraz = (): UzolVyrazu => binarne(sucin, ['+', '-'])
  const sucin = (): UzolVyrazu => binarne(cinitel, ['*', '/'])

  const cinitel = (): UzolVyrazu => {
    const t = tokeny[i]
    if (!t) {
      // koniec výrazu tam, kde sa čaká číslo (i > 0, prázdny výraz je vybavený vyššie)
      const pred = tokeny[i - 1] as TokenVyrazu
      return zlyhaj(`Za „${usek(pred)}“ chýba číslo alebo výmera.`, pred)
    }
    i++
    if (t.typ === 'cislo') return { typ: 'cislo', hodnota: t.hodnota, od: t.od, do: t.do }
    if (t.typ === 'vymera') return { typ: 'vymera', kod: t.kod, od: t.od, do: t.do }
    if (t.typ === 'operator') {
      if (t.znak === '-') return { typ: 'zaporne', operand: cinitel(), od: t.od }
      return zlyhaj(`Pred operátorom „${t.text}“ chýba číslo alebo výmera.`, t)
    }
    if (t.znak === ')') {
      const pred = tokeny[i - 2]
      const prazdne = pred?.typ === 'zatvorka' && pred.znak === '('
      return zlyhaj(prazdne ? 'Zátvorky sú prázdne.' : 'Pred pravou zátvorkou „)“ chýba číslo alebo výmera.', t)
    }
    const vnutro = vyraz()
    const z = tokeny[i]
    if (z?.typ !== 'zatvorka' || z.znak !== ')') return zlyhaj('Chýba pravá zátvorka „)“.', t)
    i++
    return vnutro
  }

  try {
    const strom = vyraz()
    const zvysok = tokeny[i]
    if (zvysok) {
      if (zvysok.typ === 'zatvorka' && zvysok.znak === ')') zlyhaj('Nadbytočná pravá zátvorka „)“.', zvysok)
      zlyhaj(`Medzi „${usek(tokeny[i - 1] as TokenVyrazu)}“ a „${usek(zvysok)}“ chýba operátor.`, zvysok)
    }
    return { ok: true, strom, zavislosti }
  } catch (e) {
    // parser hádže iba ChybaRozboru
    return { ok: false, chyba: (e as ChybaRozboru).chyba, zavislosti }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Vyhodnotenie
// ---------------------------------------------------------------------------------------------------------------

type Hladaj = (kod: string, uzol: { od: number; do: number }) => Desatinne | ChybaVyrazu

function jeChyba(v: Desatinne | ChybaVyrazu): v is ChybaVyrazu {
  return !D.isDecimal(v)
}

function vyhodnotStrom(u: UzolVyrazu, hladaj: Hladaj): Desatinne | ChybaVyrazu {
  switch (u.typ) {
    case 'cislo':
      return d(u.hodnota)
    case 'vymera':
      return hladaj(u.kod, u)
    case 'zaporne': {
      const v = vyhodnotStrom(u.operand, hladaj)
      return jeChyba(v) ? v : v.neg()
    }
    case 'binarny': {
      const a = vyhodnotStrom(u.lavy, hladaj)
      if (jeChyba(a)) return a
      const b = vyhodnotStrom(u.pravy, hladaj)
      if (jeChyba(b)) return b
      if (u.op === '+') return a.plus(b)
      if (u.op === '-') return a.minus(b)
      if (u.op === '*') return a.times(b)
      if (b.isZero()) return chyba('delenieNulou', 'Delenie nulou.', u.od, 1)
      return a.div(b)
    }
  }
}

export type VysledokVyrazu = { ok: true; hodnota: Cislo } | { ok: false; chyba: ChybaVyrazu }

/**
 * Vyhodnotí jeden výraz nad danými hodnotami výmer (napr. náhľad pri písaní výrazu).
 * Kód, ktorý v `hodnoty` nie je → „neznáma výmera“; hodnota null → „bez hodnoty“.
 */
export function vyhodnotVyraz(text: string, hodnoty: Record<string, Cislo | null>): VysledokVyrazu {
  const r = rozoberVyraz(text)
  if (!r.ok) return r
  const v = vyhodnotStrom(r.strom, (kod, u) => {
    if (!Object.hasOwn(hodnoty, kod)) {
      return chyba('neznamaVymera', `Neznáma výmera „${kod}“.`, u.od, u.do - u.od, { vymera: kod })
    }
    const h = hodnoty[kod] as Cislo | null
    if (h === null) return chyba('bezHodnoty', `Výmera „${kod}“ nemá zadanú hodnotu.`, u.od, u.do - u.od, { vymera: kod })
    return d(h)
  })
  return jeChyba(v) ? { ok: false, chyba: v } : { ok: true, hodnota: cislo(v) }
}

/**
 * Vyhodnotí všetky výmery zákazky: zadané hodnoty, odvodené výrazy, závislosti medzi odvodenými výmerami,
 * cykly, neznáme výmery, výmery bez hodnoty a chyby výrazov.
 */
export function vyhodnotVymery(vymery: Vymera[]): VyhodnoteneVymery {
  const podlaKodu = new Map(vymery.map((v) => [v.kod, v]))
  const vysledky = new Map<string, VysledokVymery>()
  const zasobnik: string[] = []
  const nazov = (kod: string) => (podlaKodu.get(kod) as Vymera).nazov

  const vyhodnot = (v: Vymera): VysledokVymery => {
    const hotovy = vysledky.get(v.kod)
    if (hotovy) return hotovy
    let vysledok: VysledokVymery
    if (v.vyraz === null) {
      vysledok = { kod: v.kod, odvodena: false, hodnota: v.hodnota === null ? null : cislo(d(v.hodnota)), zavislosti: [], chyba: null }
    } else {
      const r = rozoberVyraz(v.vyraz)
      if (r.ok) {
        zasobnik.push(v.kod)
        const hodnota = vyhodnotStrom(r.strom, (kod, u) => {
          const dlzka = u.do - u.od
          const zavisla = podlaKodu.get(kod)
          if (!zavisla) return chyba('neznamaVymera', `Neznáma výmera „${kod}“.`, u.od, dlzka, { vymera: kod })
          const index = zasobnik.indexOf(kod)
          if (index >= 0) {
            const cesta = [...zasobnik.slice(index), kod]
            return chyba('cyklus', `Cyklická závislosť: ${cesta.map(nazov).join(' → ')}.`, u.od, dlzka, { vymera: kod, cesta })
          }
          const z = vyhodnot(zavisla)
          if (z.chyba) {
            if (z.chyba.kod === 'cyklus' && (z.chyba.cesta as string[]).includes(v.kod)) {
              return { ...z.chyba, pozicia: u.od, dlzka, vymera: kod }
            }
            return chyba('chybaZavislosti', `Výmera „${zavisla.nazov}“ sa nedá vyhodnotiť.`, u.od, dlzka, { vymera: kod })
          }
          if (z.hodnota === null) {
            return chyba('bezHodnoty', `Výmera „${zavisla.nazov}“ nemá zadanú hodnotu.`, u.od, dlzka, { vymera: kod })
          }
          return d(z.hodnota)
        })
        zasobnik.pop()
        vysledok = jeChyba(hodnota)
          ? { kod: v.kod, odvodena: true, hodnota: null, zavislosti: r.zavislosti, chyba: hodnota }
          : { kod: v.kod, odvodena: true, hodnota: cislo(hodnota), zavislosti: r.zavislosti, chyba: null }
      } else {
        vysledok = { kod: v.kod, odvodena: true, hodnota: null, zavislosti: r.zavislosti, chyba: r.chyba }
      }
    }
    vysledky.set(v.kod, vysledok)
    return vysledok
  }

  const hodnoty: Record<string, Cislo | null> = {}
  const vsetky: Record<string, VysledokVymery> = {}
  const chyby: VyhodnoteneVymery['chyby'] = []
  for (const v of [...vymery].sort((a, b) => a.poradie - b.poradie)) {
    const r = vyhodnot(v)
    hodnoty[v.kod] = r.hodnota
    vsetky[v.kod] = r
    if (r.chyba) chyby.push({ kod: v.kod, chyba: r.chyba })
  }
  return { hodnoty, vymery: vsetky, chyby }
}

/** Závisí výmera `kod` (priamo alebo cez odvodené výmery) od výmery `zdroj`? Napr. malba_biela od steny. */
export function zavisiOd(vyhodnotene: VyhodnoteneVymery, kod: string, zdroj: string): boolean {
  const navstivene = new Set<string>()
  const hladaj = (k: string): boolean => {
    if (k === zdroj) return true
    if (navstivene.has(k)) return false
    navstivene.add(k)
    return (vyhodnotene.vymery[k]?.zavislosti ?? []).some(hladaj)
  }
  return hladaj(kod)
}
