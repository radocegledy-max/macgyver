/**
 * Čistá logika editora miestností zákazky (docs/KONFIGURATOR-DYNAMICKY.md §6.4, ukážka `htmlMiestnosti`, `miPridaj`,
 * `miOdober`): operácie `miestnost.*` z pridania zo šablóny, vlastného názvu, písania do poľa a odobratia, texty
 * súhrnu, výpočtu pod riadkom a vzorca a oznam s Vrátiť. Plochy počíta iba engine (`lib/kalkulacia/konfigurator`),
 * tu sa len formátujú. Používa krok 2 (`components/vymery/MiestnostiZakazky`) aj pás miestností konfigurátora (B1).
 */
import type { Cislo, Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia'
import { suctyMiestnosti, velicinyMiestnosti } from '@/lib/kalkulacia/konfigurator'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB, parseNum, plural } from '@/lib/kalkulacia/format'
import { sablonaMiestnosti } from '@/lib/konfigurator/dynamicky/nepridane'
import type { Operacia } from '@/lib/operacie'
import { naPresnost, PRAVIDLA_CISEL } from '@/lib/operacie'

/** Pole riadku miestnosti (písanie = `miestnost.uprav` jedného poľa). */
export type PoleMiestnosti = 'nazov' | 'dlzka' | 'sirka' | 'vyska' | 'dvere' | 'okna'

/** Číselné polia (rozmery v m a kusy). */
export type CiselnePoleMiestnosti = Exclude<PoleMiestnosti, 'nazov'>

/** Najviac kusov dverí a okien jednej miestnosti (ako v DB a v schéme operácie). */
export const NAJVIAC_KUSOV = 99

/** Názov miestnosti s vlastným názvom pred prepísaním („Miestnosť 8“). */
const VLASTNY_NAZOV = 'Miestnosť'

/**
 * Kód novej miestnosti: prvý voľný `m1`, `m2` … (kód sa nikdy nemení, voľby konfigurátorov naň odkazujú). `pouzite` =
 * kódy, na ktoré ešte odkazujú voľby konfigurátorov (`kodyVoVolbach` – docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.3): kód
 * odobratej miestnosti sa novej neprizná, aby sa jej kusy a výskyty potichu nepresunuli do novej miestnosti.
 */
export function dalsiKodMiestnosti(miestnosti: readonly Pick<Miestnost, 'kod'>[], pouzite: ReadonlySet<string> = new Set()): string {
  const kody = new Set([...miestnosti.map((m) => m.kod), ...pouzite])
  let i = 1
  while (kody.has(`m${i}`)) i++
  return `m${i}`
}

/** Názov novej miestnosti: opakovaný názov dostane poradové číslo („Spálňa“ → „Spálňa 2“ → „Spálňa 3“). */
export function nazovNovejMiestnosti(nazov: string, miestnosti: readonly Pick<Miestnost, 'nazov'>[]): string {
  const obsadene = new Set(miestnosti.map((m) => m.nazov.trim().toLocaleLowerCase('sk')))
  const zaklad = nazov.trim()
  if (!obsadene.has(zaklad.toLocaleLowerCase('sk'))) return zaklad
  let i = 2
  while (obsadene.has(`${zaklad} ${i}`.toLocaleLowerCase('sk'))) i++
  return `${zaklad} ${i}`
}

/** Šablóny, ktoré sa ponúknu ako čipy (iba s názvom – staré kódy z Excelu bez názvu nie). */
export function cipySablony(sablona: readonly SablonaMiestnosti[]): SablonaMiestnosti[] {
  return sablona.filter((s) => s.nazov.trim() !== '')
}

/**
 * Pridanie miestnosti zo šablóny (rozmery, dvere, okná a značky zo Správy; výška = predvolená verzie); `pouzite` = kódy
 * vo voľbách konfigurátorov (`dalsiKodMiestnosti`).
 */
export function pridanieZoSablony(s: SablonaMiestnosti, miestnosti: readonly Miestnost[], pouzite?: ReadonlySet<string>): Operacia {
  return {
    typ: 'miestnost.pridaj',
    miestnost: {
      kod: dalsiKodMiestnosti(miestnosti, pouzite),
      nazov: nazovNovejMiestnosti(s.nazov, miestnosti),
      dlzka: s.dlzka,
      sirka: s.sirka,
      vyska: null,
      dvere: s.dvere,
      okna: s.okna,
      znacky: [...s.znacky],
    },
  }
}

