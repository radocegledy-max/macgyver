/**
 * Texty čísel pre náhľad pre klienta aj PDF (jedno miesto, aby oba výstupy ukazovali to isté).
 * Formát podľa dizajnu (Main:1763, docs/analyza/dizajn.md §5.1). Iba formátovanie – nič sa tu nepočíta.
 * Bez závislosti na serveri (používa ho aj komponent ClientPreview).
 */
import { eur, fcislo, fd, fpr, fq, mjL, NB } from '@/lib/kalkulacia'
import type { Cislo } from '@/lib/kalkulacia'
import { d, STO } from '@/lib/kalkulacia/desatinne'
import type { PolozkaPreKlienta, UdajPreKlienta } from './typy'

const POMLCKA = '—'

/** Zástupné texty (Handoff §6, PROMPT bod 0.4 a 3.11) – ostávajú viditeľné, kým údaj chýba. */
export const ZASTUPNE = {
  logo: '[LOGO FIRMY]',
  nazovFirmy: '[NÁZOV FIRMY]',
  adresaFirmy: '[ADRESA FIRMY]',
  ico: '[IČO]',
  dic: '[DIČ]',
  icDph: '[IČ DPH]',
  cisloPonuky: '[ČÍSLO PONUKY]',
  klient: '[KLIENT]',
  adresa: '[ADRESA]',
  zaciatok: '[ZAČIATOK]',
  ukoncenie: '[UKONČENIE]',
} as const

/** Množstvo s MJ: „72,80 m²“, „2 ks“; bez množstva „— ks“. */
export function textMnozstva(p: Pick<PolozkaPreKlienta, 'mnozstvo' | 'mj'>): string {
  return `${fq(p.mnozstvo, p.mj) || POMLCKA}${NB}${mjL(p.mj)}`
}

/** Cena za MJ: „4,80 €“, „27,5760 €“; bez ceny „—“. */
export function textCenyMj(cena: Cislo | null): string {
  return cena === null ? POMLCKA : `${fpr(cena)}${NB}€`
}

/** Suma: „8 893,58 €“; bez sumy „—“. */
export function textSumy(suma: Cislo | null): string {
  return eur(suma)
}

/**
 * Oddeľovač krátkych údajov položky v jednom riadku („Miestnosť 1.02 · Výrobca RAKO“): bodka ostáva pri
 * predchádzajúcej hodnote, riadok sa zalomí až za ňou.
 */
export const ODDELOVAC_UDAJOV = `${NB}· `

/** Popis poľa údaja s pevnými medzerami aj za ním – „Kód produktu“ sa nerozdelí a neostane na konci riadku bez hodnoty. */
export function popisUdaja(u: Pick<UdajPreKlienta, 'popis'>): string {
  return `${u.popis.replace(/ /g, NB)}${NB}`
}

/**
 * Ďalšie údaje položky pod názvom (R54) – rovnaké poradie v náhľade aj v PDF: najprv riadok krátkych údajov
 * (všetko okrem popisu, v poradí hárku modulu, „popis hodnota“ oddelené „ · “), potom materiál / popis na vlastnom
 * riadku celý so zachovanými riadkami. Výkres a poznámka pre klienta idú až za ne.
 */
export function rozdelUdaje(udaje: readonly UdajPreKlienta[]): { kratke: UdajPreKlienta[]; popis: UdajPreKlienta | null } {
  return { kratke: udaje.filter((u) => u.pole !== 'popis'), popis: udaje.find((u) => u.pole === 'popis') ?? null }
}

/** Percentá s 0–2 desatinnými miestami z podielu: 0.23 → „23 %“, 0.045 → „4,5 %“. */
export function textPercent(podiel: Cislo): string {
  return `${fcislo(d(podiel).times(STO), 0, 2)}${NB}%`
}

/** Popis riadku DPH: „DPH 23 %“ (R21 – podľa sadzby zákazky). */
export function textDph(sadzba: Cislo): string {
  return `DPH ${textPercent(sadzba)}`
}

/** Dátum „YYYY-MM-DD“ → „12. 11. 2026“. */
export function textDatumu(datum: string): string {
  return fd(datum) || datum
}

/** Doložka pri prenesení daňovej povinnosti (§ 74 ods. 1 písm. m) zákona o DPH vyžaduje slová „prenesenie daňovej povinnosti“). */
export const DOLOZKA_PRENESENIA =
  'Prenesenie daňovej povinnosti podľa § 69 ods. 12 písm. j) zákona č. 222/2004 Z. z. o dani z pridanej hodnoty ' +
  'v znení neskorších predpisov – daň je povinný zaplatiť príjemca plnenia.'

/** Veta pod súčtom ponuky firmy, ktorá nie je platiteľ DPH (kolo k10) – náhľad aj PDF. */
export const VETA_NEPLATITELA = 'Dodávateľ nie je platiteľ DPH.'

/** Začiatok interného upozornenia v náhľade (Main:634). */
export const UPOZORNENIE_NAHLADU = 'Interné upozornenie, v PDF nebude: '

/**
 * Firemné údaje odberateľa pod jeho menom a adresou (kolo k9) – v náhľade aj v PDF každý údaj na vlastnom riadku bez
 * oddeľovača: „IČO 12345678“, „DIČ 2020000006“, „IČ DPH SK2020000006“ (stĺpec odberateľa je úzky – „IČO … · DIČ …“
 * by sa zalomil a „·“ by ostal visieť na konci riadku). Prázdne údaje sa vynechajú (fyzická osoba = žiadny riadok,
 * bez zástupných textov). Popis a číslo sú spojené pevnou medzerou. Blok Dodávateľ má svoj tvar („IČO … · DIČ …“).
 */
export function riadkyOdberatela(o: { ico: string; dic: string; icDph: string }): string[] {
  const udaj = (popis: string, hodnota: string) => hodnota.trim() && `${popis.replace(/ /g, NB)}${NB}${hodnota.trim()}`
  return [udaj('IČO', o.ico), udaj('DIČ', o.dic), udaj('IČ DPH', o.icDph)].filter((r): r is string => Boolean(r))
}
