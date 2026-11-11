import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { stavZakazky } from './enumy.ts'
import { casovaPeciatka, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'

/**
 * Zákazka. Osobné údaje klienta sú v samostatnej tabuľke `zakazka_klient`,
 * aby sa nikdy nedostali do kontextu AI (modelu sa posiela iba zákazka bez klienta).
 */
export const zakazka = pgTable(
  'zakazka',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nazov: text('nazov').notNull(),
    stav: stavZakazky('stav').notNull().default('rozpracovane'),
    /** Zodpovedný rozpočtár. */
    zodpovednyId: text('zodpovedny_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    /** AI pre túto zákazku (admin ju vie vypnúť aj globálne v Nastaveniach). */
    aiPovolene: boolean('ai_povolene').notNull().default(true),
    /** Archivovaná zákazka sa nezobrazuje v prehľade; `null` = aktívna. */
    archivovanaKedy: casovaPeciatka('archivovana_kedy'),
    archivovalId: text('archivoval_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('zakazka_stav_idx').on(t.stav),
    index('zakazka_zodpovedny_idx').on(t.zodpovednyId),
    index('zakazka_aktivne_idx').on(t.zmenene).where(sql`${t.archivovanaKedy} is null`),
  ],
)

/**
 * Klient zákazky – osobné údaje (1 : 1 so zákazkou). **Nikdy sa neposielajú AI**
 * a nepatria do logov. Prázdny reťazec = nevyplnené.
 */
export const zakazkaKlient = pgTable('zakazka_klient', {
  zakazkaId: uuid('zakazka_id')
    .primaryKey()
    .references(() => zakazka.id, { onDelete: 'cascade' }),
  meno: textPrazdny('meno'),
  adresa: textPrazdny('adresa'),
  email: textPrazdny('email'),
  telefon: textPrazdny('telefon'),
  poznamka: textPrazdny('poznamka'),
  ...sledovanieZmienBezOdkazu(),
  zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
})

/**
 * Výkres zákazky (kód, napr. „V-01“, a voliteľne súbor). Položka odkazuje na výkres
 * textovým kódom (`polozka.vykres`), ako v Exceli.
 */
export const vykres = pgTable(
  'vykres',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    zakazkaId: uuid('zakazka_id')
      .notNull()
      .references(() => zakazka.id, { onDelete: 'cascade' }),
    kod: text('kod').notNull(),
    nazov: textPrazdny('nazov'),
    /** Cesta k súboru v úložisku aplikácie (relatívna), `null` = bez súboru. */
    suborCesta: text('subor_cesta'),
    suborNazov: text('subor_nazov'),
    suborTyp: text('subor_typ'),
    suborVelkost: bigint('subor_velkost', { mode: 'number' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('vykres_kod_v_zakazke_uq').on(t.zakazkaId, t.kod),
    check('vykres_subor_velkost', sql`${t.suborVelkost} is null or ${t.suborVelkost} >= 0`),
  ],
)
