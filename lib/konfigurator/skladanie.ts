/**
 * Krok 3 Skladanie (Koncept 3 §4.4) – čisté funkcie postupu: kroky konfigurátora (sekcie), krok a pohľad v adrese
 * (`/modul/<kód>?krok=<n>`, `?pohlad=tabulka`), Späť / Ďalej cez kroky a zapnuté konfigurátory až na Ponuku, texty
 * tichého riadku nad nadpisom a stavu v spodnej lište, pravidlo plochy obrázka na kartách a interný riadok karty.
 * Peniaze počíta engine (`lib/kalkulacia`), tu sa iba formátujú.
 */
import type { Cislo, Sekcia } from '@/lib/kalkulacia'
import { eur, NB, pct, plural } from '@/lib/kalkulacia'
import { TRASY } from '@/lib/moduly'
import type { SekciaKonfiguratora } from '@/lib/sprava/typy'
import { krokyVyberu, stavKroku, type KrokVyberu, type SuhrnKroku } from './vyber'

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

export type NavigaciaKroku = { spat: CielKroku; dalej: CielKroku; textDalej: 'Ďalej' | 'Ďalší konfigurátor' | 'Na ponuku' }

/**
 * Spodná lišta (predloha `spat` / `dalej`): Späť = predošlý krok → posledný krok predošlého zapnutého konfigurátora
 * → Výmery; Ďalej = ďalší krok → („Ďalší konfigurátor“) prvý krok ďalšieho → („Na ponuku“) Ponuka. Konfigurátor,
 * ktorý medzi zapnutými nie je, ide ako posledný (Ďalej na Ponuku, Späť na Výmery).
 */
