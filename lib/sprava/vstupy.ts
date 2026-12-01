/**
 * Vstupy Správy: Zod schémy so slovenskými hláškami pre formuláre aj server actions (rovnaké pravidlá na oboch
 * stranách, bez serverových závislostí). Čísla sa píšu ako v poliach aplikácie („12,50“, „1 200“, „12 %“) a ukladajú
 * ako desatinné reťazce s presnosťou stĺpca (ceny 4, množstvá 3 desatinné miesta); percentá → podiel (12 → 0,12).
 */
import { z } from '@/lib/zod'
import { POLIA_UDAJOV_CENNIKA } from '@/lib/cennik/polozka'
import type { Cislo } from '@/lib/kalkulacia'
import { jeTvarDatumu, parseDatum, parseNum } from '@/lib/kalkulacia/format'
import { cislo, d, D, STO } from '@/lib/kalkulacia/desatinne'
import { MODULY } from '@/lib/moduly'
import { rozpoctySchema } from '@/lib/nastavenia/vstupy'
import { naPresnost, PRAVIDLA_CISEL, terminSchema } from '@/lib/operacie'
import { dicSchema, icDphSchema, icoSchema, viesSchema } from '@/lib/vies/vstupy'

/** Prvá hláška validácie. */
export function prvaChybaSpravy(e: z.ZodError): string {
  return e.issues[0]?.message ?? 'Údaje nie sú platné.'
}

/**
 * Pole prvej chyby vstupu ako cesta s bodkami (`kod`, `cena.nakupMj`, `predvolenePlatby.0.podiel`) – obrazovka ňou
 * priradí hlášku servera k vstupu formulára; chyba celého vstupu (bez cesty) = `undefined`.
 */
export function poleChybySpravy(e: z.ZodError): string | undefined {
  const cesta = e.issues[0]?.path ?? []
  return cesta.length > 0 ? cesta.map(String).join('.') : undefined
}

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const RE_KOD_VYMERY = /^[a-z_][a-z0-9_]{0,59}$/

export const idSpravySchema = z.string().regex(RE_UUID, { error: 'Záznam neexistuje.' })

export const KODY_MODULOV: readonly string[] = MODULY.map((m) => m.kod)

export const modulKodSchema = z.string().refine((k) => KODY_MODULOV.includes(k), { error: 'Vyberte konfigurátor.' })

const text = (max: number, nazov: string) => z.string().max(max, { error: `${nazov} smie mať najviac ${max} znakov.` })

/** Platný dátum `YYYY-MM-DD`; pripúšťa aj „12. 11. 2026“ / „12.11.2026“ (formátovač `parseDatum`, ako pole dátumu). */
export function datumZTextu(vstup: string): string | null {
  return parseDatum(vstup)
}

export const datumSchema = z.string().transform((t, ctx) => {
  const datum = datumZTextu(t)
  if (datum === null) {
    ctx.addIssue({ code: 'custom', message: jeTvarDatumu(t) ? 'Taký dátum neexistuje.' : 'Dátum zadajte v tvare D. M. RRRR alebo RRRR-MM-DD, napríklad 1. 12. 2026.' })
    return z.NEVER
  }
  return datum
})

/** Číslo z poľa (cena, množstvo); prázdne = null. Záporné, neplatné alebo príliš veľké číslo je chyba. */
export function cisloZTextu(vstup: string, druh: 'cena' | 'mnozstvo'): { ok: true; hodnota: Cislo | null } | { ok: false } {
  if (vstup.trim() === '') return { ok: true, hodnota: null }
  const num = parseNum(vstup.replace(/€|eur/gi, ''))
  if (num === null || d(num).isNeg()) return { ok: false }
  const x = naPresnost(num, druh)
  if (d(x).gt(PRAVIDLA_CISEL[druh].max)) return { ok: false }
  return { ok: true, hodnota: x }
}

/** Percentá z poľa → podiel (12 → 0,12) na 10 desatinných miest; prázdne = null. */
export function podielZPercent(vstup: string, max: number): { ok: true; hodnota: Cislo | null } | { ok: false } {
  if (vstup.trim() === '') return { ok: true, hodnota: null }
  const num = parseNum(vstup)
  if (num === null || d(num).isNeg() || d(num).gt(max)) return { ok: false }
  return { ok: true, hodnota: cislo(d(num).div(STO).toDecimalPlaces(10, D.ROUND_HALF_UP)) }
}