/**
 * Pridanie miestnosti s vlastným názvom: „Miestnosť N“ bez rozmerov (nič vopred – rozmer zadá používateľ, dovtedy
 * miestnosť do plôch neráta), jedny dvere a žiadne okno ako predvolená šablóna v DB, bez značiek. `pouzite` = kódy vo
 * voľbách konfigurátorov (`dalsiKodMiestnosti`).
 */
export function pridanieVlastnej(miestnosti: readonly Miestnost[], pouzite?: ReadonlySet<string>): Operacia {
  return {
    typ: 'miestnost.pridaj',
    miestnost: {
      kod: dalsiKodMiestnosti(miestnosti, pouzite),
      nazov: nazovNovejMiestnosti(`${VLASTNY_NAZOV} ${miestnosti.length + 1}`, miestnosti),
      dlzka: null,
      sirka: null,
      vyska: null,
      dvere: 1,
      okna: 0,
      znacky: [],
    },
  }
}

/** Odobratie miestnosti (bez potvrdenia – oznam s Vrátiť robí volajúci). */
export function odobratie(kod: string): Operacia {
  return { typ: 'miestnost.odstran', kod }
}

// ---------------------------------------------------------------------------------------------------------------
// Polia: zobrazenie a čítanie čísel
// ---------------------------------------------------------------------------------------------------------------

const jeKusy = (pole: CiselnePoleMiestnosti) => pole === 'dvere' || pole === 'okna'

/** Rozmer v poli: 2 – 3 desatinné miesta („5,20“, „2,375“); bez rozmeru prázdne. */
export function textRozmeruPola(x: Cislo | null): string {
  return x === null ? '' : fcislo(x, 2, 3)
}

/** Hodnota poľa riadku, keď sa doň nepíše (výška bez vlastnej hodnoty = predvolená výška verzie). */
export function textPola(m: Miestnost, pole: CiselnePoleMiestnosti, vypocet: VypocetMiestnosti): string {
  if (pole === 'dvere' || pole === 'okna') return String(m[pole])
  if (pole === 'vyska') return textRozmeruPola(m.vyska ?? vypocet.vyskaMiestnosti)
  return textRozmeruPola(m[pole])
}

/**
 * Hodnota z textu poľa (slovenské číslo, `parseNum`): rozmer na 3 desatinné miesta, prázdny = bez rozmeru (výška =
 * predvolená); kusy celé číslo 0 – 99, prázdne = 0. Neplatné, záporné alebo príliš veľké číslo → `undefined`
 * (pole sa po opustení vráti na uloženú hodnotu).
 */
export function hodnotaZPola(pole: CiselnePoleMiestnosti, text: string): Cislo | number | null | undefined {
  if (text.trim() === '') return jeKusy(pole) ? 0 : null
  const x = parseNum(text)
  if (x === null || d(x).isNeg()) return undefined
  if (jeKusy(pole)) {
    const n = d(x).toDecimalPlaces(0).toNumber()
    return n <= NAJVIAC_KUSOV ? n : undefined
  }
  const r = naPresnost(x, 'mnozstvo')
  return d(r).lte(PRAVIDLA_CISEL.mnozstvo.max) ? r : undefined
}

/** Zmena čísla miestnosti z textu poľa – `miestnost.uprav`, ak sa hodnota naozaj mení; inak null. */
export function zmenaCisla(m: Miestnost, pole: CiselnePoleMiestnosti, text: string): Operacia | null {
  const h = hodnotaZPola(pole, text)
  if (h === undefined) return null
  if (pole === 'dvere' || pole === 'okna') {
    return h === m[pole] ? null : { typ: 'miestnost.uprav', kod: m.kod, zmeny: { [pole]: h as number } }
  }
  const stara = m[pole]
  const nova = h as Cislo | null
  if (stara === nova || (stara !== null && nova !== null && d(stara).eq(nova))) return null
  return { typ: 'miestnost.uprav', kod: m.kod, zmeny: { [pole]: nova } }
}

/** Zmena názvu (počas písania bez orezania – medzery sa orežú pri opustení poľa). */
export function zmenaNazvu(m: Miestnost, text: string): Operacia | null {
  const nazov = text.slice(0, 200)
  return nazov === m.nazov ? null : { typ: 'miestnost.uprav', kod: m.kod, zmeny: { nazov } }
}

