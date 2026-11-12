/**
 * Zdroje cien bez AI: katalóg s históriou cien a história podobných zákaziek (čisté funkcie nad záznamami z DB).
 *
 * - Cena sa navrhne **iba so zdrojom** – záznamom z katalógu alebo z histórie zákaziek. Bez zdroja ostane položka
 *   „bez ceny“. Zdroj aj odôvodnenie („priemer zo 6 zákaziek za 12 mesiacov“) sú údaje, nie text modelu.
 * - Párovanie: presná zhoda predmetu (bez diakritiky) a MJ, alebo približná (podobnosť slov ≥ 0,75, rovnaká MJ).
 * - História: z každej inej zákazky posledná nákupná cena za obdobie; priemer počíta decimal.js (4 desatinné miesta).
 */
import type { Cislo } from '@/lib/kalkulacia'
import { fd } from '@/lib/kalkulacia'
import { cislo, d, D, NULA } from '@/lib/kalkulacia/desatinne'
import type { Desatinne } from '@/lib/kalkulacia/desatinne'
import { naPresnost } from '@/lib/operacie'

import { OBDOBIE_HISTORIE_MESIACOV, TOLERANCIA_ROZSAHU } from './konfiguracia'
import { normalizuj, normalizujMj, podobnost, zhoda } from './text'
import type { CenaMimoRozsahu, ZdrojNavrhu } from './typy'

export type ZdrojCenyKatalogu = 'rucne' | 'cennik' | 'ponuka_dodavatela' | 'zakazka' | 'import'

export type KatalogovaCena = {
  id: string
  /** RRRR-MM-DD */
  platnostOd: string
  nakupMj: Cislo | null
  cennikovaCena: Cislo | null
  rabat: Cislo | null
  zdroj: ZdrojCenyKatalogu
  zdrojPopis: string
  /** cena pochádza z aktívnej zákazky (`zdroj_zakazka_id`) – kontrola rozsahu ju s ňou samou neporovnáva */
  zAktivnejZakazky?: boolean
}

export type KatalogovaPolozka = {
  id: string
  nazov: string
  mj: string
  modulKod: string | null
  /** kód produktu dodávateľa (`katalog_polozka.kod`), ak ho katalóg má */
  kod?: string | null
  /** technický popis (farba, prevedenie) – model podľa neho rozlíši výrobky */
  popis?: string
  /** história cien, najnovšia prvá */
  ceny: KatalogovaCena[]
}

/** Nákupná cena položky z inej zákazky (bez názvu zákazky a klienta – nič z toho sa nečíta). */
export type HistorickaCena = {
  /** nepriehľadný kľúč zákazky (na zoskupenie „jedna cena z jednej zákazky“) */
  zakazka: string
  predmet: string
  mj: string
  nakupMj: Cislo
  /** kedy bola cena naposledy zmenená alebo verzia vytvorená, RRRR-MM-DD */
  kedy: string
  /** kód produktu položky (`udaje.kodProduktu`), ak ho má */
  kodProduktu?: string | null
}

const POPIS_ZDROJA: Record<ZdrojCenyKatalogu, string> = {
  rucne: 'zadaná ručne',
  cennik: 'cenník',
  ponuka_dodavatela: 'ponuka dodávateľa',
  zakazka: 'cena zo zákazky',
  import: 'import z Excelu',
}

/** Efektívna nákupná cena katalógového záznamu: nákup, inak cenník × (1 − rabat). */
export function nakupKatalogu(c: KatalogovaCena): Cislo | null {
  if (c.nakupMj !== null) return c.nakupMj
  if (c.cennikovaCena === null) return null
  return naPresnost(cislo(d(c.cennikovaCena).times(d('1').minus(d(c.rabat ?? '0')))), 'cena')
}

/** Platná cena k dátumu = posledný záznam s `platnostOd <= dnes` a s nákupnou cenou. */
export function platnaCena(p: KatalogovaPolozka, dnes: string): KatalogovaCena | null {
  return p.ceny.filter((c) => c.platnostOd <= dnes && nakupKatalogu(c) !== null).sort((a, b) => (a.platnostOd < b.platnostOd ? 1 : -1))[0] ?? null
}

