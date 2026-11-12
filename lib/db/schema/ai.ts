import { sql } from 'drizzle-orm'
import { bigint, check, index, integer, jsonb, numeric, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { stavAiNavrhu } from './enumy.ts'
import { modul, verziaRozpoctu } from './rozpocet.ts'
import { casovaPeciatka, textPrazdny } from './spolocne.ts'
import { zakazka } from './zakazka.ts'

/**
 * AI návrh: AI nikdy nezapisuje, iba navrhne zoznam operácií (`lib/operacie`).
 * Zapíšu sa až po Prijať; v AuditLogu potom majú zdroj `ai` a `ai_navrh_id`.
 */
export const aiNavrh = pgTable(
  'ai_navrh',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /**
     * Verzia rozpočtu, ku ktorej sa návrh viaže. `null` = plán sprievodcu, ktorý ešte nie je použitý
     * (zákazka a verzia vzniknú až pri „Založiť rozpočet“; potom sa sem zapíše nová verzia).
     */
    verziaId: uuid('verzia_id').references(() => verziaRozpoctu.id, { onDelete: 'cascade' }),
    /** Modul, ku ktorému sa návrh viaže (`null` = celá verzia, napr. plán sprievodcu). */
    modulId: uuid('modul_id').references(() => modul.id, { onDelete: 'set null' }),
    /** Typ návrhu, napr. `cena`, `polozky`, `prirazka`, `plan`, `kontrola`. */
    typ: text('typ').notNull(),
    /** Krátky názov na zobrazenie, napr. „Cieľ predaja 9 000 €“. */
    nazov: textPrazdny('nazov'),
    /** Navrhnuté operácie (Zod schémy z lib/operacie), validované pred uložením. */
    operacie: jsonb('operacie').$type<unknown[]>().notNull(),
    /** Vysvetlenie a zdroje návrhu (katalóg, história zákaziek) pre používateľa. */
    vysvetlenie: textPrazdny('vysvetlenie'),
    zdroje: jsonb('zdroje').$type<unknown[]>().notNull().default([]),
    /** Celý obsah návrhu pre UI a pre neskoršie použitie (napr. plán sprievodcu: konfigurátory, výmery, otázky). */
    obsah: jsonb('obsah').$type<Record<string, unknown>>().notNull().default({}),
    stav: stavAiNavrhu('stav').notNull().default('caka'),
    /** Kto si návrh vyžiadal a kedy. */
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    /** Kto návrh prijal alebo zamietol a kedy. */
    rozhodolId: text('rozhodol_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    rozhodnute: casovaPeciatka('rozhodnute'),
  },
  (t) => [
    index('ai_navrh_verzia_idx').on(t.verziaId, t.vytvorene.desc()),
    index('ai_navrh_cakajuce_idx').on(t.verziaId).where(sql`${t.stav} = 'caka'`),
    index('ai_navrh_vytvoril_idx').on(t.vytvorilId, t.vytvorene.desc()),
    check('ai_navrh_operacie_pole', sql`jsonb_typeof(${t.operacie}) = 'array'`),
    check('ai_navrh_rozhodnutie', sql`(${t.stav} = 'caka') = (${t.rozhodnute} is null)`),
  ],
)

/**
 * Spotreba AI (jeden riadok = jedno volanie Claude API). Podklad pre denné limity
 * tokenov a nákladov na používateľa. Náklad je v USD podľa cenníka Claude API.
 */
export const aiSpotreba = pgTable(
  'ai_spotreba',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    pouzivatelId: text('pouzivatel_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    kedy: casovaPeciatka('kedy').notNull().defaultNow(),
    model: text('model').notNull(),
    tokenyVstup: integer('tokeny_vstup').notNull().default(0),
    tokenyVystup: integer('tokeny_vystup').notNull().default(0),
    tokenyCacheCitanie: integer('tokeny_cache_citanie').notNull().default(0),
    tokenyCacheZapis: integer('tokeny_cache_zapis').notNull().default(0),
    nakladUsd: numeric('naklad_usd', { precision: 14, scale: 6 }).notNull().default('0'),
    /** Účel volania, napr. `poradca`, `sprievodca`, `navrh_ceny`, `text_ponuky`. */
    ucel: text('ucel').notNull(),
    zakazkaId: uuid('zakazka_id').references(() => zakazka.id, { onDelete: 'set null' }),
    aiNavrhId: uuid('ai_navrh_id').references(() => aiNavrh.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('ai_spotreba_pouzivatel_idx').on(t.pouzivatelId, t.kedy),
    check(
      'ai_spotreba_nezaporne',
      sql`${t.tokenyVstup} >= 0 and ${t.tokenyVystup} >= 0 and ${t.tokenyCacheCitanie} >= 0 and ${t.tokenyCacheZapis} >= 0 and ${t.nakladUsd} >= 0`,
    ),
  ],
)
