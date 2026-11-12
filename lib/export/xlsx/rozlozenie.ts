/**
 * Rozloženie hárkov interného XLSX exportu = rozloženie pôvodných hárkov Excelu (docs/analyza/excel.md kap. 3, 4).
 *
 * Stĺpce berie z konfigurácie importéra (`KONFIGURACIA_HARKOV`), aby export a import nikdy nemali iné písmená.
 * Texty hlavičiek a šírky stĺpcov sú z pôvodného zošita. Zisk a prirážka súčtov sú v dvoch stĺpcoch za dodávateľom
 * (za predajom celkom, ak hárok dodávateľa nemá) – rovnako ako v pôvodnom Exceli.
 */
import { KONFIGURACIA_HARKOV } from '@/lib/import'
import type { KonfiguraciaHarku, RolaStlpca } from '@/lib/import'

/** Písmeno stĺpca → číslo od 1. */
export function cisloStlpca(stlpec: string): number {
  let n = 0
  for (const z of stlpec) n = n * 26 + (z.charCodeAt(0) - 64)
  return n
}

/** Číslo stĺpca od 1 → písmeno. */
export function pismenoStlpca(n: number): string {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

export type RozlozenieHarku = {
  konfig: KonfiguraciaHarku
  /** rola → písmeno stĺpca */
  rola: Partial<Record<RolaStlpca, string>>
  /** stĺpec zisku a prirážky v riadkoch sekcií a súčtu */
  zisk: string
  prirazka: string
  /** prvý voľný stĺpec za všetkými stĺpcami hárku (doplnkové stĺpce exportu) */
  volny: string
}

/** Hárky typu Stavba (pre moduly, ktoré pôvodný Excel nemal). */
const ZALOZNE_STLPCE: Record<string, RolaStlpca> = {
  A: 'cislo',
  B: 'predmet',
  C: 'mnozstvo',
  D: 'mj',
  E: 'vykresAleboPopis',
  F: 'nakupMj',
  G: 'nakupCelkom',
  H: 'predajMj',
  I: 'predajCelkom',
  J: 'dodavatel',
}

/** Názov hárku pre Excel: najviac 31 znakov, bez []:*?/\. */
export function nazovHarku(text: string): string {
  return text.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Modul'
}

export function rozlozenieModulu(m: { kod: string; poradie: number; nazov: string; skupina: KonfiguraciaHarku['skupina'] }): RozlozenieHarku {
  const konfig: KonfiguraciaHarku = KONFIGURACIA_HARKOV.find((k) => k.kod === m.kod) ?? {
    poradie: m.poradie,
    kod: m.kod,
    nazov: m.nazov,
    harok: nazovHarku(m.nazov),
    skupina: m.skupina,
    stlpce: ZALOZNE_STLPCE,
  }
  const rola: Partial<Record<RolaStlpca, string>> = {}
  for (const [stlpec, r] of Object.entries(konfig.stlpce)) rola[r] = stlpec
  const zaklad = cisloStlpca(rola.dodavatel ?? (rola.predajCelkom as string))
  const posledny = Math.max(...Object.keys(konfig.stlpce).map(cisloStlpca), zaklad + 2)
  return {
    konfig,
    rola,
    zisk: pismenoStlpca(zaklad + 1),
    prirazka: pismenoStlpca(zaklad + 2),
    volny: pismenoStlpca(posledny + 1),
  }
}

/** Text hlavičky stĺpca (2 riadky) podľa pôvodného zošita. */
export function textHlavicky(r: RolaStlpca, konfig: KonfiguraciaHarku): [string, string] {
  const velkoobchod = ['kamenarstvo', 'okna', 'svietidla', 'vstavany-nabytok', 'elektrospotrebice', 'mobiliar'].includes(konfig.kod)
  switch (r) {
    case 'cislo':
      return ['č.', '']
    case 'predmet':
      return [konfig.kod === 'rezijne-naklady' ? 'popis činnosti' : 'predmet', '']
    case 'mnozstvo':
      return ['množstvo', '']
    case 'mj':
    case 'mjAleboMnozstvo':
      return ['MJ', '']
    case 'vykresAleboPopis':
      return ['výkres / popis', '']
    case 'vykresAleboKod':
    case 'vykres':
      return ['výkres', '']
    case 'popis':
      return [konfig.kod === 'okna' || konfig.kod === 'svietidla' ? 'popis' : 'materiál / popis', '']
    case 'miestnost':
      return ['miestnosť', '']
    case 'vyrobca':
      return ['výrobca', '']
    case 'rozmer':
      return ['rozmer', 'mm']
    case 'kodProduktu':
      return ['kód produktu', '']
    case 'typ':
      return ['typ', '']
    case 'orientacia':
      return ['orientácia', '']
    case 'profesia':
      return ['profesia', '']
    case 'nakupMj':
      return ['Cena MJ', velkoobchod ? 'veľkoobchod' : 'bez DPH']
    case 'nakupCelkom':
      return ['Cena celkom', velkoobchod ? 'veľkoobchod' : 'bez DPH']
    case 'predajMj':
      return ['Cena MJ', 'bez DPH']
    case 'predajCelkom':
      return ['Cena celkom', 'bez DPH']
    case 'dodavatel':
      return ['dodávateľ', '']
    case 'poznamkaInterna':
      return ['interná poznámka', '']
    case 'poznamka':
      return ['poznámka pre klienta', '']
    case 'ziskRiadku':
      return ['zisk', '']
    case 'prirazkaRiadku':
      return ['prirážka', '']
  }
}

/** Šírka stĺpca (znaky) podľa pôvodného zošita. */
export function sirkaStlpca(r: RolaStlpca | undefined): number {
  switch (r) {
    case 'cislo':
      return 6
    case 'predmet':
      return 65
    case 'mnozstvo':
      return 10
    case 'mj':
    case 'mjAleboMnozstvo':
      return 7
    case 'vykresAleboPopis':
    case 'popis':
      return 32
    case 'miestnost':
    case 'rozmer':
    case 'typ':
    case 'orientacia':
    case 'vykres':
    case 'vykresAleboKod':
      return 14
    case 'vyrobca':
    case 'kodProduktu':
    case 'nakupCelkom':
    case 'predajCelkom':
    case 'profesia':
      return 16
    case 'nakupMj':
    case 'predajMj':
    case 'dodavatel':
      return 15
    case 'poznamkaInterna':
    case 'poznamka':
      return 30
    default:
      return 11
  }
}
