/**
 * Položky príkazovej palety (Ctrl K) a ich filtrovanie – čisté funkcie.
 *
 * Paleta zodpovedá ceste Konceptu 3 (§3, §4.8): Zákazky a Nová zákazka, kroky otvorenej zákazky 1 – 4 a jej
 * konfigurátory (zapnuté, v poradí skladania), obrazovky Správy po skupinách menu, Môj účet a Odhlásiť sa. Rozcestník
 * a Zhrnutie v nej už nie sú. Ďalšie položky (položky konfigurátorov od 2 znakov dopytu, akcie obrazoviek) pridávajú
 * obrazovky cez `usePolozkyPalety` z components/shell/PaletaProvider.
 */
import { cisloNaDveMiesta, MODULY, TRASY, type Skupina } from './moduly'
import { norm } from './kalkulacia/format'
import type { Rozpocet } from './kalkulacia'
import { dlazdiceModulu, maVyskyt, platiStav } from './kalkulacia/konfigurator/generuj'
import { pracaExistuje, praceZdrojov, zdrojeDefinicie, zdrojeGenerovania } from './kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora, ZdrojPrac } from './kalkulacia/konfigurator/typy'
import { definiciaModulu, jeDynamicky, type KonfiguratoryZakazky } from './konfigurator/ciel'
import { adresaSkladania } from './konfigurator/skladanie'

/** Kam položka vedie: trasa (Link/router) alebo akcia v aplikácii. */
export type CielPalety =
  | { href: string; /** false = neposúvať dokument */ scroll?: boolean }
  | { akcia: () => void }

export type PolozkaPalety = {
  /** Jedinečný kľúč (aj id voľby v zozname). */
  id: string
  /** Štítok vľavo: číslo kroku alebo konfigurátora, „+“, „≡“, iniciály … */
  tag: string
  /** Hlavný text. */
  nazov: string
  /** Druh vpravo: „Krok zákazky“, „Konfigurátor zákazky“, „Správa · Cenník“, „Položka · Dvere“ … */
  druh: string
  /** Ďalšie slová, podľa ktorých sa položka nájde (napr. „správa cenník“ pri obrazovkách Správy). */
  kluceHladania?: string
  /**
   * Skupina konfigurátora – v rozhraní sa už nepoužíva (Koncept 3 §2: žiadne farby skupín); ostáva nepovinná, aby
   * položky, ktoré pridávajú obrazovky, nemuseli meniť tvar.
   */
  skupina?: Skupina
  /** Položka sa ukáže až od tohto počtu znakov dopytu (obrazovky Správy a účet: 1, položky konfigurátorov: 2). */
  odZnakov?: number
  ciel: CielPalety
}

/** Najviac toľko riadkov palety naraz (zoznam sa posúva). */
export const MAX_POLOZIEK_PALETY = 24

/**
 * Základ palety: Zákazky a (rola, ktorá smie zakladať – Len na čítanie nie) Nová zákazka – otvorí krátky dialóg na
 * Zákazkách (ten istý ako tlačidlo).
 */
export function zakladnePolozkyPalety({ novy = true }: { novy?: boolean } = {}): PolozkaPalety[] {
  return [
    { id: 'dashboard', tag: '⌂', nazov: 'Dashboard', druh: 'Obrazovka', kluceHladania: 'domov prehľad', ciel: { href: TRASY.dashboard } },
    { id: 'zakazky', tag: '≡', nazov: 'Zákazky', druh: 'Obrazovka', ciel: { href: TRASY.zakazky } },
    {
      id: 'projekty',
      tag: '▦',
      nazov: 'Rozsiahle projekty',
      druh: 'Obrazovka',
      kluceHladania: 'archív budovy heksov roh poliklinika lučenec milan',
      ciel: { href: TRASY.projekty },
    },
    { id: 'diktator', tag: 'DI', nazov: 'Diktátor', druh: 'Obrazovka', kluceHladania: 'termínovanie gantt kalendár projekty úlohy', ciel: { href: TRASY.diktator } },
    ...(novy ? [{ id: 'novy', tag: '+', nazov: 'Nová zákazka', druh: 'Akcia', kluceHladania: 'založiť', ciel: { href: TRASY.novaZakazka } } as const] : []),
  ]
}

