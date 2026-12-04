import { index, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import type {
  PodkladProjektu,
  RozpocetProjektu,
  StavProjektu,
  StrukturaProjektu,
  TypStavby,
  ZaznamAgentaProjektu,
} from '@/lib/projekty/typy'
import { pouzivatel } from './auth.ts'
import { firma } from './firma.ts'
import { casovaPeciatka, sledovanieZmienBezOdkazu, textPrazdny } from './spolocne.ts'

/**
 * Archív rozsiahlych projektov (viacpodlažné budovy, kliniky, polikliniky, areály — migrácia 0020).
 * Drží kompletnú priestorovú štruktúru (podlažia, miestnosti, konštrukcie, riziká), zdrojové podklady
 * (DXF, IFC, SVG, PDF, 3D modely so SHA-256), položkový rozpočet a históriu zásahov agenta Milana.
 */
export const rozsiahlyProjekt = pgTable(
  'rozsiahly_projekt',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    cislo: text('cislo').notNull(),
    nazov: text('nazov').notNull(),
    podtitul: textPrazdny('podtitul'),
    lokalita: textPrazdny('lokalita'),
    typStavby: text('typ_stavby').$type<TypStavby>().notNull().default('klinika_administrativa'),
    stav: text('stav').$type<StavProjektu>().notNull().default('nacenovanie'),
    firmaId: uuid('firma_id').references(() => firma.id, { onDelete: 'set null' }),
    firmaNazov: text('firma_nazov'),
    repozitar: text('repozitar'),
    prehliadkaUrl: text('prehliadka_url'),
    struktura: jsonb('struktura').$type<StrukturaProjektu>().notNull(),
    podklady: jsonb('podklady').$type<PodkladProjektu[]>().notNull().default([]),
    rozpocet: jsonb('rozpocet').$type<RozpocetProjektu>().notNull(),
    historiaAgenta: jsonb('historia_agenta').$type<ZaznamAgentaProjektu[]>().notNull().default([]),
    poznamka: textPrazdny('poznamka'),
    vytvorene: casovaPeciatka('vytvorene').notNull().defaultNow(),
    vytvorilId: text('vytvoril_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
    ...sledovanieZmienBezOdkazu(),
    zmenilId: text('zmenil_id').references(() => pouzivatel.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('rozsiahly_projekt_slug_uq').on(t.slug),
    uniqueIndex('rozsiahly_projekt_cislo_uq').on(t.cislo),
    index('rozsiahly_projekt_stav_idx').on(t.stav),
    index('rozsiahly_projekt_zmenene_idx').on(t.zmenene),
  ],
)