const poleCeny = (nazov: string) =>
  z.string().transform((t, ctx): Cislo | null => {
    const v = cisloZTextu(t, 'cena')
    if (v.ok) return v.hodnota
    ctx.addIssue({ code: 'custom', message: `${nazov} musí byť nezáporná suma v €, napríklad „12,50“.` })
    return z.NEVER
  })

const poleRabatu = z.string().transform((t, ctx): Cislo | null => {
  const v = podielZPercent(t, 100)
  if (v.ok) return v.hodnota
  ctx.addIssue({ code: 'custom', message: 'Rabat musí byť od 0 do 100 %, napríklad „12“.' })
  return z.NEVER
})

const poleMnozstva = z.string().transform((t, ctx): Cislo | null => {
  const v = cisloZTextu(t, 'mnozstvo')
  if (v.ok && (v.hodnota === null || d(v.hodnota).gt(0))) return v.hodnota
  ctx.addIssue({ code: 'custom', message: 'Predvolené množstvo musí byť kladné číslo, napríklad „1“ alebo „2,5“; prázdne = 1.' })
  return z.NEVER
})

const poleVazby = z.string().transform((t, ctx): string | null => {
  const x = t.trim()
  if (x === '') return null
  if (!RE_KOD_VYMERY.test(x)) {
    ctx.addIssue({ code: 'custom', message: 'Väzba musí byť kód výmery, napríklad „steny“ alebo „podlaha_laminat“.' })
    return z.NEVER
  }
  return x
})

/** Údaje položky cenníka: iba polia cenníka (výrobca, popis, typ, orientácia, rozmer, kodProduktu, profesia). */
export const udajeCennikaSchema = z
  .record(z.string(), text(4000, 'Údaj'))
  .refine((u) => Object.keys(u).every((k) => (POLIA_UDAJOV_CENNIKA as readonly string[]).includes(k)), {
    error: `Údaje cenníka smú mať iba polia ${POLIA_UDAJOV_CENNIKA.join(', ')}.`,
  })
  .transform((u) => Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v.replace(/\r\n?/g, '\n').trim()]).filter(([, v]) => v !== '')))

const kodSchema = text(100, 'Kód').transform((t) => (t.trim() === '' ? null : t.trim()))

/** Polia položky cenníka (bez predvolených hodnôt – spoločné pre založenie aj úpravu). */
const poliaPolozky = {
  nazov: z.string().trim().min(1, { error: 'Zadajte názov položky.' }).max(500, { error: 'Názov smie mať najviac 500 znakov.' }),
  mj: z.string().trim().max(20, { error: 'MJ smie mať najviac 20 znakov.' }),
  modulKod: modulKodSchema,
  sekcia: z.string().trim().max(200, { error: 'Sekcia smie mať najviac 200 znakov.' }),
  kod: kodSchema,
  popis: z.string().trim().max(4000, { error: 'Popis smie mať najviac 4000 znakov.' }),
  udaje: udajeCennikaSchema,
  poradie: z.int({ error: 'Poradie musí byť celé číslo.' }).min(0).max(1_000_000),
  predvoleneMnozstvo: poleMnozstva,
  predvolenaVazba: poleVazby,
  poznamka: text(4000, 'Poznámka'),
  dodavatelId: idSpravySchema.nullable(),
}

/** Nová cena položky (platí od dátumu; aspoň nákup alebo cenníková cena). */
export const novaCenaSchema = z
  .strictObject({
    /** prázdne = dnes */
    platnostOd: z.string().optional(),
    nakupMj: poleCeny('Nákup / MJ').optional(),
    cennikovaCena: poleCeny('Cenníková cena').optional(),
    /** v percentách */
    rabat: poleRabatu.optional(),
    zdrojPopis: text(300, 'Popis zdroja').optional(),
    dodavatelId: idSpravySchema.nullable().optional(),
    /**
     * zadaná cena (nákup aj cenníková) je s DPH – server ju prepočíta sadzbou z Nastavení na cenu bez DPH (kolo k25 R1);
     * chýba = bez DPH
     */
    sDph: z.boolean({ error: 'Zvoľte, či je cena bez DPH alebo s DPH.' }).optional(),
  })
  .transform((c, ctx) => {
    const datum = c.platnostOd === undefined || c.platnostOd.trim() === '' ? null : datumZTextu(c.platnostOd)
    if (c.platnostOd !== undefined && c.platnostOd.trim() !== '' && datum === null) {
      ctx.addIssue({ code: 'custom', message: jeTvarDatumu(c.platnostOd) ? 'Taký dátum neexistuje.' : 'Dátum platnosti zadajte v tvare D. M. RRRR, napríklad 1. 12. 2026.' })
      return z.NEVER
    }
    const nakupMj = c.nakupMj ?? null
    const cennikovaCena = c.cennikovaCena ?? null
    if (nakupMj === null && cennikovaCena === null) {
      ctx.addIssue({ code: 'custom', message: 'Zadajte nákup / MJ alebo cenníkovú cenu.' })
      return z.NEVER
    }
    return {
      platnostOd: datum,
      nakupMj,
      cennikovaCena,
      rabat: cennikovaCena === null ? null : (c.rabat ?? null),
      zdrojPopis: (c.zdrojPopis ?? '').trim(),
      dodavatelId: c.dodavatelId ?? null,
      sDph: c.sDph ?? false,
    }
  })