/**
 * Názov pri opustení poľa: orezaný; prázdny sa vráti na názov pred písaním (alebo „Miestnosť N“), aby miestnosť
 * v konfigurátoroch nebola bez mena.
 */
export function nazovPoOpusteni(m: Miestnost, povodny: string, poradie: number): Operacia | null {
  const orezany = m.nazov.trim()
  const nazov = orezany !== '' ? orezany : povodny.trim() !== '' ? povodny.trim() : `${VLASTNY_NAZOV} ${poradie}`
  return nazov === m.nazov ? null : { typ: 'miestnost.uprav', kod: m.kod, zmeny: { nazov } }
}

// ---------------------------------------------------------------------------------------------------------------
// Nezvyčajne veľký rozmer (kolo k23 a-B7) – „148“ z pásma v centimetroch do poľa v metroch
// ---------------------------------------------------------------------------------------------------------------

export type RozmerMiestnosti = 'dlzka' | 'sirka' | 'vyska'

/**
 * Od koľkých metrov je rozmer miestnosti nezvyčajný: dĺžka a šírka 15 m (aj veľká obývačka s kuchyňou v byte či dome
 * má do ~12 m; 15 m už je sála alebo hala – a „148“ cm, „90“ cm či „485“ cm zapísané do poľa v metroch sú vždy nad
 * tým), výška 5 m (bežná izba 2,4 – 3,2 m, podkrovie či starší byt do ~4,5 m; „260“ cm je nad tým). Iba tichá veta,
 * nič neblokuje – skutočne veľkú miestnosť rozpočtár nechá tak.
 */
export const HRANICE_ROZMERU: Readonly<Record<RozmerMiestnosti, number>> = { dlzka: 15, sirka: 15, vyska: 5 }

export type NezvyclajnyRozmer = {
  pole: RozmerMiestnosti
  /** zadaný rozmer v m */
  hodnota: Cislo
  /** čo asi myslel – v centimetroch (÷ 100), inak v milimetroch (÷ 1 000); null = ani jedno nesedí */
  navrh: Cislo | null
}

/** Rozmer miestnosti nad hranicou (`HRANICE_ROZMERU`) s návrhom, čo asi rozpočtár myslel; inak null. */
export function nezvyclajnyRozmer(m: Pick<Miestnost, RozmerMiestnosti>, pole: RozmerMiestnosti): NezvyclajnyRozmer | null {
  const x = m[pole]
  const hranica = HRANICE_ROZMERU[pole]
  if (x === null || d(x).lte(hranica)) return null
  const navrh = [100, 1000].map((delitel) => naPresnost(String(d(x).div(delitel)), 'mnozstvo')).find((n) => d(n).lte(hranica) && !d(n).isZero())
  return { pole, hodnota: x, navrh: navrh ?? null }
}

/** „148 m – nemysleli ste 1,48 m?“; bez návrhu „148 000 m je nezvyčajne veľa – rozmery sú v metroch.“ */
export function vetaRozmeru(n: NezvyclajnyRozmer): string {
  const m = (x: Cislo) => `${fcislo(x, 0, 3)}${NB}m`
  return n.navrh ? `${m(n.hodnota)} – nemysleli ste ${m(n.navrh)}?` : `${m(n.hodnota)} je nezvyčajne veľa – rozmery sú v metroch.`
}

/** Oprava na návrh – jedna zmena (jeden krok Vrátiť zmenu). */
export function opravaRozmeru(m: Pick<Miestnost, 'kod'>, n: NezvyclajnyRozmer & { navrh: Cislo }): Operacia {
  return { typ: 'miestnost.uprav', kod: m.kod, zmeny: { [n.pole]: n.navrh } }
}

// ---------------------------------------------------------------------------------------------------------------
// Texty
// ---------------------------------------------------------------------------------------------------------------

/** „1 miestnosť“, „3 miestnosti“, „7 miestností“ (pevná medzera). */
export function pocetMiestnosti(n: number): string {
  return plural(n, 'miestnosť', 'miestnosti', 'miestností')
}

export type SuhrnMiestnosti = { pocet: string; podlaha: string; steny: string }

