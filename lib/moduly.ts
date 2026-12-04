/**
 * Katalóg konfigurátorov (modulov) a ich skupín – statické údaje z dizajnu.
 *
 * Názvy a skupiny sú z Main.dc.html (GROUPS Main:890–895, MODS Main:897–917), kódy modulov podľa rozhodnutia R19
 * v docs/ANALYZA.md. Čísla 1–18 podľa hárku Zhrnutie, 19 = Zhrnutie. Sumy a stavy modulov sem nepatria – tie dodá
 * dátová vrstva a engine.
 */

/** Skupina konfigurátorov (farby skupín sa v rozhraní nepoužívajú – Koncept 3 §2; ostávajú iba v PDF). */
export type Skupina = 'stavba' | 'povrchy' | 'interier' | 'rezia'

export type SkupinaKatalog = {
  kluc: Skupina
  nazov: string
  /** Čísla modulov v poradí dizajnu (krok 1 Konfigurátory, pás skupín). */
  moduly: readonly number[]
}

export type ModulKatalog = {
  cislo: number
  kod: string
  nazov: string
  skupina: Skupina
}

export const SKUPINY: readonly SkupinaKatalog[] = [
  { kluc: 'stavba', nazov: 'Stavebné práce a inštalácie', moduly: [1, 2, 3, 4, 17] },
  { kluc: 'povrchy', nazov: 'Povrchy, okná a dvere', moduly: [5, 6, 7, 8, 9, 11] },
  { kluc: 'interier', nazov: 'Interiér a vybavenie', moduly: [10, 12, 13, 14, 15, 16] },
  { kluc: 'rezia', nazov: 'Réžia a súhrn', moduly: [18] },
]