export type VstupNovejCeny = z.input<typeof novaCenaSchema>
export type NovaCena = z.output<typeof novaCenaSchema>

export const polozkaCennikaSchema = z.strictObject({
  nazov: poliaPolozky.nazov,
  mj: poliaPolozky.mj.default(''),
  modulKod: poliaPolozky.modulKod,
  sekcia: poliaPolozky.sekcia.default(''),
  // prefault: predvolená hodnota prejde transformáciou ('' → null)
  kod: poliaPolozky.kod.prefault(''),
  popis: poliaPolozky.popis.default(''),
  udaje: poliaPolozky.udaje.prefault({}),
  /** vynechané = na koniec sekcie */
  poradie: poliaPolozky.poradie.optional(),
  predvoleneMnozstvo: poliaPolozky.predvoleneMnozstvo.prefault(''),
  predvolenaVazba: poliaPolozky.predvolenaVazba.prefault(''),
  poznamka: poliaPolozky.poznamka.default(''),
  dodavatelId: poliaPolozky.dodavatelId.default(null),
  /** prvá cena (voliteľná) */
  cena: novaCenaSchema.optional(),
})

export type VstupPolozkyCennika = z.input<typeof polozkaCennikaSchema>
export type NovaPolozkaCennika = z.output<typeof polozkaCennikaSchema>

/**
 * Vlastná prirážka položky v % („38“, „120“; prázdne = podľa konfigurátora) → podiel – iba konfigurátor s predajom
 * z cenníka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §10.1 bod 11); 0 – 1 000 % ako prirážka konfigurátora.
 */
export const vlastnaPrirazkaSchema = z.string().transform((t, ctx): Cislo | null => {
  const v = podielZPercent(t.replace(/%/g, ''), 1000)
  if (v.ok) return v.hodnota
  ctx.addIssue({ code: 'custom', message: 'Vlastná prirážka musí byť od 0 do 1 000 %, napríklad „38“.' })
  return z.NEVER
})

export const zmenyPolozkyCennikaSchema = z
  .strictObject({ ...poliaPolozky, vlastnaPrirazka: vlastnaPrirazkaSchema })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

export type VstupZmienPolozkyCennika = z.input<typeof zmenyPolozkyCennikaSchema>
export type ZmenyPolozkyCennika = z.output<typeof zmenyPolozkyCennikaSchema>

const archivovaneSchema = z.enum(['aktivne', 'archivovane', 'vsetky'])

export const filterCennikaSchema = z.strictObject({
  /** kód modulu; vynechané = všetky */
  modul: modulKodSchema.optional(),
  /** názov sekcie; '' = nezaradené; vynechané = všetky */
  sekcia: z.string().max(200).optional(),
  /** id dodávateľa alebo „bez“ (položky bez dodávateľa) */
  dodavatelId: z.union([idSpravySchema, z.literal('bez')]).optional(),
  bezCeny: z.boolean().optional(),
  archivovane: archivovaneSchema.default('aktivne'),
  hladat: z.string().max(200).optional(),
  strana: z.int().min(1).default(1),
  naStranu: z.int().min(1).max(500).default(50),
})

export type VstupFiltraCennika = z.input<typeof filterCennikaSchema>
export type FilterCennika = z.output<typeof filterCennikaSchema>

/** Filtre obrazovky Cenník pre počty (`poctyCennika`) – tie isté hodnoty ako stav v adrese, bez strany. */
export const filterPoctovSchema = z.strictObject({
  modul: modulKodSchema.nullable().default(null),
  sekcia: z.string().max(200).nullable().default(null),
  dodavatel: z.union([idSpravySchema, z.literal('bez')]).nullable().default(null),
  zobrazenie: z.enum(['aktivne', 'bezCeny', 'archivovane']).default('aktivne'),
  hladat: z.string().max(200).default(''),
})

