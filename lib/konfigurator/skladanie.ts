/**
 * Krok 3 Skladanie (Vzhľad B §4.4) – čisté funkcie postupu: kroky konfigurátora (sekcie = záložky), krok a pohľad
 * v adrese (`/modul/<kód>?krok=<n>`, `?pohlad=tabulka`), Späť / Ďalej cez kroky a zapnuté konfigurátory až na Ponuku
 * s textom hlavného tlačidla („Ďalej: Maliarske“), pravidlo náhľadu obrázka v tabuľke položiek a interné údaje riadku.
 * Peniaze počíta engine (`lib/kalkulacia`), tu sa iba formátujú.
 */
import type { Cislo, Sekcia } from '@/lib/kalkulacia'
import { eur, pct, plural } from '@/lib/kalkulacia'
import { modulPodlaKodu, TRASY } from '@/lib/moduly'
import type { SekciaKonfiguratora } from '@/lib/sprava/typy'
import { krokyVyberu, type KrokVyberu } from './vyber'

// ---------------------------------------------------------------------------------------------------------------
// Pohľad a krok v adrese
// ---------------------------------------------------------------------------------------------------------------

/** Pohľad konfigurátora: Skladanie krok za krokom (predvolené) alebo Tabuľka (vedľajší pohľad, `?pohlad=tabulka`). */
export type Pohlad = 'skladanie' | 'tabulka'

/** Hodnota `?krok=`, ktorá znamená posledný krok konfigurátora (Späť z prvého kroku ďalšieho konfigurátora). */
export const POSLEDNY_KROK = 'posledny'

type HodnotaAdresy = string | string[] | null | undefined

const prva = (h: HodnotaAdresy): string | undefined => (Array.isArray(h) ? h[0] : (h ?? undefined))

/** Pohľad z adresy: `tabulka` = Tabuľka, čokoľvek iné (aj zrušené „Pre klienta“) = Skladanie. */
export function pohladZAdresy(hodnota: HodnotaAdresy): Pohlad {
  return prva(hodnota) === 'tabulka' ? 'tabulka' : 'skladanie'
}

/**
 * Index kroku (od 0) z `?krok=<n>` (n od 1): bez hodnoty, nečíslo, 0, desatinné alebo väčšie než počet krokov = prvý
 * krok; `posledny` = posledný krok.
 */
export function krokZAdresy(hodnota: HodnotaAdresy, pocetKrokov: number): number {
  const h = prva(hodnota)
  if (pocetKrokov <= 0 || h === undefined) return 0
  if (h === POSLEDNY_KROK) return pocetKrokov - 1
  if (!/^[1-9]\d{0,3}$/.test(h)) return 0
  const n = Number(h)
  return n <= pocetKrokov ? n - 1 : 0
}

/**
 * Adresa skladania alebo tabuľky konfigurátora: prvý krok bez parametra (`/modul/dvere`), ďalší `?krok=3`, posledný
 * krok iného konfigurátora `?krok=posledny`, tabuľka `?pohlad=tabulka` (bez kroku).
 */
export function adresaSkladania(kod: string, { krok = 0, pohlad = 'skladanie' }: { krok?: number | typeof POSLEDNY_KROK; pohlad?: Pohlad } = {}): string {
  if (pohlad === 'tabulka') return `${TRASY.modul(kod)}?pohlad=tabulka`
  if (krok === POSLEDNY_KROK) return `${TRASY.modul(kod)}?krok=${POSLEDNY_KROK}`
  return krok > 0 ? `${TRASY.modul(kod)}?krok=${krok + 1}` : TRASY.modul(kod)
}

// ---------------------------------------------------------------------------------------------------------------
// Kroky a konfigurátory
// ---------------------------------------------------------------------------------------------------------------

/**
 * Kroky skladania = kroky výberu (`krokyVyberu`: sekcie cenníka v poradí šablóny, potom sekcie zákazky mimo nich).
 * Konfigurátor bez cenníka aj bez sekcií má jeden krok s názvom konfigurátora – vlastná položka v ňom založí sekciu
 * toho názvu (a z nej je potom ten istý prvý krok).
 */
export function krokySkladania(cennik: readonly SekciaKonfiguratora[] | null, sekcie: readonly Sekcia[], nazovModulu: string): KrokVyberu[] {
  const kroky = krokyVyberu(cennik, sekcie)
  return kroky.length > 0 ? kroky : [{ id: 'modul', nazov: nazovModulu, sekciaId: null, klucCennika: null, cennik: [] }]
}