/** Kroky zákazky v palete – rovnaké názvy ako kroky v bočnom paneli (a v páse krokov na mobile). */
const KROKY_PALETY = [
  { cislo: 1, nazov: 'Konfigurátory', href: () => TRASY.konfiguratory },
  { cislo: 2, nazov: 'Výmery', href: () => TRASY.vymery },
  { cislo: 3, nazov: 'Skladanie', href: (prvy: string | null) => (prvy ? TRASY.modul(prvy) : TRASY.konfiguratory) },
  { cislo: 4, nazov: 'Ponuka', href: () => TRASY.ponuka },
  { cislo: 5, nazov: 'Harmonogram', href: () => TRASY.harmonogram },
] as const

/**
 * Otvorená zákazka v palete: jej štyri kroky (krok 3 „Skladanie“ vedie na prvý zapnutý konfigurátor – `skladanie`,
 * bez neho na krok 1) a jej zapnuté konfigurátory v poradí skladania (kódy z obchodu rozpočtu).
 */
export function polozkyZakazkyVPalete({ skladanie, konfiguratory }: { skladanie: string | null; konfiguratory: readonly string[] }): PolozkaPalety[] {
  const kroky: PolozkaPalety[] = KROKY_PALETY.map((k) => ({
    id: `krok-${k.cislo}`,
    tag: String(k.cislo),
    nazov: k.nazov,
    druh: 'Krok zákazky',
    kluceHladania: 'krok',
    ciel: { href: k.href(skladanie) },
  }))
  const moduly: PolozkaPalety[] = konfiguratory.flatMap((kod) => {
    const m = MODULY.find((x) => x.kod === kod)
    return m ? [{ id: `modul-${m.cislo}`, tag: cisloNaDveMiesta(m.cislo), nazov: m.nazov, druh: 'Konfigurátor zákazky', kluceHladania: 'konfigurátor', ciel: { href: TRASY.modul(m.kod) } }] : []
  })
  return [...kroky, ...moduly]
}

/** Druh dlaždice v palete: „Dlaždica · Stavba – práca“ (skupina „Dlaždice konfigurátorov“). */
export const DRUH_DLAZDICE = 'Dlaždica'

/**
 * Stav zdroja z tých istých volieb a zapnutia ako minule = ten istý objekt: práce zdroja (`praceZdroja`) sa pamätajú
 * podľa objektu zdroja, paleta sa prepočíta pri každej zmene zákazky – generátor 01 tak nebeží znova pri zmene, ktorá
 * 01 nemení. Kľúč = voľby modulu (nemenné v obchode).
 */
const pamatZdrojov = new WeakMap<object, ZdrojPrac>()

function zdrojePalety(rozpocet: Pick<Rozpocet, 'moduly'>, k: KonfiguratoryZakazky, definicia: DefiniciaKonfiguratora): Record<string, ZdrojPrac> {
  const zdroje = zdrojeGenerovania(rozpocet, k.definicie, definicia)
  for (const [kod, z] of Object.entries(zdroje)) {
    if (z.konfig === null) continue
    const minule = pamatZdrojov.get(z.konfig)
    if (minule && minule.zapnuty === z.zapnuty && minule.definicia === z.definicia) zdroje[kod] = minule
    else pamatZdrojov.set(z.konfig, z)
  }
  return zdroje
}

/**
 * Dlaždice dynamických konfigurátorov v palete (docs/KONFIGURATOR-DYNAMICKY.md §6.5): zapnuté moduly s definíciou
 * (voľby alebo aktívna revízia), v poradí modulov a krokov definície – „Dlažba“ s druhom „Dlaždica · Stavba – práca“,
 * hľadá sa aj podľa názvu kroku. Detaily kroku („Jolly hrana“ pri obklade) iba pri splnenej podmienke, vlastné práce
 * zákazky pod svojím krokom; „Vlastná práca“ (formulár) nie. Výber otvorí konfigurátor na kroku dlaždice (`?krok=<n>`).
 * Od 2 znakov dopytu ako položky konfigurátorov.
 *
 * Materiál z prác (02, docs/KONFIGURATOR-MATERIAL.md §9): skupina iba vtedy, keď jej práca v zákazke je (stav zdrojov
 * zákazky – vypnutý zdroj nemá práce), inak by paleta otvorila krok bez dlaždice; Ostatný materiál ako iné dlaždice.
 */