export type VstupFiltraPoctov = z.input<typeof filterPoctovSchema>

const zoznamIdSchema = z
  .array(idSpravySchema)
  .min(1, { error: 'Vyberte aspoň jednu položku.' })
  .max(5000, { error: 'Naraz najviac 5 000 položiek.' })

export const zmenaCienSchema = z.strictObject({
  ids: zoznamIdSchema,
  /** percentá, napr. „5“ alebo „-3,5“ */
  percento: z.string().transform((t, ctx): Cislo => {
    const num = parseNum(t)
    if (num === null || d(num).isZero() || d(num).lt('-99.99') || d(num).gt('1000')) {
      ctx.addIssue({ code: 'custom', message: 'Zmena ceny musí byť percento od −99,99 do 1 000 (nie 0), napríklad „5“ alebo „-3,5“.' })
      return z.NEVER
    }
    return cislo(d(num))
  }),
  /** prázdne = dnes */
  platnostOd: z.string().optional(),
  zdrojPopis: text(300, 'Popis zdroja').optional(),
})

export type VstupZmenyCien = z.input<typeof zmenaCienSchema>

export const presunDoSekcieSchema = z.strictObject({ ids: zoznamIdSchema, sekcia: poliaPolozky.sekcia })

export const archivaciaSchema = z.strictObject({ ids: zoznamIdSchema, archivovat: z.boolean() })

// ---------------------------------------------------------------------------------------------------------------
// Uloženie položky zákazky do cenníka
// ---------------------------------------------------------------------------------------------------------------

export const ulozDoCennikaSchema = z.strictObject({
  verziaId: idSpravySchema,
  modulKod: modulKodSchema,
  /** id položky zákazky */
  polozkaId: idSpravySchema,
  ciel: z.discriminatedUnion('druh', [
    z.strictObject({
      druh: z.literal('nova'),
      /** id novej položky cenníka od klienta (`crypto.randomUUID()`) – opakované odoslanie nevytvorí druhú */
      katalogPolozkaId: idSpravySchema.optional(),
      /** sekcia v cenníku; vynechané = názov sekcie položky v zákazke */
      sekcia: poliaPolozky.sekcia.optional(),
    }),
    z.strictObject({ druh: z.literal('existujuca'), katalogPolozkaId: idSpravySchema }),
  ]),
  /** platnosť ceny; prázdne = dnes */
  platnostOd: z.string().optional(),
  /** zapísať odkaz do položky na serveri v tej istej transakcii (dávka s kontrolou verzie riadku) */
  zapisatOdkaz: z.strictObject({ davkaId: idSpravySchema, ocakavanaVerziaPolozky: z.int().min(0) }).optional(),
})

export type VstupUlozeniaDoCennika = z.input<typeof ulozDoCennikaSchema>

// ---------------------------------------------------------------------------------------------------------------
// Dodávatelia
// ---------------------------------------------------------------------------------------------------------------

const poliaDodavatela = {
  nazov: z.string().trim().min(1, { error: 'Zadajte názov dodávateľa.' }).max(200, { error: 'Názov smie mať najviac 200 znakov.' }),
  ico: icoSchema,
  /** DIČ, IČ DPH a adresa (kolo k9); `vies` = výsledok „Overiť vo VIES“ pre to isté IČ DPH */
  dic: dicSchema,
  icDph: icDphSchema,
  adresa: z
    .string()
    .trim()
    .max(500, { error: 'Adresa smie mať najviac 500 znakov.' })
    .transform((x) =>
      x
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter(Boolean)
        .join('\n'),
    ),
  vies: viesSchema.nullable(),
  kontakt: z.string().trim().max(200, { error: 'Kontakt smie mať najviac 200 znakov.' }),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((x) => x === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x), { error: 'E-mail nie je platný.' }),
  telefon: z.string().trim().max(50, { error: 'Telefón smie mať najviac 50 znakov.' }),
  web: z.string().trim().max(300, { error: 'Web smie mať najviac 300 znakov.' }),
  poznamka: z.string().trim().max(4000, { error: 'Poznámka smie mať najviac 4000 znakov.' }),
  /** predvolený rabat z cenníkovej ceny v %; prázdne = žiadny */
  predvolenyRabat: z.string().transform((t, ctx): Cislo | null => {
    const v = podielZPercent(t, 100)
    if (v.ok) return v.hodnota
    ctx.addIssue({ code: 'custom', message: 'Rabat musí byť od 0 do 100 %, napríklad „12“; prázdne = žiadny.' })
    return z.NEVER
  }),
}

