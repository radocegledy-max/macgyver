/**
 * Formulár sprievodcu nového rozpočtu (čistá logika bez Reactu a bez servera – beží v prehliadači aj vo Vitest).
 *
 * Polia, poradie, štítky a jednotky sú z dizajnu (Main:1436, rozbor §3.7, §4.6 `wiz`); pribudla Poznámka
 * (ANALYZA R35); typ, rozsah a štandard majú návrhy hodnôt na klik (dá sa napísať aj vlastný text) a ostatné polia
 * ukážkový zástupný text. Validácia zodpovedá serverovej schéme
 * (`vstupSprievodcuSchema` v lib/ai/sprievodca.ts) – server overuje znova, toto sú iba hlášky pri poliach.
 * Názov zákazky nie je vstup pre AI (posiela sa až pri založení, `VolbyPlanu.nazov`).
 */
import { MAX_PDF_BAJTOV } from '@/lib/ai/konfiguracia'
import { HLASKY } from '@/lib/ai/hlasky'
import type { VstupSprievodcu } from '@/lib/ai/typy'
import type { Cislo } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'

export type PoleFormulara = 'typ' | 'rozsah' | 'plocha' | 'vyska' | 'izby' | 'kupelne' | 'wc' | 'standard' | 'rozpocet' | 'termin' | 'poznamka'

/** Hodnoty formulára tak, ako ich používateľ napísal (text). */
export type FormularSprievodcu = Record<PoleFormulara, string>

export const PRAZDNY_FORMULAR: FormularSprievodcu = {
  typ: '',
  rozsah: '',
  plocha: '',
  vyska: '',
  izby: '',
  kupelne: '',
  wc: '',
  standard: '',
  rozpocet: '',
  termin: '',
  poznamka: '',
}

export type DefiniciaPola = {
  kluc: Exclude<PoleFormulara, 'poznamka'>
  stitok: string
  typ: 'text' | 'date'
  inputMode: 'text' | 'decimal' | 'numeric'
  jednotka: string
  /** návrhy hodnôt (tlačidlá pod poľom a `datalist`, R35); vyplnia text, ktorý sa dá ďalej upraviť */
  moznosti?: readonly string[]
  /** ukážkový zástupný text v prázdnom poli */
  zastupny?: string
}

/**
 * R35: typ objektu, rozsah a štandard – návrhy hodnôt (dá sa napísať aj iný text; AI dostane text tak, ako je).
 * Rozsah ponúka iba to, pre čo má sprievodca šablónu konfigurátorov (`druhRozsahu` v lib/ai/sprievodca.ts:
 * kompletná, čiastočná, kúpeľňa, kuchyňa, podlahy a maľovanie, iba zariadenie) – iný text sa naplánuje ako kompletná
 * rekonštrukcia.
 */
export const MOZNOSTI = {
  typ: ['Byt', 'Rodinný dom', 'Nebytový priestor'],
  rozsah: ['Kompletná rekonštrukcia', 'Čiastočná rekonštrukcia', 'Kúpeľňa', 'Kuchyňa', 'Podlahy a maľovanie', 'Iba zariadenie'],
  standard: ['Základný', 'Stredný', 'Vyšší'],
} as const

/** Ukážka do poľa Poznámka. */
export const ZASTUPNY_POZNAMKY = 'napr. byt v pôvodnom stave, kuchyňa ostáva, klient chce svetlé drevo'

/** Polia v poradí dizajnu (Main:1436): Typ objektu, Rozsah, Plocha, Výška, Izby, Kúpeľne, WC, Štandard, Rozpočet klienta, Termín. */
export const POLIA: readonly DefiniciaPola[] = [
  { kluc: 'typ', stitok: 'Typ objektu', typ: 'text', inputMode: 'text', jednotka: '', moznosti: MOZNOSTI.typ, zastupny: 'vyberte nižšie alebo napíšte' },
  { kluc: 'rozsah', stitok: 'Rozsah', typ: 'text', inputMode: 'text', jednotka: '', moznosti: MOZNOSTI.rozsah, zastupny: 'vyberte nižšie alebo napíšte' },
  { kluc: 'plocha', stitok: 'Plocha', typ: 'text', inputMode: 'decimal', jednotka: 'm²', zastupny: 'napr. 68' },
  { kluc: 'vyska', stitok: 'Výška', typ: 'text', inputMode: 'decimal', jednotka: 'm', zastupny: 'napr. 2,65' },
  { kluc: 'izby', stitok: 'Izby', typ: 'text', inputMode: 'numeric', jednotka: '', zastupny: 'napr. 3' },
  { kluc: 'kupelne', stitok: 'Kúpeľne', typ: 'text', inputMode: 'numeric', jednotka: '', zastupny: 'napr. 1' },
  { kluc: 'wc', stitok: 'WC', typ: 'text', inputMode: 'numeric', jednotka: '', zastupny: 'napr. 1' },
  { kluc: 'standard', stitok: 'Štandard', typ: 'text', inputMode: 'text', jednotka: '', moznosti: MOZNOSTI.standard, zastupny: 'vyberte nižšie alebo napíšte' },
  { kluc: 'rozpocet', stitok: 'Rozpočet klienta', typ: 'text', inputMode: 'decimal', jednotka: '€', zastupny: 'napr. 85 000' },
  { kluc: 'termin', stitok: 'Termín', typ: 'date', inputMode: 'text', jednotka: '' },
]