export function navigaciaKroku({ kod, index, pocetKrokov, zapnute }: { kod: string; index: number; pocetKrokov: number; zapnute: readonly string[] }): NavigaciaKroku {
  const poradie = zapnute.indexOf(kod)
  const predosly = poradie > 0 ? zapnute[poradie - 1] : undefined
  const dalsi = poradie >= 0 ? zapnute[poradie + 1] : undefined
  const spat: CielKroku =
    index > 0 ? { druh: 'krok', index: index - 1 } : predosly ? { druh: 'adresa', href: adresaSkladania(predosly, { krok: POSLEDNY_KROK }) } : { druh: 'adresa', href: TRASY.vymery }
  if (index < pocetKrokov - 1) return { spat, dalej: { druh: 'krok', index: index + 1 }, textDalej: 'Ďalej' }
  if (dalsi) return { spat, dalej: { druh: 'adresa', href: adresaSkladania(dalsi) }, textDalej: 'Ďalší konfigurátor' }
  return { spat, dalej: { druh: 'adresa', href: TRASY.ponuka }, textDalej: 'Na ponuku' }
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

/** „krok 3 zo 7“ */
export function poradieZPoctu(slovo: string, poradie: number, pocet: number): string {
  return `${slovo} ${poradie} ${zZo(pocet)} ${pocet}`
}

/**
 * Tichý riadok nad nadpisom kroku: „09 Batérie a sanita · krok 3 zo 7 · konfigurátor 2 zo 4“. Konfigurátor mimo
 * zapnutých (poradie 0) časť „konfigurátor …“ nemá.
 */
export type UdajeHlavicky = {
  cislo: number
  nazov: string
  index: number
  pocetKrokov: number
  /** poradie medzi zapnutými od 1; 0 = nie je zapnutý */
  poradieKonfiguratora: number
  pocetKonfiguratorov: number
}

/** Časti tichého riadku (na obrazovke sa zalamujú po častiach – „krok 3 zo 7“ sa nerozdelí). */
export function castiHlavicky({ cislo, nazov, index, pocetKrokov, poradieKonfiguratora, pocetKonfiguratorov }: UdajeHlavicky): string[] {
  const casti = [`${cisloKonfiguratora(cislo)} ${nazov}`, poradieZPoctu('krok', index + 1, pocetKrokov)]
  if (poradieKonfiguratora > 0) casti.push(poradieZPoctu('konfigurátor', poradieKonfiguratora, pocetKonfiguratorov))
  return casti
}

export function textHlavicky(u: UdajeHlavicky): string {
  return castiHlavicky(u).join(' · ')
}

/** Nadpis-otázka kroku: „WC – čo pôjde do ponuky?“ */
export function otazkaKroku(nazov: string): string {
  return `${nazov} – čo pôjde do ponuky?`
}

/**
 * Stav v spodnej lište: „09 · 436,13 € · 5 položiek“ (predaj konfigurátora bez DPH z enginu). Názov konfigurátora je
 * v tichom riadku nad nadpisom – v lište iba číslo, aby sa stav nezalamoval ani pri dlhom názve (čítačka dostane
 * názov skrytým textom, `components/modul/vyber/SpodnaListaSkladania`).
 */
export function castiStavu({ cislo, predaj, pocet }: { cislo: number; predaj: Cislo; pocet: number }): { cislo: string; zvysok: string } {
  return { cislo: cisloKonfiguratora(cislo), zvysok: ` · ${eur(predaj)} · ${plural(pocet, 'položka', 'položky', 'položiek')}` }
}

export function textStavu(u: { cislo: number; predaj: Cislo; pocet: number }): string {
  const c = castiStavu(u)
  return c.cislo + c.zvysok
}

/** Riadok kroku v prehľade krokov: počet a suma, upozornenie, alebo „Nič nevybrané“. */
export function textKrokuPrehladu(s: SuhrnKroku): { text: string; upozornenie: boolean } {
  const stav = stavKroku(s)
  if (stav === 'prazdna') return { text: 'Nič nevybrané', upozornenie: false }
  const zaklad = `${plural(s.pocet, 'položka', 'položky', 'položiek')} · ${eur(s.predaj)}`
  if (stav === 'vybrane') return { text: zaklad, upozornenie: false }
  const chyba = [s.bezCeny > 0 ? `${s.bezCeny}${NB}bez ceny` : null, s.bezMnozstva > 0 ? `${s.bezMnozstva}${NB}bez množstva` : null].filter(Boolean).join(' · ')
  return { text: s.pocet > 0 ? `${zaklad} · ${chyba}` : chyba, upozornenie: true }
}

// ---------------------------------------------------------------------------------------------------------------
// Karty
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pravidlo plochy obrázka v kroku: ak má obrázok aspoň jedna karta zobrazeného zoznamu, plochu (obrázok alebo tichú
 * zástupnú plochu) majú všetky karty; inak žiadna – karty bez obrázkov sú nižšie.
 */
export function maPlochuObrazka(obrazky: readonly (unknown | null | undefined)[]): boolean {
  return obrazky.some((o) => o !== null && o !== undefined)
}

/** Režim ceny na interný riadok karty (položka cenníka aj položka zákazky). */
export type RezimInternych = 'inherit' | 'own' | 'fixed' | 'list' | 'bezCeny'

/**
 * Interný riadok karty (iba so zapnutými internými údajmi): „nákup 27,68 € · prirážka 20,0 % · IBV“; pri cenníku
 * s rabatom „rabat 10,0 %“, pri pevnej cene „pevná predajná cena“; bez nákupu „bez nákupnej ceny“.
 */
export function textInternych({
  rezim,
  nakupMj,
  prirazka,
  rabat,
  dodavatel,
}: {
  rezim: RezimInternych
  nakupMj: Cislo | null
  prirazka: Cislo | null
  rabat: Cislo | null
  dodavatel?: string | null
}): string {
  const casti = [nakupMj === null ? 'bez nákupnej ceny' : `nákup ${eur(nakupMj)}`]
  if (rezim === 'list') casti.push(`rabat ${pct(rabat ?? '0')}`)
  else if (rezim === 'fixed') casti.push('pevná predajná cena')
  else if (rezim !== 'bezCeny' && prirazka !== null) casti.push(`prirážka ${pct(prirazka)}`)
  const d = dodavatel?.trim()
  if (d) casti.push(d)
  return casti.join(' · ')
}
