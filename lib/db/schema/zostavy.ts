import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, numeric, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { katalogPolozka } from './katalog.ts'
import { casovaPeciatka, mnozstvo, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'

/**
 * Zostavy konfigurátorov (Správa → Konfigurátory → Zostavy): pomenovaná sada položiek cenníka jedného konfigurátora
 * s pravidlom množstva pre každú položku. Rozpočtár ňou v konfigurátore pridá celú bežnú zostavu jedným výberom
 * (lib/zostavy). Po vložení do zákazky sa zostava nikde neeviduje – sú to bežné položky. Zapisuje Admin (výnimka:
 * „Uložiť výber ako zostavu“ aj Rozpočtár), každá zmena ide do AuditLogu (entita `zostava`).
 */
export const zostava = pgTable(
  'zostava',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    modulKod: text('modul_kod').notNull(),
    nazov: text('nazov').notNull(),
    /** krátky popis na karte zostavy v konfigurátore */
    popis: textPrazdny('popis'),
    /** poradie v konfigurátore (menšie skôr) */
    poradie: integer('poradie').notNull().default(0),
    /** neaktívnu zostavu konfigurátor neponúka */
    aktivna: boolean('aktivna').notNull().default(true),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    // názov je v konfigurátore jedinečný bez ohľadu na veľkosť písmen
    uniqueIndex('zostava_nazov_uq').on(t.modulKod, sql`lower(${t.nazov})`),
    index('zostava_poradie_idx').on(t.modulKod, t.poradie),
    check('zostava_modul', sql`${t.modulKod} ~ '^[a-z0-9-]{1,80}$'`),
    check('zostava_nazov', sql`${t.nazov} <> '' and ${t.nazov} = btrim(${t.nazov}) and char_length(${t.nazov}) <= 200`),
    // rovnaký limit ako MAX_POPIS_ZOSTAVY v lib/sprava/vstupy.ts
    check('zostava_popis', sql`char_length(${t.popis}) <= 300`),
  ],
)

/**
 * Položka zostavy = položka cenníka a pravidlo jej množstva:
 * - `cennik` – ako pri bežnom pridaní z cenníka (predvolené množstvo a predvolená väzba položky cenníka),
 * - `pevne` – pevné množstvo (`mnozstvo`),
 * - `vymera` – z výmery zákazky s kódom `vymera`, × `koeficient` (1 = množstvo naviazané na výmeru, inak číslo).
 * `predvolene_vybrana` = false → voliteľná položka; rovnaká neprázdna `skupina` = alternatívy „vyberte jednu“.
 * Položka cenníka použitá v zostave sa nedá zmazať (iba archivovať) – cudzí kľúč `restrict` je poistka.
 */
export const zostavaPolozka = pgTable(
  'zostava_polozka',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    zostavaId: uuid('zostava_id')
      .notNull()
      .references(() => zostava.id, { onDelete: 'cascade' }),
    katalogPolozkaId: uuid('katalog_polozka_id')
      .notNull()
      .references(() => katalogPolozka.id, { onDelete: 'restrict' }),
    poradie: integer('poradie').notNull().default(0),
    pravidlo: text('pravidlo').notNull().default('cennik'),
    /** pravidlo `pevne`: množstvo (> 0); inak null */
    mnozstvo: mnozstvo('mnozstvo'),
    /** pravidlo `vymera`: kód výmery zákazky; inak null */
    vymera: text('vymera'),
    /** pravidlo `vymera`: koeficient (1,1 = rezerva 10 %); inak null */
    koeficient: numeric('koeficient', { precision: 10, scale: 4 }),
    predvolenaVybrana: boolean('predvolena_vybrana').notNull().default(true),
    /** skupina alternatív (položky s rovnakou neprázdnou skupinou = „vyberte jednu“); prázdna = bez skupiny */
    skupina: textPrazdny('skupina'),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('zostava_polozka_uq').on(t.zostavaId, t.katalogPolozkaId),
    index('zostava_polozka_katalog_idx').on(t.katalogPolozkaId),
    check('zostava_polozka_pravidlo', sql`${t.pravidlo} in ('cennik', 'pevne', 'vymera')`),
    check('zostava_polozka_pevne', sql`(${t.pravidlo} = 'pevne') = (${t.mnozstvo} is not null) and (${t.mnozstvo} is null or ${t.mnozstvo} > 0)`),
    check(
      'zostava_polozka_vymera',
      sql`(${t.pravidlo} = 'vymera') = (${t.vymera} is not null) and (${t.pravidlo} = 'vymera') = (${t.koeficient} is not null)
        and (${t.vymera} is null or ${t.vymera} ~ '^[a-z_][a-z0-9_]{0,59}$')
        and (${t.koeficient} is null or (${t.koeficient} > 0 and ${t.koeficient} <= 100))`,
    ),
    check('zostava_polozka_skupina', sql`${t.skupina} = btrim(${t.skupina}) and char_length(${t.skupina}) <= 100`),
  ],
)
