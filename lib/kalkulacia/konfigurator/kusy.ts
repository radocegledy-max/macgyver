/**
 * Kusy po miestnostiach – zdroj množstva `kusyVMiestnostiach` (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.2, §3.1, §4.3):
 * miesto prvého kusu podľa značiek a okien, návrh po miestnostiach („Do každej miestnosti s oknom“), kusy výskytu
 * (aj zo zaniknutých miestností – rátajú sa pod „Inde“), zlúčenie zaniknutých kódov do „Inde“ a kódy miestností vo
 * voľbách zákazky (kód novej miestnosti sa neopakuje, kým naň voľby odkazujú).
 *
 * Kusy sú celé čísla (zod: miestnosť 1 – 9 999, „Inde“ 0 – 9 999); počíta sa cez decimal.js, výstup sú reťazce `Cislo`.
 * Napevno podľa názvu miestnosti nič – rozhodujú značky a okná miestností (dáta šablóny).
 *
 * Zvyčajné počty (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.1): počet veci v miestnosti podľa jej značiek (prvé
 * pravidlo, ktorého značku miestnosť má, inak `inak`), rozdelenie po miestnostiach, prázdne riadky mriežky a súčet
 * kusov výskytu.
 */
import type { Desatinne } from '../desatinne'
import { cislo, d, D, NULA } from '../desatinne'
import type { Cislo, Miestnost, Rozpocet } from '../typy'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, Krok, MiestoKusu, NavrhMnozstva, Rozmiestnenie, Vyskyt, ZvycajnePocty } from './typy'

/** Čo kusy potrebujú z miestnosti zákazky (poradie, okná, dvere, značky). */
export type MiestnostKusu = Pick<Miestnost, 'kod' | 'poradie' | 'okna' | 'dvere' | 'znacky'>

/** Prázdne rozmiestnenie (žiadny kus). */
export const BEZ_KUSOV: Rozmiestnenie = { miestnosti: {}, inde: '0' }

const zoradene = <T extends Pick<Miestnost, 'poradie'>>(miestnosti: readonly T[]): T[] => [...miestnosti].sort((a, b) => a.poradie - b.poradie)

/** Počet kusov ako celé nezáporné číslo (ROUND_HALF_UP; záporné = 0). */
function kus(x: Cislo): Desatinne {
  const n = d(x).toDecimalPlaces(0, D.ROUND_HALF_UP)
  return n.isNeg() ? NULA : n
}

/** Miestnosť má značku a žiadnu z `okrem` (izba okrem obývačky – docs/KOLO-K17.md U8). */
function maZnacku(m: Pick<Miestnost, 'znacky'>, znacka: string, okrem: readonly string[] | undefined): boolean {
  return m.znacky.includes(znacka) && !(okrem ?? []).some((z) => m.znacky.includes(z))
}

/** Miestnosť spĺňa kritérium miesta (značka bez `okrem`, okno, ktorákoľvek). */
export function splnaMiesto(k: MiestoKusu, m: Pick<Miestnost, 'okna' | 'znacky'>): boolean {
  if ('znacka' in k) return maZnacku(m, k.znacka, k.okrem)
  if ('okno' in k) return m.okna > 0
  return true
}

/**
 * Miesto kusu: kritériá v poradí, pri každom prvá miestnosť zákazky (v poradí miestností), ktorá ho spĺňa a nie je
 * v `obsadene`; žiadna = null („Inde“). Bez `obsadene` = prvá miestnosť prvého kritéria, ktoré spĺňa aspoň jedna
 * miestnosť (prvý kus); s miestnosťami, kde už kus dlaždice je, = ďalší výskyt („+ Pridať ďalšie …“ – druhé umývadlo do WC).
 */
export function miestoKusu(predvolene: readonly MiestoKusu[], miestnosti: readonly MiestnostKusu[], obsadene: ReadonlySet<string> = new Set()): string | null {
  const z = zoradene(miestnosti)
  for (const k of predvolene) {
    const m = z.find((x) => splnaMiesto(k, x) && !obsadene.has(x.kod))
    if (m) return m.kod
  }
  return null
}

/**
 * Návrh množstva rozdelený po miestnostiach (v poradí miestností, iba miestnosti s kladným počtom): okná a dvere
 * = ich počet v miestnosti, miestnosti s oknom = 1 v každej s oknom, miestnosti so značkou = 1 v každej (bez značky
 * v každej), miestnosti s dverami = 1 v každej s dverami (so značkou iba so značkou – J-N3-1); pri značke miestnosť
 * bez žiadnej z `okrem` (J-N2-3). Súčet = `navrhMnozstva` (lib/kalkulacia/konfigurator/volby.ts).
 */