export const dodavatelSchema = z.strictObject({
  nazov: poliaDodavatela.nazov,
  ico: poliaDodavatela.ico.default(''),
  dic: poliaDodavatela.dic.default(''),
  icDph: poliaDodavatela.icDph.default(''),
  adresa: poliaDodavatela.adresa.default(''),
  vies: poliaDodavatela.vies.default(null),
  kontakt: poliaDodavatela.kontakt.default(''),
  email: poliaDodavatela.email.default(''),
  telefon: poliaDodavatela.telefon.default(''),
  web: poliaDodavatela.web.default(''),
  poznamka: poliaDodavatela.poznamka.default(''),
  predvolenyRabat: poliaDodavatela.predvolenyRabat.prefault(''),
})

export type VstupDodavatela = z.input<typeof dodavatelSchema>

export const zmenyDodavatelaSchema = z
  .strictObject(poliaDodavatela)
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

export type VstupZmienDodavatela = z.input<typeof zmenyDodavatelaSchema>

export const filterDodavatelovSchema = z.strictObject({
  stav: z.enum(['aktivni', 'neaktivni', 'vsetci']).default('vsetci'),
  hladat: z.string().max(200).optional(),
})

export type VstupFiltraDodavatelov = z.input<typeof filterDodavatelovSchema>

// ---------------------------------------------------------------------------------------------------------------
// Číselníky
// ---------------------------------------------------------------------------------------------------------------

export const mernaJednotkaSchema = z.strictObject({
  znacka: z
    .string()
    .trim()
    .min(1, { error: 'Zadajte značku MJ, napríklad „m²“.' })
    .max(20, { error: 'Značka MJ smie mať najviac 20 znakov.' }),
  nazov: z.string().trim().max(100, { error: 'Názov smie mať najviac 100 znakov.' }).default(''),
})

export const zmenyMernejJednotkySchema = z
  .strictObject({ nazov: z.string().trim().max(100, { error: 'Názov smie mať najviac 100 znakov.' }), aktivna: z.boolean() })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

const nazovSablonySekcie = z
  .string()
  .trim()
  .min(1, { error: 'Zadajte názov sekcie, napríklad „Práce murárske“.' })
  .max(200, { error: 'Názov sekcie smie mať najviac 200 znakov.' })

export const sablonaSekcieSchema = z.strictObject({ modulKod: modulKodSchema, nazov: nazovSablonySekcie })

export const zmenySablonySekcieSchema = z
  .strictObject({ nazov: nazovSablonySekcie, aktivna: z.boolean() })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

const kodMiestnosti = z
  .string()
  .trim()
  .min(1, { error: 'Zadajte kód miestnosti, napríklad „1.01“.' })
  .max(20, { error: 'Kód miestnosti smie mať najviac 20 znakov.' })

export const sablonaMiestnostiSchema = z.strictObject({
  kod: kodMiestnosti,
  nazov: z.string().trim().max(200, { error: 'Názov smie mať najviac 200 znakov.' }).default(''),
})

export const zmenySablonyMiestnostiSchema = z
  .strictObject({ kod: kodMiestnosti, nazov: z.string().trim().max(200, { error: 'Názov smie mať najviac 200 znakov.' }), aktivna: z.boolean() })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

/** Nové poradie: zoznam id (alebo značiek MJ, kódov modulov) v želanom poradí. */
export const poradieSchema = z.array(z.string().min(1).max(100)).min(1, { error: 'Poradie je prázdne.' }).max(1000)

// ---------------------------------------------------------------------------------------------------------------
// Konfigurátory, texty ponuky, história
// ---------------------------------------------------------------------------------------------------------------

/** Najdlhší popis konfigurátora na dlaždici (rovnaký limit ako v DB). */
export const MAX_POPIS_KONFIGURATORA = 160
/** Najviac predvolených poznámok a splátok (rovnako ako modul zákazky). */
export const MAX_POZNAMOK = 50
export const MAX_SPLATOK = 20

const prirazkaVPercentach = (hlaska: string) =>
  z.string().transform((t, ctx): Cislo | null => {
    const v = podielZPercent(t, 1000)
    if (v.ok) return v.hodnota
    ctx.addIssue({ code: 'custom', message: hlaska })
    return z.NEVER
  })

