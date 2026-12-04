/**
 * Zod schémy validácie pre ukladanie harmonogramu zákazky a firemnej šablóny profesií/nadväzností v Správe.
 */
import { z } from '@/lib/zod'
import { jePlatnyDatum } from './sviatky'

const hexFarbaSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Farba musí byť platný hex kód (napr. #F41D1D).')

const datumIsoSchema = z
  .string()
  .trim()
  .refine(jePlatnyDatum, 'Zadajte platný dátum vo formáte RRRR-MM-DD.')

export const nadvaznostSchema = z.object({
  predchodcaId: z.string().trim().min(1).max(80),
  typ: z.enum(['FS', 'SS']),
  posunDni: z.number().int().min(-30).max(180),
})

export const profesiaHarmonogramuSchema = z.object({
  kod: z
    .string()
    .trim()
    .min(1, 'Zadajte kód profesie.')
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'Kód profesie môže obsahovať len malé písmená, čísla a pomlčku.'),
  nazov: z.string().trim().min(1, 'Zadajte názov profesie.').max(60),
  farbaPozadia: hexFarbaSchema,
  farbaTextu: hexFarbaSchema,
  poradie: z.number().int().min(0).max(999),
})

export const etapaHarmonogramuSchema = z.object({
  id: z.string().trim().min(1).max(80),
  profesiaKod: z.string().trim().min(1).max(40),
  nazov: z.string().trim().min(1, 'Zadajte názov etapy.').max(120),
  trvanieDni: z.number().int().min(1, 'Trvanie musí byť aspoň 1 pracovný deň.').max(365),
  nadvaznosti: z.array(nadvaznostSchema).max(20),
  pevnyStart: datumIsoSchema.nullable(),
  vyrobnaLehotaTyzdn: z.number().int().min(0).max(52),
  modulKod: z.string().trim().max(80).nullable().optional(),
  poznamka: z.string().trim().max(300).optional(),
})

export const harmonogramZakazkySchema = z.object({
  datumZaciatku: datumIsoSchema,
  preskakovatSviatky: z.boolean(),
  poznamka: z.string().trim().max(300),
  tyzdenZameraniaAuto: z.boolean(),
  etapy: z.array(etapaHarmonogramuSchema).min(1, 'Harmonogram musí mať aspoň jednu etapu.').max(120),
})

export const sablonaEtapyHarmonogramuSchema = z.object({
  id: z.string().trim().min(1).max(80),
  profesiaKod: z.string().trim().min(1).max(40),
  nazov: z.string().trim().min(1, 'Zadajte názov etapy.').max(120),
  trvanieDni: z.number().int().min(1).max(365),
  nadvaznosti: z.array(nadvaznostSchema).max(20),
  vyrobnaLehotaTyzdn: z.number().int().min(0).max(52),
  moduly: z.array(z.string().trim().min(1).max(80)).max(18),
  klucoveSlova: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  cakaNaVsetky: z.boolean().optional(),
})

export const sablonaHarmonogramuSchema = z.object({
  profesie: z
    .array(profesiaHarmonogramuSchema)
    .min(1, 'Číselník musí obsahovať aspoň jednu profesiu.')
    .max(40)
    .refine((list) => new Set(list.map((p) => p.kod)).size === list.length, 'Kódy profesií musia byť jedinečné.'),
  etapy: z
    .array(sablonaEtapyHarmonogramuSchema)
    .min(1, 'Šablóna musí obsahovať aspoň jednu etapu.')
    .max(80)
    .refine((list) => new Set(list.map((e) => e.id)).size === list.length, 'ID etáp v šablóne musia byť jedinečné.'),
})
