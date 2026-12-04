/**
 * Schéma databázy aplikácie MacGuyver (PostgreSQL 16, Drizzle ORM).
 * Každá zmena schémy = nová migrácia: `corepack pnpm db:generate` (súbory v lib/db/migracie, v gite).
 * Triggery a počiatočný riadok nastavení sú v ručnej migrácii 0001 (drizzle-kit ich negeneruje).
 */
export * from './enumy.ts'
export * from './auth.ts'
export * from './firma.ts'
export * from './zakazka.ts'
export * from './katalog.ts'
export * from './konfigurator.ts'
export * from './rozpocet.ts'
export * from './ai.ts'
export * from './audit.ts'
export * from './nastavenia.ts'
export * from './sprava.ts'
export * from './zostavy.ts'
export * from './agent.ts'
export * from './diktator.ts'
export * from './projekty.ts'
export * from './vztahy.ts'