/** Dátum o N mesiacov skôr (RRRR-MM-DD, kalendárne). */
export function mesiacovSpat(dnes: string, mesiacov: number): string {
  const [r, m, den] = dnes.split('-').map(Number) as [number, number, number]
  const datum = new Date(Date.UTC(r, m - 1 - mesiacov, 1))
  const posledny = new Date(Date.UTC(datum.getUTCFullYear(), datum.getUTCMonth() + 1, 0)).getUTCDate()
  datum.setUTCDate(Math.min(den, posledny))
  return datum.toISOString().slice(0, 10)
}

export function zdrojZKatalogu(p: KatalogovaPolozka, c: KatalogovaCena): Extract<ZdrojNavrhu, { typ: 'katalog' }> {
  const doplnok = c.zdrojPopis.trim() ? `${POPIS_ZDROJA[c.zdroj]} – ${c.zdrojPopis.trim()}` : POPIS_ZDROJA[c.zdroj]
  return {
    typ: 'katalog',
    popis: `posledná cena z katalógu (${doplnok}, platná od ${fd(c.platnostOd)})`,
    katalogPolozkaId: p.id,
    katalogCenaId: c.id,
    nazov: p.nazov,
    mj: p.mj,
    nakupMj: nakupKatalogu(c) as Cislo,
    platnostOd: c.platnostOd,
  }
}

function plural(n: number, jeden: string, dvaAzStyri: string, inak: string): string {
  return `${n} ${n === 1 ? jeden : n >= 2 && n <= 4 ? dvaAzStyri : inak}`
}

/** Predložka „z“ / „zo“ pred číslom podľa výslovnosti (zo 4, zo 6, zo 7, zo 14, zo 100 …). */
export function predlozkaZ(n: number): 'z' | 'zo' {
  const zo = (x: number): boolean => {
    if (x < 10) return x === 4 || x === 6 || x === 7
    if (x < 20) return x === 14 || x === 16 || x === 17
    if (x < 100) return zo(Math.floor(x / 10))
    if (x < 1000) return Math.floor(x / 100) === 1 || zo(Math.floor(x / 100))
    const tisice = Math.floor(x / 1000)
    return tisice === 1 ? false : zo(tisice)
  }
  return zo(n) ? 'zo' : 'z'
}

/**
 * Štatistika histórie pre predmet a MJ: posledná cena z každej zákazky za obdobie, priemer, min, max.
 * `predmet` / `mj` sú z prvého záznamu (na zobrazenie).
 */
export function statistikaHistorie(
  zaznamy: readonly HistorickaCena[],
  obdobieMesiacov = OBDOBIE_HISTORIE_MESIACOV,
): Extract<ZdrojNavrhu, { typ: 'historia' }> | null {
  const podlaZakazky = new Map<string, HistorickaCena>()
  for (const z of zaznamy) {
    const skor = podlaZakazky.get(z.zakazka)
    if (!skor || skor.kedy < z.kedy) podlaZakazky.set(z.zakazka, z)
  }
  const ceny = [...podlaZakazky.values()]
  if (ceny.length === 0) return null
  let spolu: Desatinne = NULA
  let min = d(ceny[0]!.nakupMj)
  let max = min
  for (const c of ceny) {
    const x = d(c.nakupMj)
    spolu = spolu.plus(x)
    if (x.lt(min)) min = x
    if (x.gt(max)) max = x
  }
  const n = ceny.length
  const priemer = naPresnost(cislo(spolu.div(n)), 'cena')
  const prvy = ceny[0] as HistorickaCena
  return {
    typ: 'historia',
    popis:
      n === 1
        ? `cena z 1 zákazky za ${plural(obdobieMesiacov, 'mesiac', 'mesiace', 'mesiacov')}`
        : `priemer ${predlozkaZ(n)} ${n} zákaziek za ${plural(obdobieMesiacov, 'mesiac', 'mesiace', 'mesiacov')}`,
    predmet: prvy.predmet,
    mj: prvy.mj,
    nakupMj: priemer,
    metoda: n === 1 ? 'jedna' : 'priemer',
    pocetZakaziek: n,
    obdobieMesiacov,
    min: cislo(min),
    max: cislo(max),
  }
}

