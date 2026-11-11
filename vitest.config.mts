import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const koren = fileURLToPath(new URL('./', import.meta.url))

export default defineConfig({
  resolve: {
    // rovnaký alias ako v tsconfig.json („@/lib/…“)
    alias: [{ find: /^@\//, replacement: koren }],
  },
  test: {
    environment: 'node',
    include: ['{app,components,lib,scripts}/**/*.test.{ts,tsx}'],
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
      },
    },
  },
})
