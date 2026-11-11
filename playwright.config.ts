import { defineConfig, devices } from '@playwright/test'

/**
 * E2E testy. Predvolene beží proti zostavenej standalone verzii na 127.0.0.1:$PORT (predvolene 3320);
 * Playwright ju sám spustí cez `pnpm start` a po testoch ukončí – najprv treba `pnpm build`.
 * S PLAYWRIGHT_BASE_URL beží proti už bežiacemu serveru a žiadny nespúšťa.
 * Prehliadače sú v PLAYWRIGHT_BROWSERS_PATH (skript test:e2e nastaví /srv/macguyver/browsers).
 */
const vlastnaAdresa = process.env.PLAYWRIGHT_BASE_URL
const baseURL = vlastnaAdresa ?? `http://127.0.0.1:${process.env.PORT ?? '3320'}`

const chromium = devices['Desktop Chrome']

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1, // zdieľaný ostrý server – nízka záťaž
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'sk-SK',
    timezoneId: 'Europe/Bratislava',
    trace: 'retain-on-failure',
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
        command: 'corepack pnpm start',
        url: `${baseURL}/api/zdravie`,
        reuseExistingServer: false,
        timeout: 60_000,
      },
})
