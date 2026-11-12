import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, integer, pgTable, text } from 'drizzle-orm/pg-core'
import { casovaPeciatka } from './spolocne.ts'

/**
 * Tabuľky prihlásenia (Better Auth 1.7 + pluginy admin a two-factor + obmedzenie pokusov v DB).
 *
 * Better Auth pracuje s **kľúčmi vlastností** (name, emailVerified, banned …), preto ostávajú tak,
 * ako ich knižnica očakáva. Názvy tabuliek a stĺpcov v DB sú po slovensky. Mapovanie modelov
 * na tabuľky je v `lib/auth/konfiguracia.ts` (drizzleAdapter → schema).
 *
 * Identifikátory generuje Better Auth (náhodný text), preto `text`, nie `uuid`.
 * Pri zmene pluginov alebo verzie Better Auth over zhodu schémy (`advanced.database.validateSchema`).
 */

/** Používateľ. Rola: admin | rozpoctar | citatel. „Deaktivovaný“ = ban pluginu admin. */
export const pouzivatel = pgTable(
  'pouzivatel',
  {
    id: text('id').primaryKey(),
    name: text('meno').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_overeny').notNull().default(false),
    image: text('obrazok'),
    createdAt: casovaPeciatka('vytvorene').notNull().defaultNow(),
    updatedAt: casovaPeciatka('zmenene')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    // plugin admin
    role: text('rola').notNull().default('citatel'),
    banned: boolean('deaktivovany').notNull().default(false),
    banReason: text('dovod_deaktivacie'),
    banExpires: casovaPeciatka('deaktivovany_do'),
    // plugin two-factor
    twoFactorEnabled: boolean('dvojfaktor_zapnuty').notNull().default(false),
    // vlastné pole: po založení a po resete hesla adminom ho pustí iba na zmenu hesla
    musiZmenitHeslo: boolean('musi_zmenit_heslo').notNull().default(false),
    // vlastné pole: čas posledného prihlásenia (vznik relácie) pre správu používateľov; null = neznámy
    poslednePrihlasenie: casovaPeciatka('posledne_prihlasenie'),
  },
  (t) => [check('pouzivatel_rola_platna', sql`${t.role} in ('admin', 'rozpoctar', 'citatel')`)],
)

/** Relácia (prihlásenie v jednom prehliadači). Zaniká odhlásením, deaktiváciou a zmenou hesla. */
export const relacia = pgTable(
  'relacia',
  {
    id: text('id').primaryKey(),
    expiresAt: casovaPeciatka('vyprsi').notNull(),
    token: text('token').notNull().unique(),
    createdAt: casovaPeciatka('vytvorene').notNull().defaultNow(),
    updatedAt: casovaPeciatka('zmenene')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ipAddress: text('ip_adresa'),
    userAgent: text('prehliadac'),
    userId: text('pouzivatel_id')
      .notNull()
      .references(() => pouzivatel.id, { onDelete: 'cascade' }),
    // plugin admin (zastupovanie je v konfigurácii vypnuté)
    impersonatedBy: text('zastupuje_id'),
  },
  (t) => [index('relacia_pouzivatel_idx').on(t.userId), index('relacia_vyprsi_idx').on(t.expiresAt)],
)

/** Spôsob prihlásenia používateľa. U nás iba „credential“ (e-mail a heslo, hash scrypt v `heslo`). */
export const ucetPrihlasenia = pgTable(
  'ucet_prihlasenia',
  {
    id: text('id').primaryKey(),
    accountId: text('externe_id').notNull(),
    providerId: text('poskytovatel').notNull(),
    userId: text('pouzivatel_id')
      .notNull()
      .references(() => pouzivatel.id, { onDelete: 'cascade' }),
    accessToken: text('pristupovy_token'),
    refreshToken: text('obnovovaci_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: casovaPeciatka('pristupovy_token_vyprsi'),
    refreshTokenExpiresAt: casovaPeciatka('obnovovaci_token_vyprsi'),
    scope: text('rozsah'),
    password: text('heslo'),
    createdAt: casovaPeciatka('vytvorene').notNull().defaultNow(),
    updatedAt: casovaPeciatka('zmenene')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index('ucet_prihlasenia_pouzivatel_idx').on(t.userId)],
)

/** Krátkodobé overovacie hodnoty Better Auth (napr. stav prihlásenia s 2FA). */
export const overenie = pgTable(
  'overenie',
  {
    id: text('id').primaryKey(),
    identifier: text('identifikator').notNull(),
    value: text('hodnota').notNull(),
    expiresAt: casovaPeciatka('vyprsi').notNull(),
    createdAt: casovaPeciatka('vytvorene').notNull().defaultNow(),
    updatedAt: casovaPeciatka('zmenene')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index('overenie_identifikator_idx').on(t.identifier)],
)

/** Dvojstupňové overenie (TOTP + záložné kódy). Tajomstvo a kódy šifruje Better Auth. */
export const dvojfaktor = pgTable(
  'dvojfaktor',
  {
    id: text('id').primaryKey(),
    secret: text('tajomstvo').notNull(),
    backupCodes: text('zalozne_kody').notNull(),
    userId: text('pouzivatel_id')
      .notNull()
      .references(() => pouzivatel.id, { onDelete: 'cascade' }),
    verified: boolean('overeny').default(true),
    failedVerificationCount: integer('neuspesne_overenia').default(0),
    lockedUntil: casovaPeciatka('zamknute_do'),
  },
  (t) => [index('dvojfaktor_tajomstvo_idx').on(t.secret), index('dvojfaktor_pouzivatel_idx').on(t.userId)],
)

/**
 * Obmedzenie pokusov (rate limit) Better Auth v DB, aby ho zdieľali obe inštancie aplikácie.
 * Kľúč = IP klienta | cesta. `posledna_poziadavka` sú milisekundy od epochy.
 */
export const obmedzeniePokusov = pgTable('obmedzenie_pokusov', {
  id: text('id').primaryKey(),
  key: text('kluc').notNull().unique(),
  count: integer('pocet').notNull(),
  lastRequest: bigint('posledna_poziadavka', { mode: 'number' }).notNull(),
})