/** Podiel splátky v % („50“, „33,33“) → podiel s presnosťou splátky (6 desatinných miest, 0 až 1). */
export function podielSplatky(t: string): Cislo | null {
  const num = parseNum(t)
  if (num === null || d(num).lte(0) || d(num).gt(100)) return null
  const podiel = d(num).div(STO)
  return podiel.decimalPlaces() > PRAVIDLA_CISEL.podiel.miest ? null : cislo(podiel)
}

/** Súčet splátok je 100 % (podiely ako desatinné reťazce). */
export function sucetSplatokSedi(podiely: readonly Cislo[]): boolean {
  return podiely.reduce((s, p) => s.plus(d(p)), d('0')).eq(1)
}

const predvoleneSplatkySchema = z
  .array(
    z.strictObject({
      /** v percentách */
      podiel: z.string().transform((t, ctx): Cislo => {
        const v = podielSplatky(t)
        if (v !== null) return v
        ctx.addIssue({ code: 'custom', message: 'Podiel splátky musí byť od 0 do 100 %, napríklad „50“ (najviac 4 desatinné miesta).' })
        return z.NEVER
      }),
      udalost: z.string().trim().max(300, { error: 'Text splátky smie mať najviac 300 znakov.' }),
    }),
  )
  .max(MAX_SPLATOK, { error: `Najviac ${MAX_SPLATOK} splátok.` })
  .superRefine((splatky, ctx) => {
    if (splatky.length > 0 && !sucetSplatokSedi(splatky.map((s) => s.podiel))) {
      const sucet = splatky.reduce((x, s) => x.plus(d(s.podiel)), d('0')).times(100)
      ctx.addIssue({ code: 'custom', message: `Súčet splátok je ${cislo(sucet).replace('.', ',')} %, musí byť 100 % (alebo bez splátok).` })
    }
  })

export const zmenyKonfiguratoraSchema = z
  .strictObject({
    skryty: z.boolean(),
    predvoleneZapnuty: z.boolean(),
    /** v percentách; prázdne = z Nastavení */
    predvolenaPrirazka: prirazkaVPercentach('Predvolená prirážka musí byť od 0 do 1 000 %, prázdna = spoločná.'),
    /** v percentách; prázdne = spoločná minimálna prirážka */
    minimalnaPrirazka: prirazkaVPercentach('Minimálna prirážka musí byť od 0 do 1 000 %, prázdna = spoločná.'),
    /** text na dlaždici rozcestníka; prázdny = predvolený text aplikácie */
    popis: z
      .string()
      .transform((t) => t.replace(/\s+/g, ' ').trim())
      .pipe(z.string().max(MAX_POPIS_KONFIGURATORA, { error: `Popis smie mať najviac ${MAX_POPIS_KONFIGURATORA} znakov.` })),
    /** poznámky novej zákazky (prázdne riadky sa vynechajú) */
    predvolenePoznamky: z
      .array(z.string().max(4000, { error: 'Poznámka smie mať najviac 4000 znakov.' }))
      .transform((p) => p.map((x) => x.replace(/\r\n?/g, '\n').trim()).filter((x) => x !== ''))
      .pipe(z.array(z.string()).max(MAX_POZNAMOK, { error: `Najviac ${MAX_POZNAMOK} poznámok.` })),
    /** termín novej zákazky (tvar termínu modulu; Správa ponúka „dohodou“ s voľným textom) */
    predvolenyTermin: z
      .strictObject({
        rezim: terminSchema.shape.rezim.default('dohoda'),
        od: terminSchema.shape.od.default(null),
        do: terminSchema.shape.do.default(null),
        text: z.string().trim().max(500, { error: 'Text termínu smie mať najviac 500 znakov.' }),
      }),
    /** splátky novej zákazky (podiel v %, súčet 100 % alebo žiadne) */
    predvolenePlatby: predvoleneSplatkySchema,
  })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

export type VstupZmienKonfiguratora = z.input<typeof zmenyKonfiguratoraSchema>
export type ZmenyKonfiguratora = z.output<typeof zmenyKonfiguratoraSchema>

/** Pravidlá cien (Správa → Ceny a prirážky): polia v % ako v Nastaveniach rozpočtov, upozornenie na starú cenu v mesiacoch. */
export const MAX_MESIACOV_STAREJ_CENY = 120

