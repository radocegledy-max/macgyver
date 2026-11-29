/**
 * Pohľad kroku 1 zákazky – výber konfigurátorov (Koncept 3 §4.2, predloha `jeVyber`): dlaždice 18 konfigurátorov
 * v štyroch tichých skupinách, vybraná dlaždica = konfigurátor je v zákazke zapnutý (`zapnuty`).
 *
 * Čisté funkcie bez Reactu. Poradie a skrytie dlaždíc sú zo Správy → Konfigurátory (`zobrazenieKonfiguratorov`),
 * počty položiek z enginu. Žiadne peniaze ani popisy – iba ilustrácia, názov a tichý počet položiek. Výber sa mení
 * hneď, bez otázky (vypnutie nič nemaže); vypnutie konfigurátora s položkami a „Zrušiť výber“ ukážu oznam s „Vrátiť“.
 */
import { ikonaModulu } from '@/lib/assety'
import { plural } from '@/lib/kalkulacia/format'
import { MODULY, SKUPINY, type ModulKatalog, type Skupina } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import type { RezimUprav } from '@/lib/store'
import { zmenaVPonuke } from './ponuka'

/** Poradie a skrytie dlaždice zo Správy → Konfigurátory (`zobrazenieKonfiguratorov`; ďalšie polia sa ignorujú). */
export type ZobrazenieDlazdice = { kod: string; poradie: number; skryty: boolean }

/** Čo krok 1 potrebuje vedieť o module zákazky (z obchodu rozpočtu a výsledku enginu). */
export type ModulVyberu = { kod: string; zapnuty: boolean; pocetPoloziek: number }

export type DlazdicaKroku = {
  cislo: number
  kod: string
  nazov: string
  ikona: string
  /** konfigurátor je v zákazke zapnutý */
  vybrana: boolean
  /** všetky položky konfigurátora v zákazke (aj mimo súčtu) */
  pocet: number
  /** tichý riadok pod názvom („5 položiek“); bez položiek null */
  popis: string | null
  /** skrytá v Správe, ale ukázaná (má položky alebo je zapnutá) */
  skryta: boolean
}

export type SkupinaKroku = { kluc: Skupina; nazov: string; dlazdice: DlazdicaKroku[] }

export type PohladVyberu = {
  skupiny: SkupinaKroku[]
  /** počet zapnutých konfigurátorov zákazky */
  vybranych: number
  /** riadok stavu v spodnej lište: „Vybrané: 2 konfigurátory“ / „Vyberte aspoň jeden konfigurátor“ */
  stav: string
}

/** Názov skupiny v kroku 1: Réžia už nemá dlaždicu Zhrnutie (Koncept 3 §4.8), preto bez „a súhrn“ (predloha). */
const NAZOV_SKUPINY: Partial<Record<Skupina, string>> = { rezia: 'Réžia' }

/**
 * Dlaždice skupiny podľa Správy → Konfigurátory: poradie v rámci skupiny (`poradie`, pri zhode poradie dizajnu);
 * skrytý konfigurátor sa vynechá, iba ak ho `ukazSkryty` nežiada ukázať (má položky alebo je v zákazke zapnutý –
 * inak by sa z kroku 1 stratil, hoci pôjde do skladania a ponuky). Čísla ani poradie v zákazke sa nemenia.
 */
export function dlazdiceSkupiny(
  cisla: readonly number[],
  zobrazenie: readonly ZobrazenieDlazdice[] | undefined,
  ukazSkryty: (kod: string) => boolean,
): { modul: ModulKatalog; skryta: boolean }[] {
  const podlaKodu = new Map((zobrazenie ?? []).map((z) => [z.kod, z]))
  return cisla
    .map((cislo, i) => {
      const modul = MODULY.find((m) => m.cislo === cislo)
      if (!modul) throw new Error(`Katalóg nemá modul ${cislo}.`)
      const z = podlaKodu.get(modul.kod)
      return { modul, poradie: z?.poradie ?? modul.cislo, i, skryty: z?.skryty === true }
    })
    .sort((a, b) => a.poradie - b.poradie || a.i - b.i)
    .filter((x) => !x.skryty || ukazSkryty(x.modul.kod))
    .map((x) => ({ modul: x.modul, skryta: x.skryty }))
}

/** „Vybrané: 2 konfigurátory“; bez výberu výzva „Vyberte aspoň jeden konfigurátor“. */
export function textVybranych(n: number): string {
  return n === 0 ? 'Vyberte aspoň jeden konfigurátor' : `Vybrané: ${plural(n, 'konfigurátor', 'konfigurátory', 'konfigurátorov')}`
}

