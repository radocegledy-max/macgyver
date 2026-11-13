/**
 * Pohľad rozcestníka (výber konfigurátora, Koncept 2 §7.1) a hlavičky konfigurátora: výsledok enginu → hotové hodnoty
 * pre komponenty.
 *
 * Rozcestník nemá žiadne peniaze: dlaždica nesie číslo, názov, krátky popis (z nastavenia konfigurátora, inak
 * predvolený z lib/moduly) a tichý stav „Nič nevybrané“ / „N položiek v ponuke“. Sumy, podiely a kontrola „čo treba
 * doriešiť“ sú v konfigurátore, v Zhrnutí a na obrazovke Ponuka.
 *
 * Čisté funkcie bez Reactu (bežia na serveri aj v klientovi). Počty a stavy sú z enginu (`VysledokZakazky`).
 * Pohľad zostaví serverový layout rozcestníka a živo ho prepočíta kontajner v klientovi
 * (components/hub/RozcestnikKontajner.tsx) z obchodu rozpočtu – komponenty si nič nepočítajú.
 */
import { ikonaModulu } from '@/lib/assety'
import { norm, pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { Cislo, Skupina, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia/typy'
import { MODULY, SKUPINY, TRASY, ZHRNUTIE, cisloNaDveMiesta, predvolenyPopis, skupina as skupinaKatalogu, type ModulKatalog } from '@/lib/moduly'
import { trasaSpravy } from './sprava'

/**
 * Stav dlaždice: `vybrane` = konfigurátor má položky v ponuke, `nic` = zatiaľ nič (alebo iba položky mimo súčtu),
 * `vypnuty` = konfigurátor nie je v ponuke (R31, stlmený s „Zapnúť“). Žiadny stav nie je viazaný na cenu.
 */
export type StavDlazdice = 'vybrane' | 'nic' | 'vypnuty'

export type PohladDlazdice = {
  cislo: number
  kod: string
  nazov: string
  skupina: Skupina
  href: string
  ikona: string
  /** čo sa v konfigurátore skladá – z nastavenia konfigurátora, inak predvolený popis (lib/moduly) */
  popis: string
  stav: StavDlazdice
  /** „Nič nevybrané“, „12 položiek v ponuke“, „Vypnutý“ */
  stavText: string
  /** skrytá v Správe → Konfigurátory, ale zákazka v nej má položky – ukáže sa s tichým označením */
  skryta: boolean
  /** skratka „Nastaviť“ (→ nastavenia konfigurátora) – iba pre rolu, ktorá ich smie meniť; inak null */
  nastavenie: string | null
}

export type PohladSkupiny = {
  kluc: Skupina
  nazov: string
  /** čísla zobrazených modulov skupiny v poradí dlaždíc (Správa → Konfigurátory, inak poradie dizajnu) */
  moduly: readonly number[]
}

export type PohladRozcestnika = {
  /** „2026-001 · VZOR – s klimatizáciami · verzia 1“ */
  zakazka: string
  skupiny: PohladSkupiny[]
  /** dlaždice 1–18 v poradí skupín (poradie v DOM) */
  dlazdice: PohladDlazdice[]
  /** dlaždica-akcia Zhrnutie (zdieľaný prechod ako konfigurátor, „modul 19“) */
  zhrnutie: { href: string; ikona: string }
  /** dlaždica-akcia Ponuka pre klienta; `stav` = „12 konfigurátorov v ponuke“, `prazdna` = zatiaľ nič v ponuke */
  ponuka: { href: string; stav: string; prazdna: boolean }
}

/** Poradie, skrytie a popis dlaždice zo Správy → Konfigurátory (`zobrazenieKonfiguratorov`). */
export type ZobrazenieDlazdice = {
  kod: string
  poradie: number
  skryty: boolean
  /** text na dlaždicu z nastavenia konfigurátora; chýba, null alebo prázdny = predvolený popis */
  popis?: string | null
}

export type VstupPohladu = {
  /** `cislo` = číslo zákazky „2026-001“; `oznacenie` = odoslaná alebo staršia verzia (iba na čítanie), inak chýba */
  zakazka: { cislo?: string; nazov: string; verzia: number; oznacenie?: string }
  vysledok: VysledokZakazky
  /** poradie, skrytie a popis dlaždíc zo Správy; chýba = poradie dizajnu, nič skryté, predvolené popisy */
  zobrazenie?: readonly ZobrazenieDlazdice[]
  /** rola smie meniť nastavenia konfigurátorov (Admin) – dlaždice dostanú skratku „Nastaviť“ */
  nastavenia?: boolean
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

/** Riadok zákazky nad nadpisom rozcestníka: „2026-001 · VZOR – s klimatizáciami · verzia 1“ (bez čísla iba popis). */
export function riadokZakazky(zakazka: VstupPohladu['zakazka']): string {
  return zakazka.cislo ? `${zakazka.cislo} · ${popisZakazky(zakazka)}` : popisZakazky(zakazka)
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

/** Počet položiek modulu, ktoré idú klientovi (položky mimo súčtu klient nevidí). */
function polozkyVPonuke(v: VysledokModulu): number {
  return v.pocetPoloziek - v.mimoSuctu
}

/** Tichý stav dlaždice: „Nič nevybrané“, „12 položiek v ponuke“, pri samých položkách mimo súčtu „2 položky mimo súčtu“. */
export function stavDlazdice(v: VysledokModulu): { stav: StavDlazdice; text: string } {
  if (!v.zapnuty) return { stav: 'vypnuty', text: v.stav.text }
  const n = polozkyVPonuke(v)
  if (n > 0) return { stav: 'vybrane', text: `${plural(n, 'položka', 'položky', 'položiek')} v ponuke` }
  if (v.pocetPoloziek > 0) return { stav: 'nic', text: `${plural(v.pocetPoloziek, 'položka', 'položky', 'položiek')} mimo súčtu` }
  return { stav: 'nic', text: 'Nič nevybrané' }
}

/** Nastavenia konfigurátora v Správe: `/sprava/konfiguratory/<kód>` (Koncept 2 §7.2). */
export function trasaNastaveniaKonfiguratora(kod: string): string {
  return `${trasaSpravy('konfiguratory')}/${kod}`
}

function dlazdica(m: ModulKatalog, vysledok: VysledokZakazky, z: { skryta: boolean; popis: string | null | undefined }, nastavenia: boolean): PohladDlazdice {
  const v = vysledokModulu(vysledok, m.kod)
  const s = stavDlazdice(v)
  return {
    cislo: m.cislo,
    kod: m.kod,
    nazov: m.nazov,
    skupina: m.skupina,
    href: TRASY.modul(m.kod),
    ikona: ikonaModulu(m.cislo),
    popis: z.popis?.trim() || predvolenyPopis(m.kod),
    stav: s.stav,
    stavText: s.text,
    skryta: z.skryta,
    nastavenie: nastavenia ? trasaNastaveniaKonfiguratora(m.kod) : null,
  }
}

/**
 * Dlaždice skupiny podľa Správy → Konfigurátory: poradie v rámci skupiny (`poradie`, pri zhode poradie dizajnu),
 * skrytý modul bez položiek v zákazke vynechá; skrytý modul s položkami ostane (inak by zo zákazky zmizol z očí)
 * s príznakom `skryta`. Čísla modulov ani poradie v zákazke a ponuke sa nemenia.
 */
export function dlazdiceSkupiny(
  cisla: readonly number[],
  zobrazenie: readonly ZobrazenieDlazdice[] | undefined,
  pocetPoloziek: (kod: string) => number,
): { modul: ModulKatalog; skryta: boolean; popis: string | null | undefined }[] {
  const podlaKodu = new Map((zobrazenie ?? []).map((z) => [z.kod, z]))
  return cisla
    .map((cislo, i) => {
      const modul = MODULY.find((m) => m.cislo === cislo)
      if (!modul) throw new Error(`Katalóg nemá modul ${cislo}.`)
      const z = podlaKodu.get(modul.kod)
      return { modul, poradie: z?.poradie ?? modul.cislo, i, skryty: z?.skryty === true, popis: z?.popis }
    })
    .sort((a, b) => a.poradie - b.poradie || a.i - b.i)
    .filter((x) => !x.skryty || pocetPoloziek(x.modul.kod) > 0)
    .map((x) => ({ modul: x.modul, skryta: x.skryty, popis: x.popis }))
}

/** Počet konfigurátorov v ponuke s aspoň jednou položkou pre klienta. */
function konfiguratoryVPonuke(vysledok: VysledokZakazky): number {
  return MODULY.filter((m) => {
    const v = vysledok.moduly[m.kod]
    return v !== undefined && v.zapnuty && polozkyVPonuke(v) > 0
  }).length
}

/** „12 konfigurátorov v ponuke“, bez nich „Zatiaľ nič v ponuke“. */
export function textPonukyNaDlazdici(vysledok: VysledokZakazky): string {
  const n = konfiguratoryVPonuke(vysledok)
  return n > 0 ? `${plural(n, 'konfigurátor', 'konfigurátory', 'konfigurátorov')} v ponuke` : 'Zatiaľ nič v ponuke'
}

export function pohladRozcestnika({ zakazka, vysledok, zobrazenie, nastavenia = false }: VstupPohladu): PohladRozcestnika {
  const pocetPoloziek = (kod: string) => vysledokModulu(vysledok, kod).pocetPoloziek
  const poSkupinach = SKUPINY.map((s) => ({ s, dlazdice: dlazdiceSkupiny(s.moduly, zobrazenie, pocetPoloziek) }))
  return {
    zakazka: riadokZakazky(zakazka),
    skupiny: poSkupinach.map(({ s, dlazdice }) => ({ kluc: s.kluc, nazov: s.nazov, moduly: dlazdice.map((x) => x.modul.cislo) })),
    dlazdice: poSkupinach.flatMap(({ dlazdice }) => dlazdice.map((x) => dlazdica(x.modul, vysledok, x, nastavenia))),
    zhrnutie: { href: TRASY.zhrnutie, ikona: ikonaModulu(ZHRNUTIE.cislo) },
    ponuka: { href: TRASY.ponuka, stav: textPonukyNaDlazdici(vysledok), prazdna: konfiguratoryVPonuke(vysledok) === 0 },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Hľadanie konfigurátora (§5.7 bez filtrov stavu)
// ---------------------------------------------------------------------------------------------------------------

/** Čo nájde dlaždicu Zhrnutie a dlaždicu Ponuka pre klienta (bez diakritiky, malými písmenami). */
export const HLADANIE_AKCII = {
  zhrnutie: 'zhrnutie suhrn zakazky prehlad',
  ponuka: 'ponuka pre klienta pdf odoslanie',
} as const

/** Či dlaždica prejde hľadaním: `norm(číslo + názov + popis)` obsahuje `norm(dopyt)`; prázdny dopyt = všetko. */
export function prejdeHladanim(d: Pick<PohladDlazdice, 'cislo' | 'nazov' | 'popis'>, dopyt: string): boolean {
  const q = norm(dopyt.trim())
  return !q || norm(`${d.cislo} ${d.nazov} ${d.popis}`).includes(q)
}

/** Dlaždica-akcia (Zhrnutie, Ponuka) pri hľadaní: prázdny dopyt alebo zhoda s jej textom (`HLADANIE_AKCII`). */
export function zobrazitAkciu(akcia: keyof typeof HLADANIE_AKCII, dopyt: string): boolean {
  const q = norm(dopyt.trim())
  return !q || HLADANIE_AKCII[akcia].includes(q)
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
