/**
 * Vstup akcie „Uložiť do Správy“ (docs/KONFIGURATOR-DYNAMICKY.md §7.4) – zdieľajú ho rozhranie konfigurátora (B1,
 * odkaz pri vlastnej voľbe, vlastnej práci a prepise ceny) a server action v Správe (B3, `ulozVolbuDoSpravy`).
 * Iba typ a zod schéma; zápis (cena do cenníka, voľba alebo práca do aktívnej definície) robí B3.
 *
 * Druhy:
 * - `cena` – prepis ceny zo zákazky ako nová cena mapovanej položky cenníka (kľúč prepisu `<dlazdica>.<parameter>.<volba>`,
 *   `<dlazdica>`, `<dlazdica>/<sucast>` alebo `k-<uuid položky>` – definícia s `prepisPodlaPolozky`);
 * - `volba` – vlastná voľba parametra (názov, podľa druhu rozmer / percento / výška, cena ak ju voľba má);
 * - `dlazdica` – „Vlastná práca“ zo zákazky ako nová dlaždica kroku (názov, MJ, zdroj množstva, cena);
 * - `spotreba` – „Ako sa to ráta“ riadku materiálu (docs/KONFIGURATOR-MATERIAL.md §7 bod 6): spotreba a veľkosť
 *   balenia do pravidla súčasti alebo do voľby variantu aktívnej definície (null = bez zmeny tej hodnoty);
 * - `pravidlo` – „4 m na kus“ alebo „1 na každé 5“ zo zákazky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.3 R4): nové
 *   číslo do pravidla súčasti aktívnej definície (`hlavne.krat` alebo `kusyDlazdic.delitel`; null = bez zmeny); 05
 *   (docs/KONFIGURATOR-PODLAHA.md §2.4): deliteľ smie byť desatinný („15 m² v balení“, „lišta 2,5 m“) a `rezerva` (%)
 *   pravidla `hlavne` (vynechané = bez zmeny – vstupy 04 pole nemajú).
 *
 * Ceny sú predaj / MJ (pred príplatkom) a nákup / MJ – nákup bez cenníka dopočíta rozhranie `nakupZPredaja`.
 */
import { z } from '@/lib/zod'

import { delitelSchema, idDefinicieSchema, kladneMnozstvo, kodModuluSchema, percentoSchema, uuidSchema, zdrojVlastnejPraceSchema } from '@/lib/operacie'
import { schemaCisla } from '@/lib/operacie/cisla'

const cena = (popis: string) => schemaCisla('cena', popis)
const nazov = z
  .string()
  .max(200, { error: 'Názov smie mať najviac 200 znakov.' })
  .refine((x) => /\S/.test(x), { error: 'Doplňte názov.' })

/** Rovnaký tvar ako `RE_KLUC_PREPISU` v lib/operacie/schemy-konfiguratora.ts (aj `k-<uuid položky cenníka>`). */
const RE_KLUC_PREPISU =
  /^(?:k-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z][a-zA-Z0-9_-]{0,59}(?:\.[a-z][a-zA-Z0-9_-]{0,59}\.[a-z][a-zA-Z0-9_-]{0,59}|\/[a-z][a-zA-Z0-9_-]{0,59})?)$/

const spolocne = {
  /** kód modulu (konfigurátora), napr. „stavba-praca“ */
  modul: kodModuluSchema,
  /** verzia zákazky, z ktorej sa ukladá (pôvod ceny `zdroj_zakazka_id`, kontrola práva a volieb) */
  verziaId: uuidSchema,
}

export const vstupUlozeniaDoSpravySchema = z.discriminatedUnion('druh', [
  z.strictObject({
    ...spolocne,
    druh: z.literal('cena'),
    /** kľúč prepisu v `KonfigModulu.prepisyCien` */
    kluc: z
      .string()
      .regex(RE_KLUC_PREPISU, { error: 'Kľúč prepisu ceny má tvar „dlaždica“, „dlaždica.parameter.voľba“, „dlaždica/súčasť“ alebo „k-<položka cenníka>“.' }),
    predajMj: cena('Predaj / MJ pred príplatkom'),
    nakupMj: cena('Nákup / MJ pred príplatkom').nullable(),
  }),
  z.strictObject({
    ...spolocne,
    druh: z.literal('volba'),
    dlazdica: idDefinicieSchema,
    parameter: idDefinicieSchema,
    /** id vlastnej voľby zákazky (`x-<uuid>`) */
    volba: idDefinicieSchema,
    nazov,
    /** rozmer v cm (druh „rozmer“) */
    rozmer: z.strictObject({ a: schemaCisla('mnozstvo', 'Rozmer a v cm.'), b: schemaCisla('mnozstvo', 'Rozmer b v cm.') }).nullable(),
    /** príplatok v % (druh „percento“) */
    percento: schemaCisla('mnozstvo', 'Príplatok v %.').nullable(),
    /** výška v m (druh „vyska“) */
    vyska: schemaCisla('mnozstvo', 'Výška v m.').nullable(),
    /** cena voľby, ak ju má (druh „nazovCena“ alebo rozmer s cenou) */
    predajMj: cena('Predaj / MJ').nullable(),
    nakupMj: cena('Nákup / MJ').nullable(),
  }),
  z.strictObject({
    ...spolocne,
    druh: z.literal('dlazdica'),
    /** id vlastnej práce v zákazke (`VlastnaDlazdica.id`) */
    vlastnaDlazdica: idDefinicieSchema,
    krok: idDefinicieSchema,
    nazov,
    mj: z.string().min(1, { error: 'Vyberte jednotku.' }).max(20),
    zdroj: zdrojVlastnejPraceSchema,
    /** položka cenníka, ak ju práca už má */
    katalog: uuidSchema.nullable(),
    predajMj: cena('Predaj / MJ').nullable(),
    nakupMj: cena('Nákup / MJ').nullable(),
  }),
  z.strictObject({
    ...spolocne,
    druh: z.literal('spotreba'),
    /** skupina materiálu a jej riadok (súčasť s pravidlom spotreba) */
    dlazdica: idDefinicieSchema,
    sucast: idDefinicieSchema,
    /** zvolený variant (voľba parametra variantu); null = súčasť bez variantu – hodnoty idú do pravidla */
    variant: idDefinicieSchema.nullable(),
    spotreba: kladneMnozstvo('Spotreba na jednotku.').nullable(),
    balenie: kladneMnozstvo('Veľkosť balenia.').nullable(),
  }),
  z.strictObject({
    ...spolocne,
    druh: z.literal('pravidlo'),
    /** dlaždica a jej súčasť s pravidlom `hlavne.krat` alebo `kusyDlazdic.delitel` */
    dlazdica: idDefinicieSchema,
    sucast: idDefinicieSchema,
    /** nové množstvo na kus (null = bez zmeny) */
    krat: kladneMnozstvo('Množstvo na kus.').nullable(),
    /** nový deliteľ (null = bez zmeny) – „1 na každé 5“, „15 m² v balení“, „lišta má 2,5 m“ */
    delitel: delitelSchema.nullable(),
    /** nová rezerva v % pravidla `hlavne` („+ 5 %“ pri lištách; null / vynechané = bez zmeny) */
    rezerva: percentoSchema.nullable().optional(),
  }),
])

export type VstupUlozeniaDoSpravy = z.infer<typeof vstupUlozeniaDoSpravySchema>