/** Tichý počet pod názvom dlaždice: „1 položka“, „3 položky“, „5 položiek“; bez položiek null. */
export function popisDlazdice(pocet: number): string | null {
  return pocet > 0 ? plural(pocet, 'položka', 'položky', 'položiek') : null
}

/**
 * Oznam po vypnutí konfigurátora s položkami (bez otázky – položky ostanú v zákazke, len nepôjdu do ponuky):
 * „Konfigurátor Podlaha je vypnutý · 1 položka ostáva uložená“, „… · 4 položky ostávajú uložené“, „… · 5 položiek
 * ostáva uložených“ („Konfigurátor“ – rod nezávisí od názvu).
 */
export function oznamVypnutia(nazov: string, pocet: number): string {
  const ostava = pocet === 1 ? 'ostáva uložená' : pocet >= 2 && pocet <= 4 ? 'ostávajú uložené' : 'ostáva uložených'
  return `Konfigurátor ${nazov} je vypnutý · ${plural(pocet, 'položka', 'položky', 'položiek')} ${ostava}`
}

/**
 * Dovetok oznamu po vypnutí konfigurátora, z ktorého prác ráta iný konfigurátor (materiál z prác): jeho položky
 * z rozpočtu zmizli a po zapnutí sa vrátia – „ · položky v Stavba – materiál, ktoré sa z neho rátajú, sa vrátia po
 * zapnutí“. Porovná počty položiek ostatných konfigurátorov pred zmenou a po nej; nič neubudlo = prázdny text.
 */
export function dovetokZavislych(
  pred: readonly { kod: string; nazov: string; polozky: readonly unknown[] }[],
  po: readonly { kod: string; polozky: readonly unknown[] }[],
  kody: readonly string[],
): string {
  const ubudlo = pred.filter((m) => !kody.includes(m.kod) && (po.find((x) => x.kod === m.kod)?.polozky.length ?? 0) < m.polozky.length).map((m) => m.nazov)
  return ubudlo.length > 0 ? ` · položky v ${zoznamNazvov(ubudlo)}, ktoré sa z neho rátajú, sa vrátia po zapnutí` : ''
}