/** Index kroku so sekciou zákazky `sekciaId`; -1 = taký krok nie je. */
export function indexKrokuSekcie(kroky: readonly Pick<KrokVyberu, 'sekciaId'>[], sekciaId: string): number {
  return kroky.findIndex((k) => k.sekciaId === sekciaId)
}

/** Zapnuté konfigurátory zákazky v poradí modulov (výsledok enginu `poradieModulov`, ostatné za nimi). */
export function zapnuteKonfiguratory(moduly: readonly { kod: string; zapnuty: boolean }[], poradie: readonly string[]): string[] {
  const zapnute = moduly.filter((m) => m.zapnuty).map((m) => m.kod)
  const mnozina = new Set(zapnute)
  const vPoradi = poradie.filter((k) => mnozina.has(k))
  return [...vPoradi, ...zapnute.filter((k) => !vPoradi.includes(k))]
}

/** Cieľ Späť / Ďalej: krok tohto konfigurátora (bez načítania stránky), alebo adresa (iný konfigurátor, Výmery, Ponuka). */
export type CielKroku = { druh: 'krok'; index: number } | { druh: 'adresa'; href: string }

export type NavigaciaKroku = {
  spat: CielKroku
  dalej: CielKroku
  /** čo nasleduje: ďalší krok (sekcia) tohto konfigurátora, prvý krok ďalšieho konfigurátora alebo Ponuka */
  coDalej: { druh: 'krok'; index: number } | { druh: 'konfigurator'; kod: string } | { druh: 'ponuka' }
}

/**
 * Spodná lišta (predloha `spat` / `dalej`): Späť = predošlý krok → posledný krok predošlého zapnutého konfigurátora
 * → Výmery; Ďalej = ďalší krok → („Ďalší konfigurátor“) prvý krok ďalšieho → („Na ponuku“) Ponuka. Konfigurátor,
 * ktorý medzi zapnutými nie je, ide ako posledný (Ďalej na Ponuku, Späť na Výmery). `viditelne` = indexy krokov, ktoré
 * sa kreslia (materiál z prác skryje kroky bez prác – docs/KONFIGURATOR-MATERIAL.md §6): Späť a Ďalej skryté kroky
 * preskočia; vynechané = všetky kroky.
 */
export function navigaciaKroku({
  kod,
  index,
  pocetKrokov,
  zapnute,
  viditelne,
}: {
  kod: string
  index: number
  pocetKrokov: number
  zapnute: readonly string[]
  viditelne?: readonly number[]
}): NavigaciaKroku {
  const poradie = zapnute.indexOf(kod)
  const predosly = poradie > 0 ? zapnute[poradie - 1] : undefined
  const dalsi = poradie >= 0 ? zapnute[poradie + 1] : undefined
  const kroky = viditelne ?? Array.from({ length: pocetKrokov }, (_, i) => i)
  const pred = kroky.filter((i) => i < index && i >= 0).at(-1)
  const po = kroky.find((i) => i > index && i < pocetKrokov)
  const spat: CielKroku =
    pred !== undefined ? { druh: 'krok', index: pred } : predosly ? { druh: 'adresa', href: adresaSkladania(predosly, { krok: POSLEDNY_KROK }) } : { druh: 'adresa', href: TRASY.vymery }
  if (po !== undefined) return { spat, dalej: { druh: 'krok', index: po }, coDalej: { druh: 'krok', index: po } }
  if (dalsi) return { spat, dalej: { druh: 'adresa', href: adresaSkladania(dalsi) }, coDalej: { druh: 'konfigurator', kod: dalsi } }
  return { spat, dalej: { druh: 'adresa', href: TRASY.ponuka }, coDalej: { druh: 'ponuka' } }
}

/**
 * Text hlavného tlačidla spodnej lišty (Vzhľad B §4.4 – s názvom toho, čo nasleduje): „Ďalej: Maliarske“ (ďalšia
 * sekcia), na poslednej sekcii „Ďalej: Podlaha“ (ďalší zapnutý konfigurátor), na úplnom konci „Ďalej: Ponuka“.
 */
export function textDalej(co: NavigaciaKroku['coDalej'], kroky: readonly Pick<KrokVyberu, 'nazov'>[]): string {
  if (co.druh === 'krok') return `Ďalej: ${kroky[co.index]?.nazov ?? 'ďalší krok'}`
  if (co.druh === 'konfigurator') return `Ďalej: ${modulPodlaKodu(co.kod)?.nazov ?? 'ďalší konfigurátor'}`
  return 'Ďalej: Ponuka'
}

