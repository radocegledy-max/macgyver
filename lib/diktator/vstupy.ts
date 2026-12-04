/**
 * Zod validačné schémy pre Diktátor (používa CSP-bezpečný `@/lib/zod`).
 */
import { z } from '@/lib/zod'

const isoDatumSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dátum musí mať tvar RRRR-MM-DD.')
const farbaSchema = z.enum(['blue', 'amber', 'violet', 'emerald', 'rose', 'cyan', 'orange', 'lime'])
const smerSchema = z.enum(['backward', 'forward'])
const rezimDniSchema = z.enum(['workdays', 'calendar'])
const typNadvaznostiSchema = z.enum(['start', 'after', 'parallel_start', 'parallel_end'])
const stavKrokuSchema = z.enum(['otvorena', 'splnena', 'nesplnena', 'zrusena'])
const predvolbaCislovaniaSchema = z.enum([
  'year_seq',
  'seq_year',
  'short_compact',
  'prefix_year_seq',
  'prefix_short_seq',
  'prefix_seq',
  'custom',
])

export const krokProjektuDiktatoraSchema = z.object({
  id: z.string().trim().min(1).max(80),
  sablonaKrokId: z.string().trim().max(80).optional(),
  nazov: z.string().trim().min(1, 'Zadajte názov kroku.').max(200),
  popis: z.string().trim().max(800).default(''),
  trvanieDni: z.number().int().min(1).max(365),
  posunDni: z.number().int().min(-60).max(180),
  rezimNadvaznosti: typNadvaznostiSchema,
  predchodcoviaIds: z.array(z.string().trim().min(1).max(80)).max(30),
  farbaId: farbaSchema,
  osobaId: z.string().trim().max(120).default(''),
  osobaMeno: z.string().trim().max(160).optional(),
  osobaEmail: z.string().trim().max(200).optional(),
  doKalendara: z.boolean().default(true),
  doUloh: z.boolean().default(true),
  stav: stavKrokuSchema.default('otvorena'),
  poznamkaStavu: z.string().trim().max(500).default(''),
  dokonceneKedy: z.string().trim().max(60).optional(),
})

export const projektDiktatoraSchema = z.object({
  id: z.string().trim().min(1).max(100),
  firmaId: z.string().uuid('Vyberte firmu projektu.'),
  zakazkaId: z.string().uuid().nullable().optional(),
  cislo: z.string().trim().min(1, 'Zadajte číslo projektu / zákazky.').max(60),
  nazov: z.string().trim().min(1, 'Zadajte názov projektu.').max(240),
  terminIso: isoDatumSchema,
  startIso: isoDatumSchema,
  smerOverride: smerSchema.optional(),
  rezimDniOverride: rezimDniSchema.optional(),
  poznamka: z.string().trim().max(1500).default(''),
  archivovany: z.boolean().default(false),
  kroky: z.array(krokProjektuDiktatoraSchema).min(1, 'Projekt musí mať aspoň jeden krok.').max(80),
})

export const cislovanieFirmySchema = z.object({
  predvolba: predvolbaCislovaniaSchema,
  prefix: z.string().trim().max(12),
  sufix: z.string().trim().max(12),
  formatRoka: z.enum(['4', '2', 'none']),
  poziciaRoka: z.enum(['before', 'after']),
  oddelovacPrefix: z.string().max(4),
  oddelovacRokCislo: z.string().max(4),
  pocetNul: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  rokSerie: z.number().int().min(2020).max(2100),
  dalsieCislo: z.number().int().min(1).max(999999),
  nulovatRocne: z.boolean(),
  povolitRucnyPrepis: z.boolean(),
  pouzitVlastnuMasku: z.boolean(),
  maska: z.string().trim().min(1).max(60),
})

export const sablonaKrokuSchema = z.object({
  id: z.string().trim().min(1).max(80),
  nazov: z.string().trim().min(1, 'Zadajte názov kroku šablóny.').max(200),
  popis: z.string().trim().max(800).default(''),
  trvanieDni: z.number().int().min(1).max(365),
  posunDni: z.number().int().min(-60).max(180),
  rezimNadvaznosti: typNadvaznostiSchema,
  predchodcoviaIds: z.array(z.string().trim().min(1).max(80)).max(30),
  farbaId: farbaSchema,
  predvolenaOsobaId: z.string().trim().max(120).default(''),
  predvolenaOsobaMeno: z.string().trim().max(160).optional(),
  predvolenaOsobaEmail: z.string().trim().max(200).optional(),
  doKalendara: z.boolean().default(true),
  doUloh: z.boolean().default(true),
})

export const sablonaFirmySchema = z.object({
  firmaId: z.string().uuid(),
  smer: smerSchema,
  rezimDni: rezimDniSchema,
  vzorKalendara: z.string().trim().min(1).max(160),
  vzorUlohy: z.string().trim().min(1).max(160),
  autoKalendar: z.boolean(),
  autoUlohy: z.boolean(),
  kroky: z.array(sablonaKrokuSchema).min(1).max(60),
})

export const externeOsobaSchema = z.object({
  id: z.string().trim().min(1).max(80),
  meno: z.string().trim().min(1, 'Zadajte meno osoby.').max(140),
  email: z.string().trim().max(200).default(''),
  funkcia: z.string().trim().max(120).default(''),
  externe: z.literal(true).optional(),
})

export const nastaveniaDiktatoraSchema = z.object({
  zapnuteFirmyIds: z.array(z.string().uuid()).nullable(),
  cislovaniePodlaFirmy: z.record(z.string(), cislovanieFirmySchema),
  sablonyPodlaFirmy: z.record(z.string(), sablonaFirmySchema),
  externeOsoby: z.array(externeOsobaSchema).max(200),
})

export const posunCislaSchema = z
  .object({
    dalsieCislo: z.number().int().min(1).max(999999),
    rokSerie: z.number().int().min(2020).max(2100),
  })
  .optional()
