import { sql } from 'drizzle-orm'
import { boolean, check, date, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { zdrojCeny } from './enumy.ts'
import { casovaPeciatka, cenaMj, podiel, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'
import { zakazka } from './zakazka.ts'

/** Dodávateľ (materiálu, práce). Položka má dodávateľa ako text (z Excelu), katalóg aj odkazom. */
export const dodavatel = pgTable(
  'dodavatel',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nazov: text('nazov').notNull(),
    ico: textPrazdny('ico'),
    kontakt: textPrazdny('kontakt'),
    email: textPrazdny('email'),
    telefon: textPrazdny('telefon'),
    web: textPrazdny('web'),
    poznamka: textPrazdny('poznamka'),
    aktivny: boolean('aktivny').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('dodavatel_nazov_uq').on(sql`lower(${t.nazov})`)],
)

/** Položka katalógu (vzor pre položky rozpočtu a zdroj cien pre AI). */
export const katalogPolozka = pgTable(
  'katalog_polozka',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Voliteľný kód (napr. kód produktu dodávateľa). */
    kod: text('kod'),
    nazov: text('nazov').notNull(),
    mj: textPrazdny('mj'),
    popis: textPrazdny('popis'),
    /** Kód modulu, do ktorého položka typicky patrí (napr. `stavba-praca`), `null` = všeobecná. */
    modulKod: text('modul_kod'),
    dodavatelId: uuid('dodavatel_id').references(() => dodavatel.id, { onDelete: 'set null' }),
    aktivna: boolean('aktivna').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('katalog_polozka_kod_uq').on(t.kod).where(sql`${t.kod} is not null`),
    index('katalog_polozka_modul_idx').on(t.modulKod),
    index('katalog_polozka_dodavatel_idx').on(t.dodavatelId),
  ],
)

/**
 * História cien katalógovej položky. Platná cena k dátumu = posledný záznam s `platnost_od <= dátum`.
 * Každá cena má zdroj (AI navrhuje cenu iba so zdrojom).
 */
export const katalogCena = pgTable(
  'katalog_cena',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    katalogPolozkaId: uuid('katalog_polozka_id')
      .notNull()
      .references(() => katalogPolozka.id, { onDelete: 'cascade' }),
    platnostOd: date('platnost_od', { mode: 'string' }).notNull(),
    nakupMj: cenaMj('nakup_mj'),
    cennikovaCena: cenaMj('cennikova_cena'),
    rabat: podiel('rabat'),
    /** Predajná cena MJ, za ktorú sa položka reálne predala (história zákaziek). */
    predajMj: cenaMj('predaj_mj'),
    zdroj: zdrojCeny('zdroj').notNull(),
    /** Doplnenie zdroja čitateľné pre človeka (napr. „cenník Siko 2026/03“). */
    zdrojPopis: textPrazdny('zdroj_popis'),
    zdrojZakazkaId: uuid('zdroj_zakazka_id').references(() => zakazka.id, { onDelete: 'set null' }),
    dodavatelId: uuid('dodavatel_id').references(() => dodavatel.id, { onDelete: 'set null' }),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('katalog_cena_platnost_idx').on(t.katalogPolozkaId, t.platnostOd.desc()),
    check('katalog_cena_rabat', sql`${t.rabat} is null or (${t.rabat} >= 0 and ${t.rabat} <= 1)`),
  ],
)
