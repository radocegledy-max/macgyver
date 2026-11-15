import { sql } from 'drizzle-orm'
import { check, integer, jsonb, pgTable, smallint, text, unique, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { casovaPeciatka, sledovanieZmienBezOdkazu } from './spolocne.ts'

/**
 * Revízia definície dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §2): celý opis konfigurátora ako jeden
 * dokument (kroky, dlaždice, parametre, súčasti, rýchle štarty), validovaný zod schémou a `overDefiniciu`
 * (lib/konfigurator/dynamicky/definicia.ts). Typ dokumentu je `DefiniciaKonfiguratora` z lib/kalkulacia/konfigurator.
 *
 * Revízia, na ktorú odkazuje modul zákazky (`modul.definicia_id`), je **nemenná** – trigger `strazit_pouzitu`
 * (migrácia 0013) nedovolí ju zmeniť ani zmazať. Zmena v Správe potom založí revíziu + 1 a presunie ukazovateľ
 * `nastavenie_modulu.definicia_id`; zákazky ostávajú na svojej revízii.
 */
export const konfiguratorDefinicia = pgTable(
  'konfigurator_definicia',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    modulKod: text('modul_kod').notNull(),
    revizia: integer('revizia').notNull(),
    /** formát dokumentu (pri zmene tvaru sa zvýši) */
    format: smallint('format').notNull().default(1),
    dokument: jsonb('dokument').$type<Record<string, unknown>>().notNull(),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('konfigurator_definicia_revizia_uq').on(t.modulKod, t.revizia),
    check('konfigurator_definicia_modul_kod_check', sql`${t.modulKod} ~ '^[a-z0-9-]{1,80}$'`),
    check('konfigurator_definicia_revizia_check', sql`${t.revizia} > 0`),
    check('konfigurator_definicia_dokument_check', sql`jsonb_typeof(${t.dokument}) = 'object'`),
  ],
)
