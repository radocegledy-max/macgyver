import { bigint, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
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
  },
  (t) => [
    index('audit_zakazka_idx').on(t.zakazkaId, t.kedy.desc()),
    index('audit_entita_idx').on(t.entita, t.entitaId),
    index('audit_davka_idx').on(t.davkaId),
    index('audit_kto_idx').on(t.ktoId, t.kedy.desc()),
  ],
)
