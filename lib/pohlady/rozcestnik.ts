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
import { eur, norm, pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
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
}

export type PohladSkupiny = {
  kluc: Skupina
  nazov: string
  predaj: Cislo
  podiel: Cislo | null
  /** čísla modulov skupiny v poradí dizajnu */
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

export type VstupPohladu = {
  /** `oznacenie` = odoslaná alebo staršia verzia (iba na čítanie), inak chýba */
  zakazka: { nazov: string; verzia: number; oznacenie?: string }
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
 * Dlhý text stavu: pri chýbajúcich cenách so skloňovaním „4 položky bez ceny“ (Main:1504, Main:1731),
 * inak text enginu („chýbajú množstvá“, „2 upozornenia“, „Hotové“, „Vypnutý“).
 */
export function dlhyTextStavu(v: VysledokModulu): string {
  if (v.stav.druh === 'upozornenie' && v.bezMnozstva === 0 && v.bezCeny > 0) {
    return `${plural(v.bezCeny, 'položka', 'položky', 'položiek')} bez ceny`
  }
  return v.stav.text
}

function dlazdica(m: ModulKatalog, vysledok: VysledokZakazky): PohladDlazdice {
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
  }
}

export function pohladRozcestnika({ zakazka, vysledok }: VstupPohladu): PohladRozcestnika {
  const podlaCisla = new Map(MODULY.map((m) => [m.cislo, m]))
  const skupiny: PohladSkupiny[] = SKUPINY.map((s) => ({
    kluc: s.kluc,
    nazov: s.nazov,
    predaj: vysledok.skupiny[s.kluc].predaj.zaokruhlene,
    podiel: vysledok.skupiny[s.kluc].podiel,
    moduly: s.moduly,
  }))
  const dlazdice = SKUPINY.flatMap((s) =>
    s.moduly.map((cislo) => {
      const m = podlaCisla.get(cislo)
      if (!m) throw new Error(`Katalóg nemá modul ${cislo}.`)
      return dlazdica(m, vysledok)
    }),
  )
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

/** aria-label dlaždice: „1 Stavba – práca, predaj 8 893,58 € bez DPH, 4 bez ceny, podiel 13,4 %“ (Main:1492). */
export function popisDlazdice(d: PohladDlazdice): string {
  return `${d.cislo} ${d.nazov}, predaj ${eur(d.predaj)} bez DPH, ${d.stavText}, podiel ${pct(d.podiel)}`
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
  stav: { druh: StavDlazdice; text: string; bezCeny: number } | null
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
    stav: { druh: v.stav.druh, text: dlhyTextStavu(v), bezCeny: v.bezCeny },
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

/** Zástupný text konfigurátorov 2–18 (Main:1727): číslo dvojmiestne, názov verzálkami. */
export function zastupnyTextModulu(cislo: number, nazov: string): string {
  return `[KONFIGURÁTOR ${cisloNaDveMiesta(cislo)} · ${nazov.toLocaleUpperCase('sk')} – obsah vznikne podľa vzoru „1 · Stavba – práca“]`
}
