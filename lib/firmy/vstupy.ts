/**
 * Firmy, ktoré vystavujú ponuku (kolo k9): typy pre obrazovky a validácia vstupov (Zod z `@/lib/zod`). Bez servera –
 * používa ich server action aj formulár (rovnaké hlášky na oboch stranách).
 */
import { z } from '@/lib/zod'
import type { ViesJson } from '@/lib/vies/typy'
import { dicSchema, icDphSchema, icoSchema, viesSchema } from '@/lib/vies/vstupy'
import { chybaTvaruPredpony, upravPredponu } from './cislovanie'

export type UdajeFirmy = { nazov: string; adresa: string; ico: string; dic: string; icDph: string }

/** Logo do PDF (obrázok ako base64 pre `data:` URI v náhľade); null = zástupný text `[LOGO FIRMY]`. */
export type LogoFirmy = { typ: string; base64: string; bajtov: number } | null

export type TextyPonukyFirmy = { uvod: string; zaver: string; platnostDni: number }

/** Firma pre Správu → Firmy a ponuka (všetko, čo bolo do kola k9 vo „Firma a ponuka“). */
export type Firma = {
  id: string
  udaje: UdajeFirmy
  logo: LogoFirmy
  texty: TextyPonukyFirmy
  /** posledné overenie IČ DPH vo VIES; null = neoverené */
  vies: ViesJson | null
  /** platiteľ DPH (kolo k10) – neplatiteľ: ponuky jeho zákaziek sú bez DPH */
  platitelDph: boolean
  /** predpona čísla zákazky a ponuky (kolo k10; prázdna = „RRRR-NNN“) */
  predponaCisla: string
  aktivna: boolean
  predvolena: boolean
  poradie: number
  /** zákazky s touto firmou (aj archivované) – použitá firma sa nedá zmazať */
  pocetZakaziek: number
  verziaRiadku: number
  /** posledná zmena: ISO 8601 a meno (null = systém / migrácia) */
  zmenene: { kedy: string; kto: string | null }
}

/**
 * Firma vo výbere (Nová zákazka, Ponuka, úprava zákazky) – iba to, čo výber potrebuje; `platitelDph` = firma je
 * platiteľ DPH (náhľad importu u neplatiteľa ukáže jednu sumu).
 */
export type FirmaNaVyber = { id: string; nazov: string; aktivna: boolean; predvolena: boolean; platitelDph: boolean }

/** Názov firmy na obrazovke (prázdny = „Firma bez názvu“ – do ponuky ide zástupný text, nie tento). */
export function nazovFirmy(f: { nazov: string } | { udaje: { nazov: string } }): string {
  const n = ('udaje' in f ? f.udaje.nazov : f.nazov).trim()
  return n || 'Firma bez názvu'
}

/**
 * Ukázať výber firmy? Iba keď sú aspoň dve aktívne firmy, alebo keď má zákazka neaktívnu firmu (dá sa prepnúť na
 * aktívnu). S jednou firmou sa nikde nič nepýta.
 */
export function ukazatVyberFirmy(firmy: readonly FirmaNaVyber[], aktualnaId?: string | null): boolean {
  const aktivne = firmy.filter((f) => f.aktivna)
  if (aktivne.length >= 2) return true
  const aktualna = aktualnaId ? firmy.find((f) => f.id === aktualnaId) : undefined
  return aktualna !== undefined && !aktualna.aktivna && aktivne.length >= 1
}

/** Firmy, ktoré výber ponúkne: aktívne a k tomu aktuálna firma zákazky, ak je neaktívna. */
export function firmyVoVybere(firmy: readonly FirmaNaVyber[], aktualnaId?: string | null): FirmaNaVyber[] {
  return firmy.filter((f) => f.aktivna || f.id === aktualnaId)
}

/**
 * Údaje firmy do PDF. Prázdne pole = v PDF ostane zástupný text. IČO 6–8 číslic, DIČ 10 číslic, IČ DPH s kódom
 * krajiny (SK1234567890); medzery sa pri číslach odstránia, kód krajiny sa zmení na veľké písmená. `vies` = výsledok
 * „Overiť vo VIES“ pre toto IČ DPH (iné číslo sa neuloží; vynechané = ostane uložený, ak sa IČ DPH nemení).
 */
/**
 * Predpona čísla ponuky (kolo k10): orezaná, bez diakritiky a veľkými písmenami (`upravPredponu`), 0 – 6 znakov A – Z
 * a 0 – 9. Jedinečnosť medzi firmami overí server (`ChybaDat` pri poli `predponaCisla`).
 */
export const predponaCislaSchema = z
  .string()
  .max(40, { error: 'Predpona môže mať najviac 6 znakov.' })
  .transform(upravPredponu)
  .superRefine((p, ctx) => {
    const chyba = chybaTvaruPredpony(p)
    if (chyba) ctx.addIssue({ code: 'custom', message: chyba })
  })

export const udajeFirmySchema = z.strictObject({
  nazov: z.string().trim().max(200, { error: 'Názov firmy je príliš dlhý (najviac 200 znakov).' }),
  adresa: z
    .string()
    .trim()
    .max(500, { error: 'Adresa je príliš dlhá (najviac 500 znakov).' })
    .transform((x) =>
      x
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter(Boolean)
        .join('\n'),
    ),
  ico: icoSchema,
  dic: dicSchema,
  icDph: icDphSchema,
  vies: viesSchema.nullable().optional(),
  /** platiteľ DPH (kolo k10); vynechané = nemení sa (pri založení áno) */
  platitelDph: z.boolean().optional(),
  /**
   * predpona čísla ponuky (kolo k10); vynechaná = nemení sa (pri založení návrh z názvu). Pri založení prázdna
   * a obsadená (inou firmou bez predpony) = návrh z názvu.
   */
  predponaCisla: predponaCislaSchema.optional(),
})

export type VstupFirmy = z.input<typeof udajeFirmySchema>

/**
 * Ktoré údaje firmy v PDF ešte chýbajú (zástupné texty, ktoré ostanú v ponuke). Neplatiteľ DPH (kolo k10) IČ DPH
 * mať nemusí – v ponuke sa riadok IČ DPH vtedy vynechá.
 */
export function chybajuceUdajeFirmy(f: { udaje: UdajeFirmy; logo: unknown; platitelDph?: boolean }): string[] {
  const out: string[] = []
  if (!f.logo) out.push('[LOGO FIRMY]')
  if (!f.udaje.nazov.trim()) out.push('[NÁZOV FIRMY]')
  if (!f.udaje.adresa.trim()) out.push('[ADRESA FIRMY]')
  if (!f.udaje.ico.trim()) out.push('[IČO]')
  if (!f.udaje.dic.trim()) out.push('[DIČ]')
  if (!f.udaje.icDph.trim() && f.platitelDph !== false) out.push('[IČ DPH]')
  return out
}