export function rozdelenieNavrhu(navrh: Pick<NavrhMnozstva, 'velicina' | 'znacka'> & Partial<Pick<NavrhMnozstva, 'okrem'>>, miestnosti: readonly MiestnostKusu[]): Record<string, Cislo> {
  const out: Record<string, Cislo> = {}
  const soZnackou = (m: MiestnostKusu) => navrh.znacka === null || maZnacku(m, navrh.znacka, navrh.okrem)
  for (const m of zoradene(miestnosti)) {
    let n: number
    if (navrh.velicina === 'okna') n = m.okna
    else if (navrh.velicina === 'dvere') n = m.dvere
    else if (navrh.velicina === 'miestnostiSOknom') n = m.okna > 0 ? 1 : 0
    else if (navrh.velicina === 'miestnostiSDverami') n = m.dvere > 0 && soZnackou(m) ? 1 : 0
    else n = soZnackou(m) ? 1 : 0
    if (n > 0) out[m.kod] = String(n)
  }
  return out
}

/** Kusy výskytu: po existujúcich miestnostiach a „Inde“ (aj kusy zo zaniknutých miestností). */
export type KusyVyskytu = {
  /** existujúce miestnosti s kusmi v poradí miestností: [kód, počet] */
  podla: [string, Cislo][]
  /** kusy „Inde“ vrátane zaniknutých miestností */
  inde: Cislo
  /** kusy z kódov, ktoré v zákazke nie sú (časť `inde`) */
  zOdobratych: Cislo
  /** všetky kusy výskytu */
  spolu: Cislo
}

/** Kusy výskytu po miestnostiach (bez rozmiestnenia = žiadny kus). Nič sa nestratí: zaniknuté kódy idú pod „Inde“. */
export function kusyVyskytu(v: Pick<Vyskyt, 'rozmiestnenie'>, miestnosti: readonly Pick<Miestnost, 'kod' | 'poradie'>[]): KusyVyskytu {
  const r = v.rozmiestnenie ?? BEZ_KUSOV
  const poradie = new Map(zoradene(miestnosti).map((m, i) => [m.kod, i]))
  let zaniknute = NULA
  const podla: [string, Desatinne][] = []
  for (const [kod, n] of Object.entries(r.miestnosti)) {
    const k = kus(n)
    if (!poradie.has(kod)) zaniknute = zaniknute.plus(k)
    else if (k.gt(0)) podla.push([kod, k])
  }
  podla.sort((a, b) => (poradie.get(a[0]) as number) - (poradie.get(b[0]) as number))
  const inde = kus(r.inde).plus(zaniknute)
  const spolu = podla.reduce((s, x) => s.plus(x[1]), inde)
  return { podla: podla.map(([kod, n]) => [kod, cislo(n)]), inde: cislo(inde), zOdobratych: cislo(zaniknute), spolu: cislo(spolu) }
}

/**
 * Kusy zaniknutých miestností (kód, ktorý v zákazke nie je) presunie do „Inde“ – akcie nad výskytom veci ho volajú
 * najprv (§4.3 bod 3: voľby sa „vyčistia“ v tej istej dávke, keď používateľ výskyt mení). Bez zmeny vráti ten istý
 * objekt.
 */
export function zlucZaniknute(v: Vyskyt, miestnosti: readonly Pick<Miestnost, 'kod'>[]): Vyskyt {
  if (!v.rozmiestnenie) return v
  const kody = new Set(miestnosti.map((m) => m.kod))
  const zaniknute = Object.keys(v.rozmiestnenie.miestnosti).filter((kod) => !kody.has(kod))
  if (zaniknute.length === 0) return v
  const ostava: Record<string, Cislo> = {}
  let inde = d(v.rozmiestnenie.inde)
  for (const [kod, n] of Object.entries(v.rozmiestnenie.miestnosti)) {
    if (kody.has(kod)) ostava[kod] = n
    else inde = inde.plus(d(n))
  }
  return { ...v, rozmiestnenie: { miestnosti: ostava, inde: cislo(inde) } }
}

/** Miestnosti, v ktorých má kus niektorý výskyt dlaždice (aj vypnutej; `okremVyskytu` sa neráta). */
export function obsadeneKusmi(konfig: Pick<KonfigModulu, 'dlazdice'>, dlazdica: Id, okremVyskytu: string | null = null): Set<string> {
  const out = new Set<string>()
  for (const v of konfig.dlazdice[dlazdica]?.vyskyty ?? []) {
    if (v.id === okremVyskytu) continue
    for (const [kod, n] of Object.entries(v.rozmiestnenie?.miestnosti ?? {})) if (kus(n).gt(0)) out.add(kod)
  }
  return out
}

/**
 * Zvyšok návrhu dlaždice: miestnosti návrhu (`rozdelenieNavrhu`), v ktorých ešte nie je kus v žiadnom výskyte
 * dlaždice – „Do každej miestnosti s oknom · 4“ pridá práve tieto; prázdne = návrh je splnený (alebo ho dlaždica nemá).
 */
export function zvysokNavrhu(dl: Pick<Dlazdica, 'id' | 'navrhMnozstva'>, konfig: Pick<KonfigModulu, 'dlazdice'>, miestnosti: readonly MiestnostKusu[]): Record<string, Cislo> {
  if (dl.navrhMnozstva === null) return {}
  const obsadene = obsadeneKusmi(konfig, dl.id)
  return Object.fromEntries(Object.entries(rozdelenieNavrhu(dl.navrhMnozstva, miestnosti)).filter(([kod]) => !obsadene.has(kod)))
}

