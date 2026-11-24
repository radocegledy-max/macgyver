import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
import { STAV_PRIHLASENIA } from './e2e/priprava/stav'

/**
 * E2E testy. Predvolene beží proti zostavenej standalone verzii na 127.0.0.1:$PORT (predvolene 3320);
 * Playwright ju sám spustí cez `pnpm start` a po testoch ukončí – najprv treba `pnpm build`.
 * Server pod testom beží proti **testovacej** databáze (DATABASE_URL = DATABASE_URL_TEST), ktorú pred
 * štartom vymaže a zmigruje (`pnpm db:test:obnov`). Globálna príprava (e2e/priprava) založí používateľov
 * troch rol a uloží ich prihlásenie; každý test je predvolene prihlásený ako rozpočtár.
 * S PLAYWRIGHT_BASE_URL beží proti už bežiacemu serveru (musí používať testovaciu DB a AI mock) a žiadny nespúšťa.
 * AI: server pod testom nikdy nevolá skutočné Claude API (.env kľúč má) – predvolene nahrané odpovede
 * z e2e/ai-mock.json (AI_MOCK_SUBOR, formát v lib/ai/mock.ts).
 * Prehliadače sú v PLAYWRIGHT_BROWSERS_PATH (skript test:e2e nastaví /srv/macguyver/browsers).
 */
if (existsSync('.env')) process.loadEnvFile('.env')

const vlastnaAdresa = process.env.PLAYWRIGHT_BASE_URL
const port = process.env.PORT ?? '3320'
const baseURL = vlastnaAdresa ?? `http://127.0.0.1:${port}`

const testovaciaDb = process.env.DATABASE_URL_TEST
if (!testovaciaDb || !new URL(testovaciaDb).pathname.endsWith('_test')) {
  throw new Error('E2E testy potrebujú DATABASE_URL_TEST s databázou …_test (nikdy nie ostrú databázu).')
}

/**
 * AI pod testom nikdy nevolá skutočné Claude API (kľúč z .env sa serveru nepodá): predvolene nahrané odpovede
 * `e2e/ai-mock.json` (lib/ai/mock.ts), s `E2E_AI=bez` server bez kľúča aj mocku (stav „AI nedostupná“ –
 * `E2E_AI=bez corepack pnpm test:e2e e2e/asistent.spec.ts`).
 */
const bezAi = process.env.E2E_AI === 'bez'
const mockAi = bezAi ? '' : process.env.AI_MOCK_SUBOR || 'e2e/ai-mock.json'

/**
 * VIES (overenie IČ DPH) pod testom nikdy nevolá skutočnú službu: odpovede zo súboru `e2e/vies-mock.json`
 * (VIES_MOCK_SUBOR, formát v lib/vies/sluzba.ts).
 */
const mockVies = process.env.VIES_MOCK_SUBOR || 'e2e/vies-mock.json'

const chromium = devices['Desktop Chrome']

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1, // zdieľaný ostrý server – nízka záťaž
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/priprava/globalna-priprava.ts',
  use: {
    baseURL,
    locale: 'sk-SK',
    timezoneId: 'Europe/Bratislava',
    trace: 'retain-on-failure',
    storageState: STAV_PRIHLASENIA.rozpoctar,
  },
  projects: [
    {
      name: 'desk-1440',
      use: { ...chromium, viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'lap-1024',
      use: { ...chromium, viewport: { width: 1024, height: 768 } },
    },
    {
      name: 'mobil-390',
      use: {
        ...chromium,
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: vlastnaAdresa
    ? undefined
    : {
        command: 'corepack pnpm db:test:obnov && corepack pnpm start',
        url: `${baseURL}/api/zdravie`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          ...(process.env as Record<string, string>),
          PORT: port,
          DATABASE_URL: testovaciaDb,
          APP_URL: baseURL,
          BETTER_AUTH_URL: baseURL,
          ANTHROPIC_API_KEY: '',
          AI_MOCK_SUBOR: mockAi,
          VIES_MOCK_SUBOR: mockVies,
          // celá sada overuje desiatky čísel pod tými istými používateľmi – limit 10 za minútu by ju zastavil
          VIES_MAX_OVERENI: '1000',
        },
      },
})