// ---------------------------------------------------------------------------------------------------------------
// Texty
// ---------------------------------------------------------------------------------------------------------------

/** Číslo konfigurátora na dve miesta („09“). */
export function cisloKonfiguratora(cislo: number): string {
  return String(cislo).padStart(2, '0')
}

/** Genitív čísloviek 1 – 19 podľa prvej hlásky: „zo“ pred štyroch, šiestich, siedmich, štrnástich, šestnástich, sedemnástich. */
const ZO_DO_DVADSAT = new Set([4, 6, 7, 14, 16, 17])
/** desiatky 20 – 90 (štyridsiatich, šesťdesiatich, sedemdesiatich) a stovky (sto, štyristo, šesťsto, sedemsto) */
const ZO_DESIATKY = new Set([4, 6, 7])
const ZO_STOVKY = new Set([1, 4, 6, 7])

/**
 * Predložka pred počtom („krok 3 zo 7“, „konfigurátor 2 zo 4“, „krok 1 z 5“): „zo“, keď sa číslovka v genitíve
 * začína na s / š (siedmich, štyroch, šiestich, sto …), inak „z“. Počty do 999.
 */
export function zZo(n: number): 'z' | 'zo' {
  const x = Math.abs(Math.trunc(n))
  if (x >= 100) return ZO_STOVKY.has(Math.trunc(x / 100) % 10) ? 'zo' : 'z'
  if (x >= 20) return ZO_DESIATKY.has(Math.trunc(x / 10)) ? 'zo' : 'z'
  return ZO_DO_DVADSAT.has(x) ? 'zo' : 'z'
}

/**
 * Stav v spodnej lište (predloha: „V tomto konfigurátore **2 položky** · **479,02 €**“) – počet položiek a predaj
 * konfigurátora bez DPH z enginu.
 */
export function castiStavu({ predaj, pocet }: { predaj: Cislo; pocet: number }): { polozky: string; suma: string } {
  return { polozky: plural(pocet, 'položka', 'položky', 'položiek'), suma: eur(predaj) }
}

// ---------------------------------------------------------------------------------------------------------------
// Tabuľka položiek
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pravidlo náhľadu obrázka v tabuľke položiek (a v paneli zostavy): ak má obrázok aspoň jedna položka zobrazeného
 * zoznamu, majú miesto na náhľad (40 px) všetky riadky – bez obrázka prázdne miesto tej istej šírky; inak žiadny.
 */
export function maPlochuObrazka(obrazky: readonly (unknown | null | undefined)[]): boolean {
  return obrazky.some((o) => o !== null && o !== undefined)
}

/** Režim ceny na interné údaje riadku (položka cenníka aj položka zákazky). */
export type RezimInternych = 'inherit' | 'own' | 'fixed' | 'list' | 'bezCeny'

/**
 * Interné údaje riadku (iba so zapnutými internými údajmi): „nákup 27,68 € · prirážka 20,0 % · IBV“; pri cenníku
 * s rabatom „rabat 10,0 %“, pri pevnej cene „pevná predajná cena“; bez nákupu „bez nákupnej ceny“. `bezNakupu` =
 * bez prvej časti (tabuľka položiek má nákup / MJ vo vlastnom stĺpci a pod ním iba zvyšok: „prirážka 20,0 % · IBV“).
 */
export function textInternych({
  rezim,
  nakupMj,
  prirazka,
  rabat,
  dodavatel,
  bezNakupu = false,
}: {
  rezim: RezimInternych
  nakupMj: Cislo | null
  prirazka: Cislo | null
  rabat: Cislo | null
  dodavatel?: string | null
  bezNakupu?: boolean
}): string {
  const casti = bezNakupu ? [] : [nakupMj === null ? 'bez nákupnej ceny' : `nákup ${eur(nakupMj)}`]
  if (rezim === 'list') casti.push(`rabat ${pct(rabat ?? '0')}`)
  else if (rezim === 'fixed') casti.push('pevná predajná cena')
  else if (rezim !== 'bezCeny' && prirazka !== null) casti.push(`prirážka ${pct(prirazka)}`)
  const d = dodavatel?.trim()
  if (d) casti.push(d)
  return casti.join(' · ')
}
