import { defineConfig } from 'drizzle-kit'

/**
 * drizzle-kit slúži iba na generovanie migrácií zo schémy (`corepack pnpm db:generate`).
 * Migrácie sa spúšťajú skriptom `db:migrate` / `db:migrate:test` (scripts/db/migruj.ts),
 * preto tu zámerne nie sú prístupové údaje k databáze (push ani studio nad ostrou DB).
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './lib/db/schema/index.ts',
  out: './lib/db/migracie',
  strict: true,
  verbose: true,
})
