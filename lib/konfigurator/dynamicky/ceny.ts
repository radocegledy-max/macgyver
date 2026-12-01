/**
 * Ceny v zákazke na jednom mieste (kolo k23 R7 – b-B2, b-C1): snímka cien v zákazke ostáva (k21 B2), no zákazka sa
 * dozvie, že cenník má inú cenu. „Načítať aktuálne ceny“ jedného konfigurátora (⋯) aj „Načítať všetky“ z Kontroly pred
 * odoslaním sú tá istá cesta: snímka položiek cenníka definície sa zahodí (`bezSnimkyCien`) a zosúladenie ju naplní
 * dnešnými cenami – pre všetky konfigurátory naraz **jedna dávka = jedno Vrátiť**. Čo sa zmení (riadky s iným predajom
 * / MJ, položky cenníka so starou a novou cenou, rozdiel predaja), povie engine nad rozpočtom pred a po – nič sa tu
 * neráta ručne.
 */
import { vypocitajZakazku, type Cislo, type Rozpocet } from '@/lib/kalkulacia'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import type { KonfigModulu, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, rovnake, type Operacia } from '@/lib/operacie'
import { bezSnimkyCien } from './akcie'
import { predajKatalogu } from './pohlad'
import { ChybaZosuladenia, operacieKonfiguratora, type Definicie } from './zosuladenie'

/** Dnešné ceny položiek cenníka definície po konfigurátoroch zákazky (kód modulu → snímka ako `cenyDefinicie`). */
export type CenyCennika = Readonly<Record<string, Readonly<Record<Uuid, SnimkaCeny>>>>

/** Položka cenníka, ktorej predaj / MJ sa načítaním zmení (pri prirážke konfigurátora). */
export type ZmenaCeny = { kod: string; katalog: Uuid; nazov: string; stara: Cislo; nova: Cislo }

export type NacitanieCien = {
  /** jedna dávka pre všetky konfigurátory (prázdna = nič sa nezmení) */
  operacie: Operacia[]
  /** riadky zákazky, ktorým sa zmení predaj / MJ */
  pocet: number
  /** zmena predaja konfigurátorov (súčet zaokrúhlených súm po − pred) */
  rozdiel: Cislo
  /** položky cenníka so zmenenou cenou v poradí konfigurátorov a snímky */
  zmeny: ZmenaCeny[]
  /** riadky, ktorým sa cena nezmení, no prestane byť „príklad“ (cenník ju potvrdil) */
  priklady: number
}

/** Cena položky v snímke na porovnanie (bez názvu a údajov – tie nie sú cena). */
const cenaSnimky = (s: SnimkaCeny | undefined) => (s ? [s.nakupMj, s.cennikovaCena, s.rabat, s.predaj ?? null, s.priklad] : null)

/**
 * Načítanie dnešných cien do konfigurátorov `kody` (vynechané = všetky s voľbami a s cenami v `ceny`): operácie jednej
 * dávky a čo sa zmení. Konfigurátor, ktorému by sa nič nezmenilo, do dávky nepatrí; konfigurátor, ktorého definícia nie
 * je načítaná, sa vynechá. Odoslaná verzia sa nenačítava (volajúci ceny nepodá).
 */
