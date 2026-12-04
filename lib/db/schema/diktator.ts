import { boolean, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { pouzivatel } from './auth.ts'
import { firma } from './firma.ts'
import { casovaPeciatka, textPrazdny } from './spolocne.ts'
import { zakazka } from './zakazka.ts'
import type { KrokProjektuDiktatora, RezimDniDiktatora, SmerDiktatora } from '@/lib/diktator/typy'

/**
 * Projekt nástroja Diktátor (migrácia 0020): termínovaný harmonogram s krokmi, nadväznosťami,
 * číslom projektu podľa firmy, zodpovednými osobami a voliteľným prepojením na zákazku MacGyvera.
 */
export const diktatorProjekt = pgTable(
  'diktator_projekt',
  {
    id: text('id').primaryKey(),
    firmaId: uuid('firma_id')
      .notNull()
      .references(() => firma.id, { onDelete: 'restrict' }),
    zakazkaId: uuid('zakazka_id').references(() => zakazka.id, { onDelete: 'set null' }),
    cislo: text('cislo').notNull(),
    nazov: text('nazov').notNull(),
    terminIso: text('termin_iso').notNull(),
    startIso: text('start_iso').notNull(),
    smer: text('smer').$type<SmerDiktatora | null>(),
    rezimDni: text('rezim_dni').$type<RezimDniDiktatora | null>(),
    poznamka: textPrazdny('poznamka'),
    archivovany: boolean('archivovany').notNull().default(false),
    kroky: jsonb('kroky').$type<KrokProjektuDiktatora[]>().notNull().default([]),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    vytvorilMeno: textPrazdny('vytvoril_meno'),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    zmenene: casovaPeciatka('zmenene').notNull().defaultNow(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('diktator_projekt_firma_idx').on(t.firmaId),
    index('diktator_projekt_zakazka_idx').on(t.zakazkaId),
    index('diktator_projekt_zmenene_idx').on(t.zmenene),
  ],
)