export const pravidlaCienSchema = z
  .strictObject({
    sadzbaDph: rozpoctySchema.shape.sadzbaDph,
    predvolenaPrirazka: rozpoctySchema.shape.predvolenaPrirazka,
    minimalnaPrirazka: rozpoctySchema.shape.minimalnaPrirazka,
    /** mesiace; prázdne = vypnuté */
    staraCenaMesiacov: z.string().transform((t, ctx): number | null => {
      const x = t.trim()
      if (x === '') return null
      if (!/^\d+$/.test(x) || Number(x) < 1 || Number(x) > MAX_MESIACOV_STAREJ_CENY) {
        ctx.addIssue({ code: 'custom', message: `Zadajte celý počet mesiacov od 1 do ${MAX_MESIACOV_STAREJ_CENY}, napríklad „6“; prázdne = bez upozornenia.` })
        return z.NEVER
      }
      return Number(x)
    }),
    /** „Cenníkové ceny dodávateľov zadávam s DPH“ – predvolený režim formulára ceny a importu (kolo k25 R1) */
    zadanieCienSDph: z.boolean({ error: 'Zvoľte, či cenníkové ceny zadávate bez DPH alebo s DPH.' }),
  })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

export type VstupPravidielCien = z.input<typeof pravidlaCienSchema>

export const textyPonukySchema = z.strictObject({
  uvod: z.string().max(10_000, { error: 'Úvod smie mať najviac 10 000 znakov.' }).transform((t) => t.replace(/\r\n?/g, '\n').trim()),
  zaver: z.string().max(10_000, { error: 'Záver smie mať najviac 10 000 znakov.' }).transform((t) => t.replace(/\r\n?/g, '\n').trim()),
  platnostDni: z.int({ error: 'Platnosť ponuky musí byť celé číslo dní.' }).min(1, { error: 'Platnosť ponuky je 1 až 365 dní.' }).max(365, { error: 'Platnosť ponuky je 1 až 365 dní.' }),
})

export type VstupTextovPonuky = z.input<typeof textyPonukySchema>

/**
 * Entity AuditLogu, ktoré patria zákazke (rozpočet, miestnosti, voľby konfigurátora, klient). Bez zákazky (`zakazka_id`
 * null) sú to záznamy zmazanej zákazky – História ich ukáže pod „Zmazané zákazky“, nie medzi zmenami Správy (fáza C k21).
 */
export const ENTITY_ZAKAZIEK = ['zakazka', 'zakazka_klient', 'verzia', 'modul', 'sekcia', 'polozka', 'vymera', 'konfig', 'miestnost'] as const

export const filterHistorieSchema = z.strictObject({
  zakazkaId: idSpravySchema.optional(),
  /** id používateľa (Better Auth – text) */
  ktoId: z.string().min(1).max(100).optional(),
  /** od dátumu (vrátane), Europe/Bratislava */
  od: datumSchema.optional(),
  /** do dátumu (vrátane), Europe/Bratislava */
  do: datumSchema.optional(),
  /** typ operácie, napr. „polozka.uprav“; s bodkou na konci predpona („cennik.“ = všetky operácie cenníka) */
  operacia: z.string().min(1).max(100).optional(),
  /** viac typov operácií naraz (stačí jedna zhoda), každá ako `operacia` – napr. celý rozpočet zákazky */
  operacie: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
  /** iba zmeny mimo zákaziek (cenník, číselníky, nastavenia, používatelia) – bez záznamov zmazaných zákaziek */
  mimoZakaziek: z.boolean().optional(),
  /** iba záznamy zmazaných zákaziek (entity zákazky `ENTITY_ZAKAZIEK` bez zákazky) */
  zmazaneZakazky: z.boolean().optional(),
  /** typ entity, napr. „katalog_polozka“ */
  entita: z.string().min(1).max(60).optional(),
  zdroj: z.enum(['rucne', 'ai', 'import', 'system']).optional(),
  strana: z.int().min(1).default(1),
  naStranu: z.int().min(1).max(500).default(50),
})

export type VstupFiltraHistorie = z.input<typeof filterHistorieSchema>
export type FilterHistorie = z.output<typeof filterHistorieSchema>

// ---------------------------------------------------------------------------------------------------------------
// Zostavy konfigurátorov
// ---------------------------------------------------------------------------------------------------------------

/** Najdlhší popis zostavy (rovnaký limit ako v DB) a najviac položiek v zostave. */
export const MAX_POPIS_ZOSTAVY = 300
export const MAX_POLOZIEK_ZOSTAVY = 200
/** Najväčší koeficient výmery (rovnako ako v DB). */
export const MAX_KOEFICIENT = 100

