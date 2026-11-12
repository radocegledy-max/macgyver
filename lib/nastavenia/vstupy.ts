/**
 * Nastavenia aplikácie (iba Admin): typy pre obrazovku a validácia vstupov z polí (Zod z `@/lib/zod`).
 * Bez serverových závislostí – používa ich server action aj formulár (rovnaké hlášky na oboch stranách).
 *
 * Percentá sa v poliach píšu ako v Stavbe („23“, „12,5 %“) a ukladajú ako podiel („0.23“). Prázdne pole pri
 * minimálnej prirážke a limitoch AI = bez kontroly / bez limitu (`null`).
 */
import { z } from '@/lib/zod'
import type { Cislo } from '@/lib/kalkulacia'
import { fcislo, parseNum, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { cislo, d, D, STO } from '@/lib/kalkulacia/desatinne'

// ---------------------------------------------------------------------------------------------------------------
// Typy pre obrazovku
// ---------------------------------------------------------------------------------------------------------------

export type UdajeFirmy = { nazov: string; adresa: string; ico: string; dic: string; icDph: string }

/** Logo do PDF (obrázok ako base64 pre `data:` URI v náhľade); null = zástupný text `[LOGO FIRMY]`. */
export type LogoNastaveni = { typ: string; base64: string; bajtov: number } | null

export type NastaveniaAplikacie = {
  firma: UdajeFirmy
  logo: LogoNastaveni
  rozpocty: {
    /** podiel, napr. „0.23“ */
    sadzbaDph: Cislo
    predvolenaPrirazka: Cislo
    /** null = bez kontroly „prirážka pod minimom“ */
    minimalnaPrirazka: Cislo | null
  }
  ai: {
    zapnute: boolean
    /** null = bez limitu */
    limitTokenov: number | null
    /** USD; null = bez limitu */
    limitNakladovUsd: Cislo | null
  }
  /** verzia riadku nastavení (súbežná úprava) */
  verziaRiadku: number
  /** posledná zmena: ISO 8601 a meno (null = systém / migrácia) */
  zmenene: { kedy: string; kto: string | null }
}

/** Texty polí formulárov (presne to, čo admin vidí a píše). */
export type PoliaRozpoctov = { sadzbaDph: string; predvolenaPrirazka: string; minimalnaPrirazka: string }
export type PoliaAi = { zapnute: boolean; limitTokenov: string; limitNakladovUsd: string }

export function poliaRozpoctov(n: NastaveniaAplikacie): PoliaRozpoctov {
  return {
    sadzbaDph: prirazkaVPoli(n.rozpocty.sadzbaDph),
    predvolenaPrirazka: prirazkaVPoli(n.rozpocty.predvolenaPrirazka),
    minimalnaPrirazka: n.rozpocty.minimalnaPrirazka === null ? '' : prirazkaVPoli(n.rozpocty.minimalnaPrirazka),
  }
}

/** Celé číslo s medzerami po tisícoch („1 000 000“) – bez float, iba skladanie textu. */
export function tisice(n: number): string {
  return fcislo(String(n), 0, 0)
}

export function poliaAi(n: NastaveniaAplikacie): PoliaAi {
  return {
    zapnute: n.ai.zapnute,
    limitTokenov: n.ai.limitTokenov === null ? '' : tisice(n.ai.limitTokenov),
    limitNakladovUsd: n.ai.limitNakladovUsd === null ? '' : fcislo(n.ai.limitNakladovUsd, 2, 4),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Údaje firmy
// ---------------------------------------------------------------------------------------------------------------

const bezMedzier = (x: string) => x.replace(/[\s ]+/g, '')

/**
 * Údaje firmy do PDF. Prázdne pole = v PDF ostane zástupný text. IČO 6–8 číslic, DIČ 10 číslic,
 * IČ DPH s kódom krajiny (SK1234567890); medzery sa pri čísle odstránia, kód krajiny sa zmení na veľké písmená.
 */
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
  ico: z
    .string()
    .transform(bezMedzier)
    .refine((x) => x === '' || /^\d{6,8}$/.test(x), { error: 'IČO má 6 až 8 číslic, napríklad 12345678.' }),
  dic: z
    .string()
    .transform(bezMedzier)
    .refine((x) => x === '' || /^\d{10}$/.test(x), { error: 'DIČ má 10 číslic, napríklad 2012345678.' }),
  icDph: z
    .string()
    .transform((x) => bezMedzier(x).toUpperCase())
    .refine((x) => x === '' || /^[A-Z]{2}[0-9A-Z]{2,13}$/.test(x), {
      error: 'IČ DPH zadajte s kódom krajiny, napríklad SK2012345678.',
    }),
})

export type VstupFirmy = z.input<typeof udajeFirmySchema>

/** Ktoré údaje firmy v PDF ešte chýbajú (zástupné texty, ktoré ostanú v ponuke). */
export function chybajuceUdajeFirmy(n: Pick<NastaveniaAplikacie, 'firma' | 'logo'>): string[] {
  const out: string[] = []
  if (!n.logo) out.push('[LOGO FIRMY]')
  if (!n.firma.nazov.trim()) out.push('[NÁZOV FIRMY]')
  if (!n.firma.adresa.trim()) out.push('[ADRESA FIRMY]')
  if (!n.firma.ico.trim()) out.push('[IČO]')
  if (!n.firma.dic.trim()) out.push('[DIČ]')
  if (!n.firma.icDph.trim()) out.push('[IČ DPH]')
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Rozpočty (percentá)
// ---------------------------------------------------------------------------------------------------------------

/** Pole v percentách → podiel s presnosťou na `miest` desatinných miest; null = prázdne alebo neplatné. */
function percentaNaPodiel(text: string, miest: number): Cislo | null {
  const num = parseNum(text)
  if (num === null) return null
  return cislo(d(num).div(STO).toDecimalPlaces(miest, D.ROUND_HALF_UP))
}

function poleVPercentach(nazov: string, max: number, moznosti: { prazdne?: boolean; miest: number }) {
  return z.string().transform((text, ctx): Cislo | null => {
    if (moznosti.prazdne && text.trim() === '') return null
    const num = parseNum(text)
    if (num === null) {
      ctx.addIssue({ code: 'custom', message: `${nazov} musí byť číslo v percentách, napríklad „${nazov === 'Sadzba DPH' ? '23' : '20'}“.` })
      return z.NEVER
    }
    if (d(num).isNeg() || d(num).gt(max)) {
      ctx.addIssue({ code: 'custom', message: `${nazov} musí byť od 0 do ${max} %.` })
      return z.NEVER
    }
    return percentaNaPodiel(text, moznosti.miest)
  })
}

export const rozpoctySchema = z.strictObject({
  sadzbaDph: poleVPercentach('Sadzba DPH', 100, { miest: 4 }).pipe(z.string()),
  predvolenaPrirazka: poleVPercentach('Predvolená prirážka', 1000, { miest: 10 }).pipe(z.string()),
  minimalnaPrirazka: poleVPercentach('Minimálna prirážka', 1000, { prazdne: true, miest: 10 }),
})

export type VstupRozpoctov = z.input<typeof rozpoctySchema>

// ---------------------------------------------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------------------------------------------

/** Najviac tokenov denného limitu (ochrana pred preklepom; bigint v DB unesie viac). */
export const MAX_LIMIT_TOKENOV = 1_000_000_000
/** Najviac USD denného limitu na používateľa. */
export const MAX_LIMIT_USD = 10_000

export const aiSchema = z.strictObject({
  zapnute: z.boolean(),
  limitTokenov: z.string().transform((text, ctx): number | null => {
    const t = bezMedzier(text)
    if (t === '') return null
    if (!/^\d+$/.test(t) || d(t).gt(MAX_LIMIT_TOKENOV)) {
      ctx.addIssue({ code: 'custom', message: `Denný limit tokenov musí byť celé číslo od 0 do ${tisice(MAX_LIMIT_TOKENOV)} alebo prázdne (bez limitu).` })
      return z.NEVER
    }
    // celé číslo ≤ 10⁹ sa do `number` zmestí presne (nie sú to peniaze)
    return Number(t)
  }),
  limitNakladovUsd: z.string().transform((text, ctx): Cislo | null => {
    if (text.trim() === '') return null
    const num = parseNum(text.replace(/usd|\$/gi, ''))
    if (num === null || d(num).isNeg() || d(num).gt(MAX_LIMIT_USD)) {
      ctx.addIssue({ code: 'custom', message: `Denný limit nákladov musí byť suma od 0 do ${tisice(MAX_LIMIT_USD)} USD alebo prázdne (bez limitu).` })
      return z.NEVER
    }
    if (d(num).decimalPlaces() > 4) {
      ctx.addIssue({ code: 'custom', message: 'Denný limit nákladov smie mať najviac 4 desatinné miesta.' })
      return z.NEVER
    }
    return cislo(d(num))
  }),
})

export type VstupAi = z.input<typeof aiSchema>

/** Prvá hláška validácie (do tichého riadku pod formulárom). */
export function prvaChybaVstupu(e: z.ZodError): string {
  return e.issues[0]?.message ?? 'Údaje nie sú platné.'
}