/**
 * Kódy miestností, na ktoré odkazujú voľby konfigurátorov zákazky (výskyty s miestnosťami, kusy po miestnostiach aj
 * vynechané miestnosti odvodeného množstva, aj vypnuté dlaždice) – kód novej miestnosti ich vynechá (§4.3 bod 2), aby sa kusy ani výskyty odobratej miestnosti
 * potichu nepresunuli do novej.
 */
export function kodyVoVolbach(r: Pick<Rozpocet, 'moduly'>): Set<string> {
  const out = new Set<string>()
  for (const m of r.moduly) {
    for (const s of Object.values(m.konfig?.dlazdice ?? {})) {
      for (const v of s.vyskyty) {
        v.miestnosti.forEach((kod) => out.add(kod))
        Object.keys(v.rozmiestnenie?.miestnosti ?? {}).forEach((kod) => out.add(kod))
        // vynechané miestnosti odvodeného množstva (lišty bez Chodby) – nová miestnosť by vynechanie zdedila
        v.vynechane?.forEach((kod) => out.add(kod))
      }
    }
  }
  return out
}

/**
 * Kusy v miestnosti cez zapnuté moduly a zapnuté dlaždice zákazky (oznam pri odobratí miestnosti „1 kus je teraz pod
 * „Inde““ – počíta sa z volieb pred dávkou).
 */
export function kusyVMiestnosti(r: Pick<Rozpocet, 'moduly'>, kod: string): Cislo {
  let n = NULA
  for (const m of r.moduly) {
    if (!m.zapnuty) continue
    for (const s of Object.values(m.konfig?.dlazdice ?? {})) {
      if (!s.zapnuta) continue
      for (const v of s.vyskyty) {
        const x = v.rozmiestnenie?.miestnosti[kod]
        if (x !== undefined) n = n.plus(kus(x))
      }
    }
  }
  return cislo(n)
}

// ---------------------------------------------------------------------------------------------------------------
// Zvyčajné počty a mriežka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.1)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Zvyčajný počet veci v miestnosti: prvé pravidlo, ktorého značku miestnosť má, inak `inak` (miestnosť bez značiek =
 * `inak`). Celé nezáporné číslo.
 */
export function zvycajnyPocet(z: ZvycajnePocty, m: Pick<Miestnost, 'znacky'>): number {
  const pravidlo = z.pravidla.find((p) => m.znacky.includes(p.znacka))
  return kus(pravidlo ? pravidlo.pocet : z.inak).toNumber()
}

/**
 * Zvyčajné počty veci po miestnostiach (v poradí miestností, iba miestnosti s kladným počtom); `vyber` = iba tieto
 * kódy. Vec bez zvyčajných počtov = nič.
 */
export function rozdelenieZvycajne(dl: Pick<Dlazdica, 'zvycajne'>, miestnosti: readonly MiestnostKusu[], vyber?: readonly string[]): Record<string, Cislo> {
  const out: Record<string, Cislo> = {}
  if (!dl.zvycajne) return out
  const kody = vyber === undefined ? null : new Set(vyber)
  for (const m of zoradene(miestnosti)) {
    if (kody !== null && !kody.has(m.kod)) continue
    const n = zvycajnyPocet(dl.zvycajne, m)
    if (n > 0) out[m.kod] = String(n)
  }
  return out
}

/** Všetky kusy výskytu (súčet čísel rozmiestnenia vrátane „Inde“ a zaniknutých kódov); bez rozmiestnenia 0. */
export function sucetKusov(v: Pick<Vyskyt, 'rozmiestnenie'>): Cislo {
  const r = v.rozmiestnenie ?? BEZ_KUSOV
  return cislo(Object.values(r.miestnosti).reduce((s, n) => s.plus(kus(n)), kus(r.inde)))
}

/** Veci kroku (zdroj `kusyVMiestnostiach`, aj v detailoch) v poradí definície. */
export function veciKroku(krok: Pick<Krok, 'dlazdice' | 'detaily'>): Dlazdica[] {
  return [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])].filter((dl) => dl.mnozstvo.druh === 'kusyVMiestnostiach')
}

/**
 * Prázdne riadky mriežky kroku: kódy miestností (v poradí miestností), v ktorých nemá kus žiadny výskyt zapnutej veci
 * kroku – „Vyplniť zvyčajné počty“ vyplní práve tieto. Vypnutá vec (zapamätané výskyty) sa neráta.
 */
export function prazdneMiestnosti(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, krok: Id, miestnosti: readonly MiestnostKusu[]): string[] {
  const k = definicia.kroky.find((x) => x.id === krok)
  if (!k) return []
  const obsadene = new Set<string>()
  for (const dl of veciKroku(k)) {
    if (!konfig.dlazdice[dl.id]?.zapnuta) continue
    for (const kod of obsadeneKusmi(konfig, dl.id)) obsadene.add(kod)
  }
  return zoradene(miestnosti)
    .map((m) => m.kod)
    .filter((kod) => !obsadene.has(kod))
}