/** Súhrn ako v ukážke: „7 miestností · **68,4 m²** podlahy · **195 m²** stien“ (podlaha 1, steny 0 desatinných miest). */
export function suhrnMiestnosti(miestnosti: readonly Miestnost[], vypocet: VypocetMiestnosti): SuhrnMiestnosti {
  const s = suctyMiestnosti(miestnosti, vypocet)
  return { pocet: pocetMiestnosti(miestnosti.length), podlaha: `${fcislo(s.podlaha, 1, 1)}${NB}m²`, steny: `${fcislo(s.steny, 0, 0)}${NB}m²` }
}

/** Súhrn ako jeden text (prístupný popis, testy). */
export function textSuhrnu(miestnosti: readonly Miestnost[], vypocet: VypocetMiestnosti): string {
  const s = suhrnMiestnosti(miestnosti, vypocet)
  return `${s.pocet} · ${s.podlaha} podlahy · ${s.steny} stien`
}

/** Štítok miestnosti v zbalenom páse: názov a podlaha s 1 desatinným miestom („Kúpeľňa 4,3 m²“). */
export function stitokMiestnosti(m: Miestnost, vypocet: VypocetMiestnosti): { nazov: string; podlaha: string | null } {
  const v = velicinyMiestnosti(m, vypocet)
  return { nazov: m.nazov.trim() || VLASTNY_NAZOV, podlaha: v.chybaRozmer ? null : `${fcislo(v.podlaha, 1, 1)}${NB}m²` }
}

export type CastVypoctu = { nazov: string; hodnota: string }

/**
 * Tichý výpočet pod riadkom z enginu: podlaha · steny · strop · obvod (2 desatinné miesta); bez dĺžky alebo šírky
 * null (riadok povie, že rozmer chýba).
 */
export function vypocetRiadku(m: Miestnost, vypocet: VypocetMiestnosti): CastVypoctu[] | null {
  const v = velicinyMiestnosti(m, vypocet)
  if (v.chybaRozmer) return null
  const m2 = (x: Cislo) => `${fcislo(x, 2, 2)}${NB}m²`
  return [
    { nazov: 'podlaha', hodnota: m2(v.podlaha) },
    { nazov: 'steny', hodnota: m2(v.steny) },
    { nazov: 'strop', hodnota: m2(v.strop) },
    { nazov: 'obvod', hodnota: `${fcislo(v.obvod, 2, 2)}${NB}m` },
  ]
}