const zoznamNazvov = (n: readonly string[]) => (n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} a ${n.at(-1)}`)

/** Oznam po „Zrušiť výber“; ak žiadny vypnutý konfigurátor nemal položky, iba „Výber zrušený“. */
export function oznamZruseniaVyberu(sPolozkami: boolean): string {
  return sPolozkami ? 'Výber zrušený · položky ostávajú uložené' : 'Výber zrušený'
}

/** „Zrušiť výber“ v spodnej lište: iba v režime úprav a keď sú vybrané aspoň dva konfigurátory. */
export function ukazZrusitVyber(vybranych: number, rezim: RezimUprav): boolean {
  return rezim === 'uprava' && vybranych >= 2
}

/**
 * Zmena výberu v kroku 1: operácie (jedna dávka = jeden krok Vrátiť zmenu), dotknuté konfigurátory a text oznamu
 * s „Vrátiť“ (null = bez oznamu – zapnutie alebo vypnutie konfigurátora bez položiek).
 */
export type ZmenaVyberu = { kody: string[]; operacie: Operacia[]; oznam: string | null }

/** Klik na dlaždicu: prepne výber hneď, bez otázky; vypnutie konfigurátora s položkami ukáže oznam. */
export function prepnutieDlazdice(d: Pick<DlazdicaKroku, 'kod' | 'nazov' | 'vybrana' | 'pocet'>): ZmenaVyberu {
  return {
    kody: [d.kod],
    operacie: zmenaVPonuke(d.kod, !d.vybrana),
    oznam: d.vybrana && d.pocet > 0 ? oznamVypnutia(d.nazov, d.pocet) : null,
  }
}

/** „Zrušiť výber“: vypne všetky zapnuté konfigurátory zákazky naraz (aj skryté v Správe) – vždy s oznamom. */
export function zrusenieVyberu(moduly: readonly ModulVyberu[]): ZmenaVyberu {
  const zapnute = moduly.filter((m) => m.zapnuty)
  return {
    kody: zapnute.map((m) => m.kod),
    operacie: zapnute.flatMap((m) => zmenaVPonuke(m.kod, false)),
    oznam: oznamZruseniaVyberu(zapnute.some((m) => m.pocetPoloziek > 0)),
  }
}

/** Oznam platí, kým je aspoň jeden z jeho konfigurátorov vypnutý (Vrátiť zmenu / Ctrl Z ho inak spraví zbytočným). */
export function oznamPlati(kody: readonly string[], moduly: readonly ModulVyberu[]): boolean {
  return moduly.some((m) => !m.zapnuty && kody.includes(m.kod))
}

/** „Vrátiť“ v ozname: znova zapne tie z konfigurátorov oznamu, ktoré sú stále vypnuté (jedna dávka). */
export function vratenieVyberu(kody: readonly string[], moduly: readonly ModulVyberu[]): Operacia[] {
  return moduly.filter((m) => !m.zapnuty && kody.includes(m.kod)).flatMap((m) => zmenaVPonuke(m.kod, true))
}

/**
 * Jedna veta, prečo sa výber v kroku 1 nedá meniť (verzia alebo rola iba na čítanie); upraviteľná verzia null.
 * `lenCitanie` = používateľ s prístupom iba na čítanie – bez činu, ktorý spraviť nemôže (kolo k21 C5, staršia verzia
 * kolo k22 A2); `novsia` = zákazka má novšiu verziu – odoslaná neposiela „urobiť zmeny v novej verzii“ (k najnovšej vedie
 * odkaz pri vete, kolo k22 A2).
 */
export function vetaIbaNaCitanie(rezim: RezimUprav, lenCitanie = false, novsia = false): string | null {
  switch (rezim) {
    case 'zamknute':
      if (lenCitanie) return 'Táto verzia je odoslaná. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.'
      if (novsia) return 'Táto verzia je odoslaná (uzamknutá), preto sa výber konfigurátorov nedá meniť. Zmeny sa robia v najnovšej verzii.'
      return 'Táto verzia je odoslaná (uzamknutá), preto sa výber konfigurátorov nedá meniť. Zmeny urobte v novej verzii.'
    case 'stara':
      if (lenCitanie) return 'Prezeráte staršiu verziu zákazky. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.'
      return 'Prezeráte staršiu verziu zákazky – výber konfigurátorov sa dá meniť iba v poslednej verzii.'
    case 'iba-citanie':
      return 'Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.'
    case 'uprava':
      return null
  }
}

/**
 * Pohľad kroku 1: skupiny dlaždíc v poradí dizajnu (skupina bez dlaždice sa vynechá), dlaždice podľa Správy.
 * `vzdyUkazat` = kódy, ktoré sa ukážu aj skryté (napr. dlaždice viditeľné pri otvorení obrazovky – zrušený výber
 * skrytého konfigurátora tak dlaždicu nespraví neviditeľnou pod rukou).
 */
export function pohladVyberu({
  moduly,
  zobrazenie,
  vzdyUkazat,
}: {
  moduly: readonly ModulVyberu[]
  zobrazenie?: readonly ZobrazenieDlazdice[] | undefined
  vzdyUkazat?: ReadonlySet<string> | undefined
}): PohladVyberu {
  const podlaKodu = new Map(moduly.map((m) => [m.kod, m]))
  const ukazSkryty = (kod: string) => {
    const m = podlaKodu.get(kod)
    return (m !== undefined && (m.zapnuty || m.pocetPoloziek > 0)) || (vzdyUkazat?.has(kod) ?? false)
  }
  const skupiny = SKUPINY.map((s): SkupinaKroku => ({
    kluc: s.kluc,
    nazov: NAZOV_SKUPINY[s.kluc] ?? s.nazov,
    dlazdice: dlazdiceSkupiny(s.moduly, zobrazenie, ukazSkryty).map(({ modul, skryta }) => {
      const m = podlaKodu.get(modul.kod)
      const pocet = m?.pocetPoloziek ?? 0
      return {
        cislo: modul.cislo,
        kod: modul.kod,
        nazov: modul.nazov,
        ikona: ikonaModulu(modul.cislo),
        vybrana: m?.zapnuty === true,
        pocet,
        popis: popisDlazdice(pocet),
        skryta,
      }
    }),
  })).filter((s) => s.dlazdice.length > 0)
  const vybranych = moduly.filter((m) => m.zapnuty).length
  return { skupiny, vybranych, stav: textVybranych(vybranych) }
}

/** Kódy konfigurátorov, ktorých dlaždica je v pohľade (pre `vzdyUkazat` pri otvorení obrazovky). */
export function kodyDlazdic(pohlad: Pick<PohladVyberu, 'skupiny'>): Set<string> {
  return new Set(pohlad.skupiny.flatMap((s) => s.dlazdice.map((d) => d.kod)))
}