/** Návrh, ktorý zodpovedá textu poľa (bez ohľadu na veľkosť písmen a okrajové medzery); null = vlastný text. */
export function zvolenyNavrh(moznosti: readonly string[], hodnota: string): string | null {
  const t = hodnota.trim().toLocaleLowerCase('sk')
  return moznosti.find((m) => m.toLocaleLowerCase('sk') === t) ?? null
}

/** Najdlhšie texty (rovnaké ako na serveri). */
export const MAX_TEXTU = 100
export const MAX_POZNAMKY = 2000
export const MAX_NAZVU = 200

const MAX_PLOCHY = 5000
const MAX_VYSKY = 10
const MAX_ROZPOCTU = 100_000_000
const MAX_POCTU = 50

export type ChybyFormulara = Partial<Record<PoleFormulara, string>>

export type VysledokFormulara = { ok: true; vstup: VstupSprievodcu } | { ok: false; chyby: ChybyFormulara }

/**
 * Kladné číslo z textu používateľa: „68“, „68,5“, „68.5“, „1 200“ (aj s pevnou medzerou), voliteľne s jednotkou
 * („68 m²“, „45 000 €“). Vráti desatinný reťazec s bodkou alebo null, ak to nie je číslo.
 */
export function kladneCislo(text: string): Cislo | null {
  const t = text
    .replace(/[\s  ]/g, '')
    .replace(/(m²|m2|€|m)$/i, '')
    .replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const v = d(t)
  return v.gt(0) ? cislo(v) : null
}

/** Celé číslo 0 – 50 (prázdne = 0); null = neplatné. */
export function pocet(text: string): number | null {
  const t = text.replace(/[\s  ]/g, '')
  if (t === '') return 0
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return n <= MAX_POCTU ? n : null
}

function platnyDatum(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const [r, m, dn] = text.split('-').map(Number) as [number, number, number]
  const datum = new Date(Date.UTC(r, m - 1, dn))
  return datum.getUTCFullYear() === r && datum.getUTCMonth() === m - 1 && datum.getUTCDate() === dn
}

const NAZVY_POCTOV = { izby: 'Počet izieb', kupelne: 'Počet kúpeľní', wc: 'Počet WC' } as const

/**
 * Overí formulár a prevedie ho na `VstupSprievodcu` (to, čo dostane server a AI). Vráti všetky chyby naraz,
 * každú pri svojom poli. Povinné: typ objektu, rozsah, plocha a štandard; ostatné sú voliteľné.
 */
