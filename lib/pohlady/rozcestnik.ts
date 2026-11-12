/**
 * Pohľad rozcestníka a hlavičky konfigurátora: výsledok enginu → hotové hodnoty pre komponenty.
 *
 * Čisté funkcie bez Reactu (bežia na serveri aj v klientovi). Všetky sumy, podiely, počty a stavy sú z enginu
 * (`VysledokZakazky`); komponenty si nič nepočítajú, iba formátujú `eur` / `pct` z lib/kalkulacia/format
 * (aj kvôli pretáčaniu čísel). Sumy idú ako desatinné reťazce s bodkou (zaokrúhlené na centy).
 *
 * Dnes pohľad zostaví serverový layout rozcestníka z `nacitajAktivnyRozpocet()` + `vypocitajZakazku()`.
 * Keď bude hotový klientský obchod (lib/store, `useRozpocet(selektor)`), zostaví ho z tých istých vstupov
 * kontajner rozcestníka v klientovi (components/hub/RozcestnikKontajner.tsx) – komponenty sa nemenia.
 */
import { ikonaModulu } from '@/lib/assety'
import { norm, pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { Cislo, Skupina, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia/typy'
import { MODULY, SKUPINY, TRASY, ZHRNUTIE, cisloNaDveMiesta, skupina as skupinaKatalogu, type ModulKatalog } from '@/lib/moduly'

/** Stav dlaždice (engine `StavModulu.druh`). „Rozpracované“ nemá vlastný stav: = s upozornením (R33). */
export type StavDlazdice = 'upozornenie' | 'hotove' | 'vypnuty'

/** Filtre rozcestníka (Main:1503): Všetky, Rozpracované, S upozornením, Hotové. */
export type FilterRozcestnika = 'all' | 'wip' | 'warn' | 'done'

export const FILTRE: readonly { kluc: FilterRozcestnika; nazov: string }[] = [
  { kluc: 'all', nazov: 'Všetky' },
  { kluc: 'wip', nazov: 'Rozpracované' },
  { kluc: 'warn', nazov: 'S upozornením' },
  { kluc: 'done', nazov: 'Hotové' },
]

export type PohladDlazdice = {
  cislo: number
  kod: string
  nazov: string
  skupina: Skupina
  href: string
  ikona: string
  /** predaj bez DPH zaokrúhlený na centy */
  predaj: Cislo
  /** podiel na predaji zákazky; vypnutý modul null */
  podiel: Cislo | null
  stav: StavDlazdice
  /** text odznaku dlaždice: „4 bez ceny“, „chýbajú množstvá“, „Hotové“, „Vypnutý“ (engine) */
  stavText: string
  /** dlhý text stavu (Zostáva doriešiť, hlavička modulu): „4 položky bez ceny“, „chýbajú množstvá“ … */
  stavDlhy: string
  /** skrytá v Správe → Konfigurátory, ale zákazka v nej má položky – ukáže sa s tichým označením */
  skryta: boolean
}

export type PohladSkupiny = {
  kluc: Skupina
  nazov: string
  predaj: Cislo
  podiel: Cislo | null
  /** čísla zobrazených modulov skupiny v poradí dlaždíc (Správa → Konfigurátory, inak poradie dizajnu) */
  moduly: readonly number[]
}

export type SumyRozcestnika = {
  bezDph: Cislo
  sDph: Cislo
  zisk: Cislo
  prirazka: Cislo | null
  marza: Cislo | null
}

export type PohladRozcestnika = {
  /** „VZOR – s klimatizáciami · verzia 1“ */
  zakazka: string
  /** sadzba DPH na zobrazenie: „23 %“ (R21: podľa zákazky, 0 % pri prenesení daňovej povinnosti) */
  sadzbaDph: string
  sumy: SumyRozcestnika
  skupiny: PohladSkupiny[]
  /** dlaždice 1–18 v poradí skupín (poradie v DOM) */
  dlazdice: PohladDlazdice[]
  zhrnutie: { href: string; ikona: string }
  /** zapnuté moduly bez upozornenia / všetky zapnuté (kruh „Zostáva doriešiť“) */
  bezUpozorneni: number
  zapnutych: number
}

/** Poradie a skrytie dlaždice zo Správy → Konfigurátory (`zobrazenieKonfiguratorov`). */
export type ZobrazenieDlazdice = { kod: string; poradie: number; skryty: boolean }

export type VstupPohladu = {
  /** `oznacenie` = odoslaná alebo staršia verzia (iba na čítanie), inak chýba */
  zakazka: { nazov: string; verzia: number; oznacenie?: string }
  vysledok: VysledokZakazky
  /** poradie a skrytie dlaždíc zo Správy; chýba = poradie dizajnu, nič skryté */
  zobrazenie?: readonly ZobrazenieDlazdice[]
}

/**
 * Označenie otvorenej verzie, ktorá je iba na čítanie (nad rámec dizajnu): „odoslaná“ (uzamknutá) alebo „staršia
 * verzia“ (nie posledná, otvorená na prezretie); upraviteľná verzia null.
 */
export function oznacenieVerzie(verzia: { uzamknuta: boolean; posledna: boolean }): string | null {
  if (verzia.uzamknuta) return 'odoslaná'
  return verzia.posledna ? null : 'staršia verzia'
}

/** „VZOR – s klimatizáciami · verzia 1“, pri verzii iba na čítanie „… · verzia 1 · odoslaná“. */
export function popisZakazky(zakazka: VstupPohladu['zakazka']): string {
  return `${zakazka.nazov} · verzia ${zakazka.verzia}${zakazka.oznacenie ? ` · ${zakazka.oznacenie}` : ''}`
}

/** Sadzba DPH ako „23 %“ (Main:78 – medzera pred % je obyčajná ako v dizajne). */
export function textSadzbyDph(sadzba: Cislo): string {
  return `${prirazkaVPoli(sadzba)} %`
}

function vysledokModulu(vysledok: VysledokZakazky, kod: string): VysledokModulu {
  const v = vysledok.moduly[kod]
  if (!v) throw new Error(`Výsledok enginu nemá modul ${kod}.`)
  return v
}

/**
 * Dlhý text stavu: pri chýbajúcich cenách so skloňovaním „4 položky bez ceny“ (Main:1504, Main:1731),
 * inak text enginu („chýbajú množstvá“, „2 upozornenia“, „Hotové“, „Vypnutý“).
 */
export function dlhyTextStavu(v: VysledokModulu): string {
  if (v.stav.druh === 'upozornenie' && v.bezMnozstva === 0 && v.bezCeny > 0) {
    return `${plural(v.bezCeny, 'položka', 'položky', 'položiek')} bez ceny`
  }
  return v.stav.text
}

function dlazdica(m: ModulKatalog, vysledok: VysledokZakazky, skryta: boolean): PohladDlazdice {
  const v = vysledokModulu(vysledok, m.kod)
  return {
    cislo: m.cislo,
    kod: m.kod,
    nazov: m.nazov,
    skupina: m.skupina,
    href: TRASY.modul(m.kod),
    ikona: ikonaModulu(m.cislo),
    predaj: v.predaj.zaokruhlene,
    podiel: vysledok.podielyModulov[m.kod] ?? null,
    stav: v.stav.druh,
    stavText: v.stav.text,
    stavDlhy: dlhyTextStavu(v),
    skryta,
  }
}

/**
 * Dlaždice skupiny podľa Správy → Konfigurátory: poradie v rámci skupiny (`poradie`, pri zhode poradie dizajnu),
 * skrytý modul bez položiek v zákazke vynechá; skrytý modul s položkami ostane (inak by peniaze zmizli z očí)
 * s príznakom `skryta`. Čísla modulov ani poradie v zákazke a ponuke sa nemenia.
 */
export function dlazdiceSkupiny(
  cisla: readonly number[],
  zobrazenie: readonly ZobrazenieDlazdice[] | undefined,
  pocetPoloziek: (kod: string) => number,
): { modul: ModulKatalog; skryta: boolean }[] {
  const podlaKodu = new Map((zobrazenie ?? []).map((z) => [z.kod, z]))
  return cisla
    .map((cislo, i) => {
      const modul = MODULY.find((m) => m.cislo === cislo)
      if (!modul) throw new Error(`Katalóg nemá modul ${cislo}.`)
      const z = podlaKodu.get(modul.kod)
      return { modul, poradie: z?.poradie ?? modul.cislo, i, skryty: z?.skryty === true }
    })
    .sort((a, b) => a.poradie - b.poradie || a.i - b.i)
    .filter((x) => !x.skryty || pocetPoloziek(x.modul.kod) > 0)
    .map((x) => ({ modul: x.modul, skryta: x.skryty }))
}

export function pohladRozcestnika({ zakazka, vysledok, zobrazenie }: VstupPohladu): PohladRozcestnika {
  const pocetPoloziek = (kod: string) => vysledokModulu(vysledok, kod).pocetPoloziek
  const poSkupinach = SKUPINY.map((s) => ({ s, dlazdice: dlazdiceSkupiny(s.moduly, zobrazenie, pocetPoloziek) }))
  const skupiny: PohladSkupiny[] = poSkupinach.map(({ s, dlazdice }) => ({
    kluc: s.kluc,
    nazov: s.nazov,
    predaj: vysledok.skupiny[s.kluc].predaj.zaokruhlene,
    podiel: vysledok.skupiny[s.kluc].podiel,
    moduly: dlazdice.map((x) => x.modul.cislo),
  }))
  const dlazdice = poSkupinach.flatMap(({ dlazdice }) => dlazdice.map((x) => dlazdica(x.modul, vysledok, x.skryta)))
  return {
    zakazka: popisZakazky(zakazka),
    sadzbaDph: textSadzbyDph(vysledok.sadzbaDph),
    sumy: {
      bezDph: vysledok.predaj.zaokruhlene,
      sDph: vysledok.dph.sDph,
      zisk: vysledok.zisk.zaokruhlene,
      prirazka: vysledok.prirazka,
      marza: vysledok.marza,
    },
    skupiny,
    dlazdice,
    zhrnutie: { href: TRASY.zhrnutie, ikona: ikonaModulu(ZHRNUTIE.cislo) },
    bezUpozorneni: vysledok.pocetModulovBezUpozornenia,
    zapnutych: vysledok.pocetZapnutych,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Filtre, hľadanie, Zostáva doriešiť (Main:1480–1506, rozbor §5.7)
// ---------------------------------------------------------------------------------------------------------------

/** Či dlaždica prejde filtrom a hľadaním: `norm(číslo + ' ' + názov)` obsahuje `norm(dopyt)`. */
export function prejdeFiltrom(d: Pick<PohladDlazdice, 'cislo' | 'nazov' | 'stav'>, filter: FilterRozcestnika, dopyt: string): boolean {
  if (filter === 'wip' || filter === 'warn') {
    if (d.stav !== 'upozornenie') return false
  } else if (filter === 'done' && d.stav !== 'hotove') return false
  const q = norm(dopyt.trim())
  return !q || norm(`${d.cislo} ${d.nazov}`).includes(q)
}

/** Dlaždica Zhrnutie: iba pri filtri „Všetky“ a ak „zhrnutie suhrn“ obsahuje dopyt (Main:1496). */
export function zobrazitZhrnutie(filter: FilterRozcestnika, dopyt: string): boolean {
  const q = norm(dopyt.trim())
  return filter === 'all' && (!q || 'zhrnutie suhrn'.includes(q))
}

export type PoctyFiltrov = Record<FilterRozcestnika, number>

/** Počty pri filtroch: Všetky = všetky moduly, Rozpracované = S upozornením (R33), Hotové. */
export function poctyFiltrov(dlazdice: readonly Pick<PohladDlazdice, 'stav'>[]): PoctyFiltrov {
  const sUpozornenim = dlazdice.filter((d) => d.stav === 'upozornenie').length
  return {
    all: dlazdice.length,
    wip: sUpozornenim,
    warn: sUpozornenim,
    done: dlazdice.filter((d) => d.stav === 'hotove').length,
  }
}

/** Moduly s upozornením v poradí čísel (Main:1481). */
export function zostavaDoriesit<T extends Pick<PohladDlazdice, 'cislo' | 'stav'>>(dlazdice: readonly T[]): T[] {
  return dlazdice.filter((d) => d.stav === 'upozornenie').sort((a, b) => a.cislo - b.cislo)
}

/** Obvod kruhu „bez upozornení“ (r = 30) a jeho posun (Main:113–115, Main:1532). */
export const OBVOD_KRUHU = 188.5

export function posunKruhu(bezUpozorneni: number, spolu: number): number {
  return spolu > 0 ? OBVOD_KRUHU * (1 - bezUpozorneni / spolu) : OBVOD_KRUHU
}

/** aria-label pásu skupín: „Stavebné práce a inštalácie 25,6 %, …“ (Main:1531). */
export function popisPasu(skupiny: readonly Pick<PohladSkupiny, 'nazov' | 'podiel'>[]): string {
  return skupiny.map((s) => `${s.nazov} ${pct(s.podiel)}`).join(', ')
}

// ---------------------------------------------------------------------------------------------------------------
// Hlavička konfigurátora (Main:374–406)
// ---------------------------------------------------------------------------------------------------------------

export type SuctyModulu = {
  predaj: Cislo
  naklad: Cislo
  zisk: Cislo
  sDph: Cislo
  prirazka: Cislo | null
  marza: Cislo | null
}

export type PohladHlavicky = {
  cislo: number
  nazov: string
  skupina: Skupina
  ikona: string
  /** „Konfigurátor 01 · Stavebné práce a inštalácie“ alebo pri Zhrnutí „Súhrn zákazky · VZOR … · verzia 1“ */
  nadtitul: string
  /** stav modulu; Zhrnutie null */
  stav: { druh: StavDlazdice; text: string; bezCeny: number; bezMnozstva: number } | null
  /** súčty modulu z enginu; Zhrnutie null (dizajn ich v hlavičke Zhrnutia nemá) */
  sucty: SuctyModulu | null
  /** „23 %“ pre „S DPH 23 %“ */
  sadzbaDph: string
}

export function pohladHlavickyModulu(m: ModulKatalog, vysledok: VysledokZakazky): PohladHlavicky {
  const v = vysledokModulu(vysledok, m.kod)
  return {
    cislo: m.cislo,
    nazov: m.nazov,
    skupina: m.skupina,
    ikona: ikonaModulu(m.cislo),
    nadtitul: `Konfigurátor ${cisloNaDveMiesta(m.cislo)} · ${skupinaKatalogu(m.skupina).nazov}`,
    stav: { druh: v.stav.druh, text: dlhyTextStavu(v), bezCeny: v.bezCeny, bezMnozstva: v.bezMnozstva },
    sucty: {
      predaj: v.predaj.zaokruhlene,
      naklad: v.naklad.zaokruhlene,
      zisk: v.zisk.zaokruhlene,
      sDph: v.dph.sDph,
      prirazka: v.prirazka,
      marza: v.marza,
    },
    sadzbaDph: textSadzbyDph(v.dph.sadzba),
  }
}

export function pohladHlavickyZhrnutia(vstup: VstupPohladu): PohladHlavicky {
  return {
    cislo: ZHRNUTIE.cislo,
    nazov: ZHRNUTIE.nazov,
    skupina: ZHRNUTIE.skupina,
    ikona: ikonaModulu(ZHRNUTIE.cislo),
    nadtitul: `Súhrn zákazky · ${popisZakazky(vstup.zakazka)}`,
    stav: null,
    sucty: null,
    sadzbaDph: textSadzbyDph(vstup.vysledok.sadzbaDph),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Správa → Konfigurátory: poradie dlaždíc v rámci skupiny
// ---------------------------------------------------------------------------------------------------------------

/**
 * Nové poradie všetkých konfigurátorov, keď sa zmení poradie dlaždíc v jednej skupine: miesta, ktoré skupina v
 * celkovom poradí zaberá, dostanú jej dlaždice v novom poradí; ostatné skupiny ostanú na svojich miestach.
 * `vsetky` = moduly v aktuálnom poradí dlaždíc, `nova` = moduly skupiny v novom poradí (tie isté, iba poprehadzované).
 */
export function vlozSkupinu<T extends { kod: string; skupina: Skupina }>(vsetky: readonly T[], skupina: Skupina, nova: readonly T[]): T[] {
  const zvysne = [...nova]
  const out = vsetky.map((m) => (m.skupina === skupina ? (zvysne.shift() ?? m) : m))
  // nesedí počet (zoznam sa medzitým zmenil) – zvyšné na koniec, aby sa nič nestratilo
  return [...out, ...zvysne.filter((m) => !out.some((x) => x.kod === m.kod))]
}