/**
 * Kód produktu na porovnanie: bez diakritiky, veľkosti písmen, oddeľovačov a predpony „EAN“ („174-92200000-00“ →
 * „1749220000000“). Kratší než 4 znaky → null (krátke kódy sa medzi výrobcami opakujú).
 */
export function normalizujKod(kod: string | null | undefined): string | null {
  const k = normalizuj(kod ?? '')
    .replace(/\s+/g, '')
    .replace(/^ean/, '')
  return k.length >= 4 ? k : null
}

/**
 * Ten istý výrobok podľa kódu: rovnaký kód produktu, rovnaká MJ a aspoň jedno spoločné významné slovo predmetu
 * (poistka proti zhode kódov rôznych výrobcov). Bez kódu položky → false.
 */
export function rovnakyVyrobok(
  a: { predmet: string; mj: string; kod: string | null | undefined },
  b: { predmet: string; mj: string; kod: string | null | undefined },
): boolean {
  const k = normalizujKod(a.kod)
  return k !== null && normalizujKod(b.kod) === k && normalizujMj(a.mj) === normalizujMj(b.mj) && podobnost(a.predmet, b.predmet) > 0
}

export type KandidatCeny = {
  zdroj: Extract<ZdrojNavrhu, { typ: 'katalog' | 'historia' }>
  zhoda: 'presna' | 'priblizna'
  /** nižšie = lepšie */
  poradie: number
}

/**
 * Kandidáti ceny pre predmet a MJ z katalógu (platná cena) a histórie zákaziek (za obdobie), najlepší prvý.
 * Poradie: presný katalóg s cenou z obdobia · presná história z ≥ 2 zákaziek · presný starší katalóg · presná história
 * z 1 zákazky · to isté pre približnú zhodu. Presná zhoda je rovnaký predmet a MJ, alebo rovnaký kód produktu a MJ
 * (`rovnakyVyrobok`) – moduly 2 – 18 majú kód produktu v údajoch položky.
 */
export function kandidatiCeny(
  predmet: string,
  mj: string,
  katalog: readonly KatalogovaPolozka[],
  historia: readonly HistorickaCena[],
  dnes: string,
  obdobieMesiacov = OBDOBIE_HISTORIE_MESIACOV,
  kodProduktu: string | null = null,
): KandidatCeny[] {
  if (normalizuj(predmet) === '') return []
  const od = mesiacovSpat(dnes, obdobieMesiacov)
  const ja = { predmet, mj, kod: kodProduktu }
  const out: KandidatCeny[] = []
  for (const p of katalog) {
    const z = zhoda(predmet, mj, p.nazov, p.mj) ?? (rovnakyVyrobok(ja, { predmet: p.nazov, mj: p.mj, kod: p.kod }) ? 'presna' : null)
    if (!z) continue
    const c = platnaCena(p, dnes)
    if (!c) continue
    const nova = c.platnostOd >= od
    out.push({ zdroj: zdrojZKatalogu(p, c), zhoda: z, poradie: (z === 'presna' ? 0 : 10) + (nova ? 1 : 3) })
  }
  // história: zoskupiť podľa normalizovaného predmetu (presná zhoda) alebo podobného predmetu
  const vObdobi = historia.filter((h) => h.kedy >= od && normalizujMj(h.mj) === normalizujMj(mj))
  const kodom = (h: HistorickaCena) => rovnakyVyrobok(ja, { predmet: h.predmet, mj: h.mj, kod: h.kodProduktu })
  const presne = vObdobi
    .filter((h) => normalizuj(h.predmet) === normalizuj(predmet) || kodom(h))
    // deterministicky: záznamy s rovnakým predmetom prvé (predmet zdroja = kľúč zamietnutia, navrhy.ts)
    .sort((a, b) => Number(normalizuj(a.predmet) !== normalizuj(predmet)) - Number(normalizuj(b.predmet) !== normalizuj(predmet)) || (a.zakazka < b.zakazka ? -1 : a.zakazka > b.zakazka ? 1 : 0))
  const sPresne = statistikaHistorie(presne, obdobieMesiacov)
  if (sPresne) out.push({ zdroj: sPresne, zhoda: 'presna', poradie: sPresne.pocetZakaziek >= 2 ? 2 : 4 })
  const skupiny = new Map<string, HistorickaCena[]>()
  for (const h of vObdobi) {
    const n = normalizuj(h.predmet)
    if (n === normalizuj(predmet) || kodom(h) || podobnost(predmet, h.predmet) < 0.75) continue
    skupiny.set(n, [...(skupiny.get(n) ?? []), h])
  }
  for (const zaznamy of skupiny.values()) {
    const s = statistikaHistorie(zaznamy, obdobieMesiacov)
    if (s) out.push({ zdroj: s, zhoda: 'priblizna', poradie: 10 + (s.pocetZakaziek >= 2 ? 2 : 4) })
  }
  return out.sort((a, b) => a.poradie - b.poradie)
}

