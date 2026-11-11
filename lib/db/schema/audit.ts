import { sql } from 'drizzle-orm'
import { bigint, check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { aiNavrh } from './ai.ts'
import { pouzivatel } from './auth.ts'
import { zdrojZmeny } from './enumy.ts'
import { verziaRozpoctu } from './rozpocet.ts'
import { casovaPeciatka } from './spolocne.ts'
import { zakazka } from './zakazka.ts'

/**
 * AuditLog: kto, kedy, čo zmenil (stará → nová hodnota) a odkiaľ zmena prišla.
 * Jeden riadok = jedno pole jednej entity (`pole = null` pri založení alebo zmazaní celej entity,
 * hodnoty sú potom celý objekt). Hodnoty sú jsonb; čísla ako desatinné reťazce (bez straty presnosti).
 * Záznamy prežijú zmazanie zákazky aj používateľa (odkazy sa vynulujú).
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    kedy: casovaPeciatka('kedy').notNull().defaultNow(),
    /** `null` = systém (import, migrácia) alebo zmazaný používateľ. */
    ktoId: text('kto_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    zakazkaId: uuid('zakazka_id').references(() => zakazka.id, { onDelete: 'set null' }),
    verziaId: uuid('verzia_id').references(() => verziaRozpoctu.id, { onDelete: 'set null' }),
    /** Typ entity: `zakazka`, `verzia`, `modul`, `sekcia`, `polozka`, `vymera`, `miestnost`, `nastavenia`, `pouzivatel` … */
    entita: text('entita').notNull(),
    entitaId: text('entita_id').notNull(),
    pole: text('pole'),
    staraHodnota: jsonb('stara_hodnota'),
    novaHodnota: jsonb('nova_hodnota'),
    zdroj: zdrojZmeny('zdroj').notNull(),
    /** Názov operácie z lib/operacie (napr. `polozka.uprav`). */
    operacia: text('operacia'),
    /** Všetky zmeny jednej dávky (jedna transakcia, jedno Späť) majú rovnaké id. */
    davkaId: uuid('davka_id'),
    aiNavrhId: uuid('ai_navrh_id').references(() => aiNavrh.id, { onDelete: 'set null' }),
    /** Zmena vznikla tlačidlom Späť alebo Znova (`spat` | `znova`), inak `null`. */
    spatZnova: text('spat_znova'),
  },
  (t) => [
    index('audit_zakazka_idx').on(t.zakazkaId, t.kedy.desc()),
    index('audit_entita_idx').on(t.entita, t.entitaId),
    index('audit_davka_idx').on(t.davkaId),
    index('audit_kto_idx').on(t.ktoId, t.kedy.desc()),
    check('audit_spat_znova', sql`${t.spatZnova} is null or ${t.spatZnova} in ('spat', 'znova')`),
  ],
)

/**
 * Uložené dávky operácií (idempotentný kľúč `Davka.id` z lib/operacie/protokol.ts): opakované doručenie tej istej
 * dávky (napr. po výpadku siete) vráti uložený výsledok a zmenu nevykoná druhýkrát. Ukladajú sa iba úspešné dávky.
 */
export const ulozenaDavka = pgTable(
  'ulozena_davka',
  {
    /** `Davka.id` (UUID od klienta) */
    id: uuid('id').primaryKey(),
    verziaId: uuid('verzia_id')
      .notNull()
      .references(() => verziaRozpoctu.id, { onDelete: 'cascade' }),
    ktoId: text('kto_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    kedy: casovaPeciatka('kedy').notNull().defaultNow(),
    zdroj: zdrojZmeny('zdroj').notNull(),
    spatZnova: text('spat_znova'),
    /** id prijatého návrhu (AI návrh, príkaz, plán sprievodcu) – text, nemusí byť v tabuľke ai_navrh */
    navrhId: text('navrh_id'),
    pocetOperacii: integer('pocet_operacii').notNull(),
    /** `VysledokUlozenia` vrátený pri prvom uložení */
    vysledok: jsonb('vysledok').notNull(),
  },
  (t) => [
    index('ulozena_davka_verzia_idx').on(t.verziaId, t.kedy.desc()),
    check('ulozena_davka_spat_znova', sql`${t.spatZnova} is null or ${t.spatZnova} in ('spat', 'znova')`),
  ],
)