const nazovZostavy = z
  .string()
  .transform((t) => t.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1, { error: 'Zadajte názov zostavy, napríklad „Maľovanie bytu“.' }).max(200, { error: 'Názov zostavy smie mať najviac 200 znakov.' }))

const popisZostavy = z
  .string()
  .transform((t) => t.replace(/\s+/g, ' ').trim())
  .pipe(z.string().max(MAX_POPIS_ZOSTAVY, { error: `Popis zostavy smie mať najviac ${MAX_POPIS_ZOSTAVY} znakov.` }))

/** Koeficient výmery („1,1“ = rezerva 10 %); prázdny = 1. */
export function koeficientZTextu(t: string): Cislo | null {
  if (t.trim() === '') return '1'
  const num = parseNum(t)
  if (num === null || d(num).lte(0) || d(num).gt(MAX_KOEFICIENT) || d(num).decimalPlaces() > 4) return null
  return cislo(d(num))
}

const poleKoeficientu = z.string().transform((t, ctx): Cislo => {
  const k = koeficientZTextu(t)
  if (k !== null) return k
  ctx.addIssue({ code: 'custom', message: `Koeficient musí byť kladné číslo do ${MAX_KOEFICIENT} s najviac 4 desatinnými miestami, napríklad „1,1“ (rezerva 10 %).` })
  return z.NEVER
})

const pevneMnozstvo = z.string().transform((t, ctx): Cislo => {
  const v = cisloZTextu(t, 'mnozstvo')
  if (v.ok && v.hodnota !== null && d(v.hodnota).gt(0)) return v.hodnota
  ctx.addIssue({ code: 'custom', message: 'Zadajte množstvo väčšie ako 0, napríklad „1“ alebo „2,5“.' })
  return z.NEVER
})

/** Pravidlo množstva položky zostavy (lib/zostavy): ako v cenníku, pevné množstvo, alebo z výmery × koeficient. */
export const pravidloMnozstvaSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('cennik') }),
  z.strictObject({ druh: z.literal('pevne'), mnozstvo: pevneMnozstvo }),
  z.strictObject({
    druh: z.literal('vymera'),
    kod: z.string().trim().regex(RE_KOD_VYMERY, { error: 'Zadajte kód výmery, napríklad „steny“ alebo „podlahy_spolu“.' }),
    koeficient: poleKoeficientu.prefault(''),
  }),
])

export const polozkaZostavySchema = z.strictObject({
  katalogPolozkaId: idSpravySchema,
  pravidlo: pravidloMnozstvaSchema,
  /** predvolene vybraná; false = voliteľná */
  predvolene: z.boolean().default(true),
  /** skupina alternatív („vyberte jednu“); prázdna = bez skupiny */
  skupina: z
    .string()
    .transform((t) => t.replace(/\s+/g, ' ').trim())
    .pipe(z.string().max(100, { error: 'Skupina alternatív smie mať najviac 100 znakov.' }))
    .prefault(''),
})

/** Položky zostavy v poradí (poradie = index); každá položka cenníka najviac raz. */
const polozkyZostavySchema = z
  .array(polozkaZostavySchema)
  .max(MAX_POLOZIEK_ZOSTAVY, { error: `Zostava smie mať najviac ${MAX_POLOZIEK_ZOSTAVY} položiek.` })
  .superRefine((polozky, ctx) => {
    const videne = new Set<string>()
    polozky.forEach((p, i) => {
      if (videne.has(p.katalogPolozkaId)) ctx.addIssue({ code: 'custom', message: 'Táto položka cenníka už v zostave je.', path: [i, 'katalogPolozkaId'] })
      videne.add(p.katalogPolozkaId)
    })
  })

export const zostavaSchema = z.strictObject({
  modulKod: modulKodSchema,
  nazov: nazovZostavy,
  popis: popisZostavy.prefault(''),
  polozky: polozkyZostavySchema.default([]),
})

export type VstupZostavy = z.input<typeof zostavaSchema>
export type NovaZostava = z.output<typeof zostavaSchema>
export type VstupPolozkyZostavy = z.input<typeof polozkaZostavySchema>

export const zmenyZostavySchema = z
  .strictObject({ nazov: nazovZostavy, popis: popisZostavy, aktivna: z.boolean(), polozky: polozkyZostavySchema })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

export type VstupZmienZostavy = z.input<typeof zmenyZostavySchema>
export type ZmenyZostavy = z.output<typeof zmenyZostavySchema>