export const MODULY: readonly ModulKatalog[] = [
  { cislo: 1, kod: 'stavba-praca', nazov: 'Stavba – práca', skupina: 'stavba' },
  { cislo: 2, kod: 'stavba-material', nazov: 'Stavba – materiál', skupina: 'stavba' },
  { cislo: 3, kod: 'zdravotechnika', nazov: 'Zdravotechnika', skupina: 'stavba' },
  { cislo: 4, kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', skupina: 'stavba' },
  { cislo: 5, kod: 'podlaha', nazov: 'Podlaha', skupina: 'povrchy' },
  { cislo: 6, kod: 'kamenarstvo', nazov: 'Kamenárstvo', skupina: 'povrchy' },
  { cislo: 7, kod: 'okna', nazov: 'Okná', skupina: 'povrchy' },
  { cislo: 8, kod: 'kovovyroba', nazov: 'Kovovýroba', skupina: 'povrchy' },
  {
    cislo: 9,
    kod: 'baterie-sanita-obklad-dlazba-radiatory',
    nazov: 'Batérie / sanita / obklad / dlažba / radiátory',
    skupina: 'povrchy',
  },
  { cislo: 10, kod: 'svietidla', nazov: 'Svietidlá', skupina: 'interier' },
  { cislo: 11, kod: 'dvere', nazov: 'Dvere', skupina: 'povrchy' },
  { cislo: 12, kod: 'drez-bateria-a-vybavenie-kuchyne', nazov: 'Drez, batéria a vybavenie kuchyne', skupina: 'interier' },
  { cislo: 13, kod: 'vstavany-nabytok', nazov: 'Vstavaný nábytok', skupina: 'interier' },
  { cislo: 14, kod: 'elektrospotrebice', nazov: 'Elektrospotrebiče', skupina: 'interier' },
  { cislo: 15, kod: 'calunenie', nazov: 'Čalúnenie', skupina: 'interier' },
  { cislo: 16, kod: 'mobiliar', nazov: 'Mobiliár', skupina: 'interier' },
  { cislo: 17, kod: 'klimatizacie', nazov: 'Klimatizácie', skupina: 'stavba' },
  { cislo: 18, kod: 'rezijne-naklady', nazov: 'Režijné náklady', skupina: 'rezia' },
]

export function modulPodlaKodu(kod: string): ModulKatalog | undefined {
  return MODULY.find((m) => m.kod === kod)
}

export function modulPodlaCisla(cislo: number): ModulKatalog | undefined {
  return MODULY.find((m) => m.cislo === cislo)
}

export function skupina(kluc: Skupina): SkupinaKatalog {
  const najdena = SKUPINY.find((s) => s.kluc === kluc)
  if (!najdena) throw new RangeError(`Neznáma skupina ${kluc}.`)
  return najdena
}

/** Číslo modulu na dvoch miestach („01“ … „19“) – dlaždica, hlavička konfigurátora. */
export function cisloNaDveMiesta(cislo: number): string {
  return String(cislo).padStart(2, '0')
}

/** Trasy obrazoviek (R12). Jediné miesto, kde sú napísané. */
export const TRASY = {
  /** hlavný dashboard (domov po prihlásení, klik na logo MacGyver aj štart PWA) */
  dashboard: '/',
  /** krok 1 zákazky – výber konfigurátorov („Čo sa bude v tejto zákazke robiť?“) */
  konfiguratory: '/konfiguratory',
  vymery: '/vymery',
  /**
   * Výmery zákazky s návratom do konfigurátora (`z` = kód modulu, `polozka` = položka, pri ktorej sa výmera hľadala,
   * `mj` = jednotka novej výmery, `zostava` = zostava, ktorej panel bol otvorený): stránka ukáže „Späť do
   * konfigurátora“ a vráti sa na tú istú položku s výberom „z výmery“, alebo do znova otvoreného panela zostavy.
   * S jednotkou novej výmery je rozbalené „Viac výmer a úpravy“ (`vsetky=1`) s otvoreným formulárom novej výmery.
   */
  vymeryZKonfiguratora: (kod: string, { polozka, mj, zostava }: { polozka?: string; mj?: string; zostava?: string } = {}) => {
    const p = new URLSearchParams({ z: kod, ...(polozka ? { polozka } : {}), ...(zostava ? { zostava } : {}), ...(mj ? { mj, vsetky: '1' } : {}) })
    return `/vymery?${p.toString()}`
  },
  /** ponuka pre klienta aktívnej zákazky a verzie (Koncept 2 §5) */
  ponuka: '/ponuka',
  /** krok 5 zákazky – harmonogram prác a dodávok v nadväznostiach */
  harmonogram: '/harmonogram',
  /** nástroj Diktátor – termínovanie projektov, Gantt, plynulý kalendár a úlohy */
  diktator: '/diktator',
  /** otvorí alebo pripraví projekt Diktátora priamo z konkrétnej zákazky */
  diktatorZoZakazky: (id: string) => `/diktator?zakazka=${encodeURIComponent(id)}`,
  zakazky: '/zakazky',
  /** archív rozsiahlych projektov (Heksov roh, Poliklinika Lučenec a ďalšie viacpodlažné stavby) */
  projekty: '/projekty',
  projekt: (slug: string) => `/projekty/${slug}`,
  novyProjekt: '/projekty?novy=1',
  /** detail zákazky v evidencii (zákazku neaktivuje) */
  zakazka: (id: string) => `/zakazky/${id}`,
  /**
   * aktivuje zákazku (cookie) a otvorí krok 1 (Konfigurátory); s `verziaId` konkrétnu verziu (inak vždy poslednú),
   * s `ciel` namiesto kroku 1 Ponuku, Výmery alebo Harmonogram
   */
  otvoritZakazku: (id: string, { verziaId, ciel }: { verziaId?: string | null; ciel?: 'ponuka' | 'vymery' | 'harmonogram' } = {}) => {
    const parametre = new URLSearchParams({ ...(verziaId ? { verzia: verziaId } : {}), ...(ciel ? { ciel } : {}) }).toString()
    return `/zakazky/${id}/otvorit${parametre ? `?${parametre}` : ''}`
  },
  /** sprievodca s AI plánom (jeden zo zdrojov novej zákazky) */
  novy: '/novy',
  /** Prehľad zákaziek s otvoreným formulárom „Nová zákazka“ (navigácia, paleta, návrat zo sprievodcu) */
  novaZakazka: '/zakazky?nova=1',
  modul: (kod: string) => `/modul/${kod}`,
  /** účet (R20): pätička shellu a paleta Ctrl K */
  ucet: '/ucet',
  /** Správa (Koncept 2 §4); trasy jej obrazoviek sú v zozname `lib/pohlady/sprava.ts` */
  sprava: '/sprava',
} as const
