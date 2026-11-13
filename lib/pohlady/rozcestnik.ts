/**
 * Spoločné pohľady obrazoviek zákazky (pôvodne rozcestníka): označenie verzie iba na čítanie, popis zákazky, hlavička
 * konfigurátora a Zhrnutia, popis pásu skupín a poradie dlaždíc v Správe. Výber konfigurátorov kroku 1 je
 * v `lib/pohlady/vyber.ts` (rozcestník s dlaždicami-odkazmi zanikol – Koncept 3 §4.2).
 *
 * Čisté funkcie bez Reactu (bežia na serveri aj v klientovi). Počty a stavy sú z enginu (`VysledokZakazky`).
 */
import { ikonaModulu } from '@/lib/assety'
import { pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { Cislo, Skupina, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia/typy'
import { ZHRNUTIE, cisloNaDveMiesta, skupina as skupinaKatalogu, type ModulKatalog } from '@/lib/moduly'

export type VstupPohladu = {
  /** `cislo` = číslo zákazky „2026-001“; `oznacenie` = odoslaná alebo staršia verzia (iba na čítanie), inak chýba */
  zakazka: { cislo?: string; nazov: string; verzia: number; oznacenie?: string }
  vysledok: VysledokZakazky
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
 * Dlhý text stavu v hlavičke konfigurátora: pri chýbajúcich cenách so skloňovaním „4 položky bez ceny“ (Main:1504,
 * Main:1731), inak text enginu („chýbajú množstvá“, „2 upozornenia“, „Hotové“, „Vypnutý“).
 */
export function dlhyTextStavu(v: VysledokModulu): string {
  if (v.stav.druh === 'upozornenie' && v.bezMnozstva === 0 && v.bezCeny > 0) {
    return `${plural(v.bezCeny, 'položka', 'položky', 'položiek')} bez ceny`
  }
  return v.stav.text
}

/** aria-label pásu skupín v Zhrnutí: „Stavebné práce a inštalácie 25,6 %, …“ (Main:1531). */
export function popisPasu(skupiny: readonly { nazov: string; podiel: Cislo | null }[]): string {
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

/** Druh stavu v hlavičke (engine `StavModulu.druh`). */
export type DruhStavuModulu = VysledokModulu['stav']['druh']

export type PohladHlavicky = {
  cislo: number
  nazov: string
  skupina: Skupina
  ikona: string
  /** „Konfigurátor 01 · Stavebné práce a inštalácie“ alebo pri Zhrnutí „Súhrn zákazky · VZOR … · verzia 1“ */
  nadtitul: string
  /**
   * stav modulu; Zhrnutie null. `prazdny` = zapnutý konfigurátor bez jedinej položky – hlavička ukáže iba tichý
   * „Nič nevybrané“ (nie zelené „Hotové“).
   */
  stav: { druh: DruhStavuModulu; text: string; bezCeny: number; bezMnozstva: number; prazdny: boolean } | null
  /** súčty modulu z enginu; Zhrnutie null (dizajn ich v hlavičke Zhrnutia nemá) */
  sucty: SuctyModulu | null
  /** „23 %“ pre „S DPH 23 %“ */
  sadzbaDph: string
}

export function pohladHlavickyModulu(m: ModulKatalog, vysledok: VysledokZakazky): PohladHlavicky {
  const v = vysledokModulu(vysledok, m.kod)
  const prazdny = v.zapnuty && v.pocetPoloziek === 0
  return {
    cislo: m.cislo,
    nazov: m.nazov,
    skupina: m.skupina,
    ikona: ikonaModulu(m.cislo),
    nadtitul: `Konfigurátor ${cisloNaDveMiesta(m.cislo)} · ${skupinaKatalogu(m.skupina).nazov}`,
    stav: { druh: v.stav.druh, text: prazdny ? 'Nič nevybrané' : dlhyTextStavu(v), bezCeny: v.bezCeny, bezMnozstva: v.bezMnozstva, prazdny },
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

export function pohladHlavickyZhrnutia(vstup: Pick<VstupPohladu, 'zakazka' | 'vysledok'>): PohladHlavicky {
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
