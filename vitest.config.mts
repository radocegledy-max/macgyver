import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const koren = fileURLToPath(new URL('./', import.meta.url))

// Integračné testy nad testovacou databázou majú príponu *.db.test.ts.
const DB_TESTY = '{app,components,lib,scripts}/**/*.db.test.ts'

export default defineConfig({
  resolve: {
    // rovnaký alias ako v tsconfig.json („@/lib/…“)
    alias: [{ find: /^@\//, replacement: koren }],
  },
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}'],
      reporter: ['text', 'html'],
      thresholds: {
        // Výpočtový engine musí mať 100 % pokrytie (PROMPT bod 4).
        'lib/kalkulacia/**': {
          lines: 100,
          functions: 100,
          branches: 100,
          statements: 100,
        },
        // Operácie a stav na klientovi sú čistá logika, na ktorej stojí ukladanie – rovnaký prah.
        'lib/operacie/**': {
          lines: 100,
          functions: 100,
          branches: 100,
          statements: 100,
        },
        'lib/store/**': {
          lines: 100,
          functions: 100,
          branches: 100,
          statements: 100,
        },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'jednotkove',
          include: ['{app,components,lib,scripts}/**/*.test.{ts,tsx}'],
          exclude: [DB_TESTY, '**/node_modules/**'],
        },
      },
      {
        // Testovacia DB (DATABASE_URL_TEST) je jedna a rola má limit 20 spojení pre všetky procesy:
        // súbory idú za sebou v jednom procese, DB sa pred behom vymaže a zmigruje (globalSetup).
        extends: true,
        test: {
          name: 'databaza',
          include: [DB_TESTY],
          fileParallelism: false,
          maxWorkers: 1,
          globalSetup: ['./lib/db/testy/globalna-priprava.ts'],
          setupFiles: ['./lib/db/testy/priprava.ts'],
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
})