/**
 * Cena mimo rozsahu: nákup položky je o viac než toleranciu pod minimom alebo nad maximom presne zhodných cien
 * z katalógu (história cien za obdobie) alebo z histórie zákaziek. Bez porovnateľných cien → null.
 * Ceny katalógu, ktoré pochádzajú z aktívnej zákazky (`zAktivnejZakazky` – import alebo seed jej rozpočtu), sa
 * nerátajú, rovnako ako jej vlastné položky v histórii zákaziek: inak by sa zákazka porovnávala sama so sebou (vo
 * vzore „Rámček“ za 1,53 € proti poslednému „Rámčeku“ toho istého rozpočtu za 7,98 €).
 */
export function cenaMimoRozsahu(
  polozka: { id: string; predmet: string; mj: string; nakupMj: Cislo },
  katalog: readonly KatalogovaPolozka[],
  historia: readonly HistorickaCena[],
  dnes: string,
  obdobieMesiacov = OBDOBIE_HISTORIE_MESIACOV,
): CenaMimoRozsahu | null {
  const od = mesiacovSpat(dnes, obdobieMesiacov)
  const pred = normalizuj(polozka.predmet)
  const mj = normalizujMj(polozka.mj)
  const hodnoty: { x: Desatinne; zdroj: 'katalog' | 'historia' }[] = []
  for (const p of katalog) {
    if (normalizuj(p.nazov) !== pred || normalizujMj(p.mj) !== mj) continue
    for (const c of p.ceny) {
      const n = nakupKatalogu(c)
      if (n !== null && !c.zAktivnejZakazky && c.platnostOd >= od && c.platnostOd <= dnes) hodnoty.push({ x: d(n), zdroj: 'katalog' })
    }
  }
  for (const h of historia) {
    if (h.kedy >= od && normalizuj(h.predmet) === pred && normalizujMj(h.mj) === mj) hodnoty.push({ x: d(h.nakupMj), zdroj: 'historia' })
  }
  if (hodnoty.length === 0) return null
  const min = D.min(...hodnoty.map((h) => h.x))
  const max = D.max(...hodnoty.map((h) => h.x))
  const t = d(TOLERANCIA_ROZSAHU)
  const x = d(polozka.nakupMj)
  const nizka = x.lt(min.times(d('1').minus(t)))
  const vysoka = x.gt(max.times(d('1').plus(t)))
  if (!nizka && !vysoka) return null
  const zdroj = hodnoty.every((h) => h.zdroj === 'katalog') ? 'katalog' : 'historia'
  const rozsah = { min: cislo(min), max: cislo(max), pocet: hodnoty.length, zdroj } as const
  const eur = (c: Cislo) => `${c.replace('.', ',')} €`
  return {
    polozkaId: polozka.id,
    predmet: polozka.predmet,
    mj: polozka.mj,
    nakupMj: polozka.nakupMj,
    rozsah,
    smer: nizka ? 'nizka' : 'vysoka',
    sprava:
      `Nákup „${polozka.predmet}“ (${eur(polozka.nakupMj)}) je ${nizka ? 'nižší' : 'vyšší'} než rozsah ` +
      `${zdroj === 'katalog' ? 'katalógu' : 'katalógu a histórie zákaziek'} ${eur(rozsah.min)} – ${eur(rozsah.max)}.`,
  }
}