/** Vzorec pod tabuľkou s konštantami verzie (nie napevno): „… steny = obvod × výška − dvere × 1,6 m² − okná × 1,8 m²“. */
export function textVzorca(vypocet: VypocetMiestnosti): string {
  const k = (x: Cislo) => fcislo(x, 0, 3)
  return (
    `Podlaha = dĺžka × šírka · strop = podlaha · obvod = 2 × (dĺžka + šírka) · steny = obvod × výška − dvere × ${k(vypocet.plochaDveri)}${NB}m² − ` +
    `okná × ${k(vypocet.plochaOkna)}${NB}m² · výška bez zadania ${k(vypocet.vyskaMiestnosti)}${NB}m`
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Oznam s Vrátiť (volajúci editora)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Oznam po pridaní alebo odobratí miestnosti: text, operácie, ktoré čin vrátia (`miestnost.pridaj` na pôvodné
 * poradie / `miestnost.odstran`), a kód miestnosti. Iné zmeny (písanie) oznam nemajú → null.
 */
export type OznamMiestnosti = { text: string; vratit: Operacia[]; kod: string; druh: 'pridana' | 'odobrata' }

export function oznamMiestnosti(operacie: readonly Operacia[], miestnosti: readonly Miestnost[]): OznamMiestnosti | null {
  const prva = operacie[0]
  if (operacie.length !== 1 || !prva) return null
  if (prva.typ === 'miestnost.pridaj') {
    return { druh: 'pridana', kod: prva.miestnost.kod, text: `Pridaná miestnosť: ${prva.miestnost.nazov}`, vratit: [odobratie(prva.miestnost.kod)] }
  }
  if (prva.typ === 'miestnost.odstran') {
    const i = miestnosti.findIndex((x) => x.kod === prva.kod)
    const m = miestnosti[i]
    if (!m) return null
    const { poradie, ...miestnost } = m
    // ako inverzia operácie: za predchodcu (null = na začiatok) s pôvodným poradím
    const za = miestnosti[i - 1]?.kod ?? null
    return { druh: 'odobrata', kod: m.kod, text: `Odobratá miestnosť: ${m.nazov}`, vratit: [{ typ: 'miestnost.pridaj', miestnost: { ...miestnost, znacky: [...m.znacky] }, za, poradie }] }
  }
  return null
}

/** Platí oznam ešte? (Vrátiť zmenu alebo Ctrl Z ho mohli vrátiť – potom zmizne.) */
export function oznamPlati(o: OznamMiestnosti, miestnosti: readonly Pick<Miestnost, 'kod'>[]): boolean {
  const je = miestnosti.some((m) => m.kod === o.kod)
  return o.druh === 'pridana' ? je : !je
}

// ---------------------------------------------------------------------------------------------------------------
// Druh vlastnej miestnosti (kolo k24 a-B3, R6)
// ---------------------------------------------------------------------------------------------------------------

/** Druh miestnosti pre štarty: kľúč (značky zoradené), značky v poradí šablóny a ľudský názov čipu. */
export type DruhMiestnosti = { kluc: string; znacky: string[]; nazov: string }

const klucDruhu = (znacky: readonly string[]) => [...new Set(znacky)].sort().join(',')

const velkym = (t: string) => (t ? t.charAt(0).toLocaleUpperCase('sk') + t.slice(1) : t)

/**
 * Druhy, ktoré môže dostať vlastná miestnosť (kolo k24 a-B3): značky šablón miestností firmy, každá rôzna sada raz,
 * v poradí šablón; šablóna bez značiek (Chodba, Komora) je „nijako“. Názov čipu = názov šablóny, keď sadu má iba jedna
 * šablóna („Kúpeľňa“), inak značky ľudsky (`nazovZnacky` – „Izba“ pre Spálňu aj Detskú izbu). Napevno nič – rozhodujú
 * dáta šablón zo Správy.
 */
export function druhyMiestnosti(sablona: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[], nazovZnacky: (znacka: string) => string): DruhMiestnosti[] {
  const pomenovane = sablona.filter((s) => s.nazov.trim() !== '' && s.znacky.length > 0)
  const out: DruhMiestnosti[] = []
  for (const s of pomenovane) {
    const kluc = klucDruhu(s.znacky)
    if (out.some((x) => x.kluc === kluc)) continue
    const tie = pomenovane.filter((x) => klucDruhu(x.znacky) === kluc)
    const znacky = [...new Set(s.znacky)]
    out.push({ kluc, znacky, nazov: tie.length === 1 ? s.nazov.trim() : velkym(znacky.map(nazovZnacky).join(', ')) })
  }
  return out
}

/**
 * Miestnosť má vlastný názov – nie je zo šablóny (`sablonaMiestnosti`: názov šablóny alebo „Šablóna N“). Iba taká dostane
 * voľbu druhu; miestnosť zo šablóny má druh zo šablóny.
 */
export function jeVlastnaMiestnost(m: Pick<Miestnost, 'nazov'>, sablona: readonly Pick<SablonaMiestnosti, 'nazov'>[]): boolean {
  return sablonaMiestnosti(m, sablona) === null
}

/** Zvolený druh miestnosti (jej značky sedia na sadu druhu); bez značiek alebo s inými značkami null. */
export function zvolenyDruh(m: Pick<Miestnost, 'znacky'>, druhy: readonly DruhMiestnosti[]): string | null {
  if (m.znacky.length === 0) return null
  const k = klucDruhu(m.znacky)
  return druhy.find((x) => x.kluc === k)?.kluc ?? null
}

/** Zmena druhu = `miestnost.uprav { znacky }` (bez migrácie; null = „nijako“ – bez značiek). Bez zmeny null. */
export function zmenaDruhu(m: Pick<Miestnost, 'kod' | 'znacky'>, druh: DruhMiestnosti | null): Operacia | null {
  const znacky = druh ? [...druh.znacky] : []
  if (klucDruhu(znacky) === klucDruhu(m.znacky) && znacky.length === m.znacky.length) return null
  return { typ: 'miestnost.uprav', kod: m.kod, zmeny: { znacky } }
}

/** Oznam po zmene druhu (s Vrátiť pri lište): „Šatník – štarty s ňou počítajú ako: Izba“, „… – štarty ju vynechajú“. */
export function oznamDruhu(nazov: string, druh: DruhMiestnosti | null): string {
  return druh ? `${nazov} – štarty s ňou počítajú ako: ${druh.nazov}` : `${nazov} – bez druhu, štarty ju vynechajú`
}