export function nacitanieCien(r: Rozpocet, definicie: Definicie, ceny: CenyCennika, noveId: () => string, kody?: readonly string[]): NacitanieCien {
  const operacie: Operacia[] = []
  const zmeny: ZmenaCeny[] = []
  const nacitane: string[] = []
  let po = r
  for (const m of r.moduly) {
    const c = ceny[m.kod]
    const teraz = po.moduly.find((x) => x.kod === m.kod)
    const stary = teraz?.konfig
    if (!c || !teraz || !stary || (kody !== undefined && !kody.includes(m.kod))) continue
    let ops: Operacia[]
    try {
      ops = operacieKonfiguratora(po, definicie, { modul: m.kod, konfig: bezSnimkyCien(stary, c) }, noveId, { ceny: c })
    } catch (e) {
      if (e instanceof ChybaZosuladenia) continue
      throw e
    }
    const novy = (ops[0] as Extract<Operacia, { typ: 'konfig.nastav' }>).konfig as KonfigModulu
    // položky, ktorým sa v snímke zmenila cena (nie názov, údaje ani dátum platnosti)
    const ine = Object.entries(novy.ceny).filter(([id, s]) => !rovnake(cenaSnimky(stary.ceny[id]), cenaSnimky(s)))
    // nič sa nezmení: ani cena v snímke, ani riadky (zosúladenie by nepridalo žiadnu operáciu)
    if (ine.length === 0 && ops.length === 1) continue
    const v = aplikujDavku(po, ops)
    if (!v.ok) continue
    // predaj z cenníka a cenník ako nákup (kolo k25) podľa definície
    const zCennika = definicie[novy.definiciaId] ?? false
    for (const [id, s] of ine) {
      const predajStary = predajKatalogu(id, stary.ceny, teraz.prirazka, zCennika)
      const predajNovy = predajKatalogu(id, novy.ceny, teraz.prirazka, zCennika)
      if (predajStary === null || predajNovy === null || d(predajStary).eq(d(predajNovy))) continue
      // predaj / MJ na 4 miesta ako Rozpočet naživo a PDF (predaj z vlastnej prirážky má 10 – `cenaMjNaObrazovke`)
      zmeny.push({ kod: m.kod, katalog: id, nazov: c[id]?.nazov ?? s.nazov ?? '', stara: na4(predajStary), nova: na4(predajNovy) })
    }
    operacie.push(...ops)
    nacitane.push(m.kod)
    po = v.rozpocet
  }
  if (operacie.length === 0) return { operacie, pocet: 0, rozdiel: '0', zmeny, priklady: 0 }
  const pred = vypocitajZakazku(r)
  const potom = vypocitajZakazku(po)
  let pocet = 0
  let priklady = 0
  let rozdiel = d('0')
  for (const kod of nacitane) {
    const a = pred.moduly[kod]
    const b = potom.moduly[kod]
    if (!a || !b) continue
    rozdiel = rozdiel.plus(d(b.predaj.zaokruhlene).minus(d(a.predaj.zaokruhlene)))
    const snimkaPred = r.moduly.find((x) => x.kod === kod)?.konfig?.ceny ?? {}
    const snimkaPo = po.moduly.find((x) => x.kod === kod)?.konfig?.ceny ?? {}
    for (const p of po.moduly.find((x) => x.kod === kod)?.polozky ?? []) {
      const x = a.polozky[p.id]
      const y = b.polozky[p.id]
      if (!x || !y) continue
      if (!rovnakaCena(x.predajMj, y.predajMj)) pocet++
      else if (p.katalogPolozkaId !== null && p.rezim !== 'fixed' && snimkaPred[p.katalogPolozkaId]?.priklad === true && snimkaPo[p.katalogPolozkaId]?.priklad === false) priklady++
    }
  }
  return { operacie, pocet, rozdiel: cislo(rozdiel), zmeny, priklady }
}

/**
 * Rýchla kontrola pred `nacitanieCien` (bod Kontroly sa skladá pri každej zmene rozpočtu na obrazovke Ponuka): niektorá
 * položka v snímke konfigurátora z `kody` má v cenníku inú cenu (nákup, cenník, rabat, predaj) alebo príznak „príklad“.
 */
export function maInuCenu(r: Pick<Rozpocet, 'moduly'>, ceny: CenyCennika, kody?: readonly string[]): boolean {
  return r.moduly.some((m) => {
    const c = ceny[m.kod]
    if (!c || !m.konfig || (kody !== undefined && !kody.includes(m.kod))) return false
    return Object.entries(m.konfig.ceny).some(([id, s]) => c[id] !== undefined && !rovnake(cenaSnimky(s), cenaSnimky(c[id])))
  })
}

const na4 = (x: Cislo): Cislo => cislo(d(x).toDecimalPlaces(4, D.ROUND_HALF_UP))

const rovnakaCena = (a: Cislo | null, b: Cislo | null) => (a === null || b === null ? a === b : d(a).eq(d(b)))