export function dlazdiceVPalete(rozpocet: Pick<Rozpocet, 'moduly' | 'miestnosti' | 'vypocetMiestnosti'>, k: KonfiguratoryZakazky): PolozkaPalety[] {
  return MODULY.flatMap((katalog) => {
    const m = rozpocet.moduly.find((x) => x.kod === katalog.kod)
    if (!m || !m.zapnuty || !jeDynamicky(m, k)) return []
    const definicia = definiciaModulu(m, k)
    if (!definicia) return []
    const konfig = m.konfig ?? { dlazdice: {}, vlastneDlazdice: [] }
    const indexy = new Map(definicia.kroky.map((x, i) => [x.id, i]))
    const prace = zdrojeDefinicie(definicia).length > 0 ? praceZdrojov(definicia, zdrojePalety(rozpocet, k, definicia), rozpocet.miestnosti, rozpocet.vypocetMiestnosti).prace : null
    return dlazdiceModulu(definicia, konfig)
      .filter((x) => !x.detail || (x.krok.detaily !== null && platiStav(definicia, konfig, x.krok.detaily.podmienka)))
      // skrytá dlaždica (Správa) sa v palete neponúka, okrem zapnutej – zákazka si ju nechala
      .filter((x) => x.dlazdica.skryta !== true || maVyskyt(konfig, x.dlazdica.id))
      .filter((x) => prace === null || pracaExistuje(x.dlazdica, prace))
      .map((x) => ({
        id: `dlazdica-${katalog.kod}-${x.dlazdica.id}`,
        tag: cisloNaDveMiesta(katalog.cislo),
        nazov: x.dlazdica.nazov,
        druh: `${DRUH_DLAZDICE} · ${katalog.nazov}`,
        kluceHladania: x.krok.nazov,
        skupina: katalog.skupina,
        odZnakov: 2,
        ciel: { href: adresaSkladania(katalog.kod, { krok: indexy.get(x.krok.id) ?? 0 }) },
      }))
  })
}

/** Iniciály mena na štítok „Môj účet“: „Eva Nováková“ → „EN“, jedno slovo → prvé dve písmená. */
export function inicialy(meno: string): string {
  const slova = meno.trim().split(/\s+/).filter(Boolean)
  if (slova.length === 0) return '@'
  const text = slova.length === 1 ? (slova[0] as string).slice(0, 2) : (slova[0] as string)[0]! + (slova.at(-1) as string)[0]!
  return text.toLocaleUpperCase('sk')
}

/**
 * Účet v palete (R20): „Môj účet“ a „Odhlásiť sa“. Ukážu sa až pri hľadaní (od 1 znaku) – prázdna paleta ukazuje
 * cestu zákazky. Obrazovky Správy pridáva `polozkySpravyVPalete` (lib/pohlady/sprava.ts) podľa roly.
 */
export function polozkyUctu({ meno, odhlasit }: { meno: string; odhlasit: () => void }): PolozkaPalety[] {
  const spolocne = { druh: 'Účet', odZnakov: 1 } as const
  return [
    { ...spolocne, id: 'ucet', tag: inicialy(meno), nazov: 'Môj účet', kluceHladania: 'heslo', ciel: { href: TRASY.ucet } },
    { ...spolocne, id: 'odhlasit', tag: '→', nazov: 'Odhlásiť sa', ciel: { akcia: odhlasit } },
  ]
}

/**
 * Filtrovanie: `norm(štítok + názov + kľúče hľadania)` obsahuje `norm(dopyt)`; prázdny dopyt = všetko (okrem
 * položiek s `odZnakov`), najviac `max` výsledkov v pôvodnom poradí.
 */
export function filtrujPaletu(polozky: readonly PolozkaPalety[], dopyt: string, max = MAX_POLOZIEK_PALETY): PolozkaPalety[] {
  const q = norm(dopyt.trim())
  return polozky
    .filter((p) => (p.odZnakov === undefined || q.length >= p.odZnakov) && (!q || norm(`${p.tag} ${p.nazov} ${p.kluceHladania ?? ''}`).includes(q)))
    .slice(0, max)
}

/** Posun aktívnej položky šípkami – cyklicky. */
export function posunAktivnu(aktivna: number, pocet: number, smer: 1 | -1): number {
  if (pocet <= 0) return 0
  return (aktivna + smer + pocet) % pocet
}
