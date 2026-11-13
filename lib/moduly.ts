/**
 * Katalóg konfigurátorov (modulov) a ich skupín – statické údaje z dizajnu.
 *
 * Názvy, skupiny, farby štítkov a azimuty 3D sú z Main.dc.html (GROUPS Main:890–895, MODS Main:897–917),
 * kódy modulov podľa rozhodnutia R19 v docs/ANALYZA.md. Čísla 1–18 podľa hárku Zhrnutie, 19 = Zhrnutie.
 * Sumy a stavy modulov sem nepatria – tie dodá dátová vrstva a engine. Predvolené popisy dlaždíc sú tu (Koncept 2
 * §7.1); popis z nastavenia konfigurátora v Správe má prednosť.
 */

/** Skupina konfigurátorov = farebný rozsah `data-g` (tokeny --g, --g-ink, --g-soft). */
export type Skupina = 'stavba' | 'povrchy' | 'interier' | 'rezia'

export type SkupinaKatalog = {
  kluc: Skupina
  nazov: string
  /** Čísla modulov v poradí dizajnu (pás skupín, rozcestník). */
  moduly: readonly number[]
  /** Farba 3D štítku (odtieň -ink zo svetlého režimu, v oboch režimoch rovnaká). */
  farbaStitku: string
  /** Azimut kamery 3D makety v radiánoch. */
  azimut: number
}

export type ModulKatalog = {
  cislo: number
  kod: string
  nazov: string
  skupina: Skupina
}

export const SKUPINY: readonly SkupinaKatalog[] = [
  { kluc: 'stavba', nazov: 'Stavebné práce a inštalácie', moduly: [1, 2, 3, 4, 17], farbaStitku: '#3550E6', azimut: 0 },
  { kluc: 'povrchy', nazov: 'Povrchy, okná a dvere', moduly: [5, 6, 7, 8, 9, 11], farbaStitku: '#C2185B', azimut: 5.6 },
  { kluc: 'interier', nazov: 'Interiér a vybavenie', moduly: [10, 12, 13, 14, 15, 16], farbaStitku: '#0B7D59', azimut: 0.85 },
  { kluc: 'rezia', nazov: 'Réžia a súhrn', moduly: [18], farbaStitku: '#6D3FE0', azimut: 3.9 },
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

/**
 * Predvolený krátky popis dlaždice na rozcestníku (Koncept 2 §7.1): čo sa v konfigurátore skladá – jedna veta, na
 * dlaždici najviac dva riadky. Podľa krokov (šablóny sekcií) a položiek cenníka vzorovej zákazky. Popis vyplnený
 * v nastavení konfigurátora (Správa → Konfigurátory) má prednosť; tento sa použije, keď tam popis nie je.
 */
export const POPISY_MODULOV: Readonly<Record<string, string>> = {
  'stavba-praca': 'Búracie, murárske, maliarske a obkladačské práce.',
  'stavba-material': 'Murivo, sadrokartón, omietky, farby a inštalačný materiál.',
  zdravotechnika: 'Voda, kanalizácia, montáž sanity a ústredné kúrenie.',
  elektroinstalacia: 'Káble, rozvádzač, zásuvky a vypínače, elektromontáže.',
  podlaha: 'Laminát, podložka, soklové a prechodové lišty.',
  kamenarstvo: 'Dosky a prvky z technického či prírodného kameňa.',
  okna: 'Plastové okná s montážou a demontážou pôvodných.',
  kovovyroba: 'Kovové prvky na mieru – háčiky, rámy a zrkadlá.',
  'baterie-sanita-obklad-dlazba-radiatory': 'Obklady a dlažby, umývadlá, sprchy, vane, WC a radiátory.',
  svietidla: 'Stropné, závesné a nástenné svietidlá a LED pásy.',
  dvere: 'Vstupné a interiérové dvere, zárubne, púzdra a kovanie.',
  'drez-bateria-a-vybavenie-kuchyne': 'Kuchynský drez, batéria a košový systém.',
  'vstavany-nabytok': 'Kuchynská linka, skrine a nábytok na mieru.',
  elektrospotrebice: 'Vstavaná rúra, varná doska, chladnička a práčka.',
  calunenie: 'Čalúnené panely a postele na mieru s dopravou.',
  mobiliar: 'Stoly, stoličky, sedačky, koberce, tapety a doplnky.',
  klimatizacie: 'Rozvody, konzoly, kondenzát a montáž klimatizácií.',
  'rezijne-naklady': 'Koordinácia prác, dohľad na stavbe a odovzdanie stavby.',
}

/** Predvolený popis dlaždice konfigurátora (neznámy kód → prázdny reťazec). */
export function predvolenyPopis(kod: string): string {
  return POPISY_MODULOV[kod] ?? ''
}

/** Zhrnutie je v dizajne „modul 19“ v tom istom prekrytí (ikona 19, skupina réžia). */
export const ZHRNUTIE = { cislo: 19, nazov: 'Zhrnutie', skupina: 'rezia' } as const satisfies Omit<ModulKatalog, 'kod'>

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
  rozcestnik: '/',
  vymery: '/vymery',
  /**
   * Výmery zákazky s návratom do konfigurátora (`z` = kód modulu, `polozka` = položka, pri ktorej sa výmera hľadala,
   * `mj` = jednotka novej výmery, `zostava` = zostava, ktorej panel bol otvorený): stránka ukáže „Späť do
   * konfigurátora“ a vráti sa na tú istú položku s výberom „z výmery“, alebo do znova otvoreného panela zostavy.
   */
  vymeryZKonfiguratora: (kod: string, { polozka, mj, zostava }: { polozka?: string; mj?: string; zostava?: string } = {}) => {
    const p = new URLSearchParams({ z: kod, ...(polozka ? { polozka } : {}), ...(zostava ? { zostava } : {}), ...(mj ? { mj } : {}) })
    return `/vymery?${p.toString()}`
  },
  /** zaniknuté Zhrnutie – trvalo presmeruje na Ponuku (Koncept 3 §4.5) */
  zhrnutie: '/zhrnutie',
  /** ponuka pre klienta aktívnej zákazky a verzie (Koncept 2 §5) */
  ponuka: '/ponuka',
  zakazky: '/zakazky',
  /** detail zákazky v evidencii (zákazku neaktivuje) */
  zakazka: (id: string) => `/zakazky/${id}`,
  /**
   * aktivuje zákazku (cookie) a otvorí rozcestník; s `verziaId` konkrétnu verziu (inak vždy poslednú),
   * s `ciel` namiesto rozcestníka Ponuku alebo Výmery
   */
  otvoritZakazku: (id: string, { verziaId, ciel }: { verziaId?: string | null; ciel?: 'ponuka' | 'vymery' } = {}) => {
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

/** Trasa, ktorá sa vykresľuje v prekrytí nad rozcestníkom (R13). */
export function jeTrasaPrekrytia(cesta: string): boolean {
  return cesta === TRASY.zhrnutie || cesta.startsWith('/modul/')
}

/**
 * Či má navigácia z `z` na `na` nechať dokument na mieste (`<Link scroll={false}>`):
 * pri otvorení prekrytia a pri návrate z prekrytia na rozcestník (rozcestník pod ním drží polohu).
 */
export function bezPosunuDokumentu(z: string, na: string): boolean {
  return jeTrasaPrekrytia(na) || (na === TRASY.rozcestnik && jeTrasaPrekrytia(z))
}