export function overFormular(f: FormularSprievodcu): VysledokFormulara {
  const chyby: ChybyFormulara = {}
  const text = (k: 'typ' | 'rozsah' | 'standard', prazdne: string, nazov: string) => {
    const t = f[k].trim()
    if (!t) chyby[k] = prazdne
    else if (t.length > MAX_TEXTU) chyby[k] = `${nazov} smie mať najviac ${MAX_TEXTU} znakov.`
    return t
  }
  const typ = text('typ', 'Zadajte typ objektu, napríklad byt.', 'Typ objektu')
  const rozsah = text('rozsah', 'Zadajte rozsah, napríklad kompletná rekonštrukcia.', 'Rozsah')
  const standard = text('standard', 'Zadajte štandard, napríklad stredný.', 'Štandard')

  let plocha: Cislo | null = null
  if (!f.plocha.trim()) chyby.plocha = 'Zadajte plochu v m², napríklad 68.'
  else {
    plocha = kladneCislo(f.plocha)
    if (plocha === null) chyby.plocha = 'Plocha musí byť kladné číslo, napríklad 68 alebo 68,5.'
    else if (d(plocha).gt(MAX_PLOCHY)) chyby.plocha = 'Plocha môže byť najviac 5\u00a0000\u00a0m².'
  }

  let vyska: Cislo | null = null
  if (f.vyska.trim()) {
    vyska = kladneCislo(f.vyska)
    if (vyska === null) chyby.vyska = 'Výška musí byť kladné číslo v metroch, napríklad 2,65.'
    else if (d(vyska).gt(MAX_VYSKY)) chyby.vyska = 'Výška môže byť najviac 10 m.'
  }

  const pocty = { izby: 0, kupelne: 0, wc: 0 }
  for (const k of ['izby', 'kupelne', 'wc'] as const) {
    const n = pocet(f[k])
    if (n === null) chyby[k] = `${NAZVY_POCTOV[k]} musí byť celé číslo od 0 do ${MAX_POCTU}.`
    else pocty[k] = n
  }

  let rozpocet: Cislo | null = null
  if (f.rozpocet.trim()) {
    rozpocet = kladneCislo(f.rozpocet)
    if (rozpocet === null) chyby.rozpocet = 'Rozpočet klienta musí byť kladná suma v eurách, napríklad 45\u00a0000.'
    else if (d(rozpocet).gt(MAX_ROZPOCTU)) chyby.rozpocet = 'Rozpočet klienta je príliš veľký.'
  }

  const termin = f.termin.trim()
  if (termin && !platnyDatum(termin)) chyby.termin = 'Termín musí byť platný dátum.'

  const poznamka = f.poznamka.trim()
  if (poznamka.length > MAX_POZNAMKY) chyby.poznamka = 'Poznámka smie mať najviac 2\u00a0000 znakov.'

  if (Object.keys(chyby).length > 0 || plocha === null) return { ok: false, chyby }
  return {
    ok: true,
    vstup: { typ, rozsah, standard, plocha, vyska, ...pocty, rozpocet, termin: termin || null, poznamka },
  }
}

/** Prvé pole s chybou v poradí formulára (focus po neúspešnom odoslaní). */
export function prvePoleSChybou(chyby: ChybyFormulara): PoleFormulara | null {
  for (const p of [...POLIA.map((x) => x.kluc), 'poznamka'] as const) if (chyby[p]) return p
  return null
}

/** Kontrola PDF výkresu pred odoslaním (server kontroluje znova aj obsah súboru). null = v poriadku. */
export function chybaPdf(subor: { name: string; type: string; size: number } | null): string | null {
  if (!subor) return null
  if (subor.type !== 'application/pdf' && !/\.pdf$/i.test(subor.name)) return HLASKY.pdfNeplatne
  if (subor.size > MAX_PDF_BAJTOV) return HLASKY.pdfVelke
  return null
}

/** Telo požiadavky POST /api/ai/sprievodca (multipart; polia `VstupSprievodcu`, voliteľne `pdf`). */
export function naFormData(v: VstupSprievodcu, pdf: Blob | null): FormData {
  const fd = new FormData()
  fd.set('typ', v.typ)
  fd.set('rozsah', v.rozsah)
  fd.set('standard', v.standard)
  fd.set('plocha', v.plocha)
  fd.set('vyska', v.vyska ?? '')
  fd.set('izby', String(v.izby))
  fd.set('kupelne', String(v.kupelne))
  fd.set('wc', String(v.wc))
  fd.set('rozpocet', v.rozpocet ?? '')
  fd.set('termin', v.termin ?? '')
  fd.set('poznamka', v.poznamka)
  if (pdf) fd.set('pdf', pdf)
  return fd
}

/**
 * Predvolený názov novej zákazky z formulára – rovnaký tvar ako na serveri (`nazovPlanu`): „Byt 68 m² – kompletná
 * rekonštrukcia“. Bez plochy prázdny.
 */
export function predvolenyNazov(f: Pick<FormularSprievodcu, 'typ' | 'plocha' | 'rozsah'>): string {
  const plocha = kladneCislo(f.plocha)
  if (plocha === null) return ''
  const typ = f.typ.trim() || 'Byt'
  // návrh rozsahu je s veľkým písmenom (tlačidlo), v názve za pomlčkou malým: „Byt 68 m² – kompletná rekonštrukcia“
  const navrh = zvolenyNavrh(MOZNOSTI.rozsah, f.rozsah)
  const rozsah = navrh ? `${navrh.charAt(0).toLocaleLowerCase('sk')}${navrh.slice(1)}` : f.rozsah.trim() || 'rekonštrukcia'
  return `${typ.charAt(0).toUpperCase()}${typ.slice(1)} ${plocha.replace('.', ',')} m² – ${rozsah}`.slice(0, MAX_NAZVU)
}

/** Názov zákazky pred založením: povinný, najviac 200 znakov. null = v poriadku. */
export function chybaNazvu(nazov: string): string | null {
  const t = nazov.trim()
  if (!t) return 'Zadajte názov zákazky.'
  if (t.length > MAX_NAZVU) return `Názov zákazky smie mať najviac ${MAX_NAZVU} znakov.`
  return null
}
