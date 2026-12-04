/**
 * Vykreslenie HTML do PDF v Chromiu (playwright-core, prehliadač z PLAYWRIGHT_BROWSERS_PATH).
 *
 * Prevádzka na zdieľanom serveri:
 * - jeden zdieľaný prehliadač, spustí sa pri prvej požiadavke a po {@link NECINNOST_MS} bez práce sa zatvorí;
 * - najviac {@link MAX_NARAZ} vykreslenia naraz, ďalšie čakajú vo fronte (najviac {@link MAX_VO_FRONTE}, inak hneď
 *   chyba „server je zaneprázdnený“); celé vykreslenie má limit {@link LIMIT_MS};
 * - každé vykreslenie má vlastný kontext (dočasný profil, bez cookies), vypnutý JavaScript a zablokovanú sieť –
 *   dokument sa podá cez zachytenie požiadavky na neexistujúcu adresu, všetko ostatné sa zruší;
 * - pieskovisko Chromia (menné priestory používateľa) je zapnuté; vypne sa iba pod rootom, kde ho Chromium
 *   nedovolí (vývoj, testy). Profil je dočasný priečinok v /tmp (systemd PrivateTmp), HOME je zapisovateľný
 *   /srv/macguyver/shared/domov.
 */
import type { Browser, Page } from 'playwright-core'

export const MAX_NARAZ = 2
export const MAX_VO_FRONTE = 8
export const NECINNOST_MS = 60_000
export const LIMIT_MS = 45_000

/** Adresa, na ktorej sa dokument „podá“ (nikdy neopustí prehliadač – `.invalid` je vyhradená doména). */
const ADRESA_DOKUMENTU = 'https://ponuka.invalid/'

/** Chyba vykreslenia so slovenskou hláškou pre používateľa a stavom HTTP. */
export class ChybaPdf extends Error {
  constructor(
    sprava: string,
    readonly status: 500 | 503 | 504,
  ) {
    super(sprava)
    this.name = 'ChybaPdf'
  }
}

export const HLASKY_PDF = {
  zaneprazdneny: 'Server práve vytvára iné PDF. Skúste to o chvíľu znova.',
  limit: 'Vytvorenie PDF trvalo príliš dlho. Skúste to znova.',
  prehliadac: 'PDF sa nepodarilo vytvoriť (prehliadač na tlač sa nespustil). Skúste to znova, prípadne kontaktujte správcu.',
  chyba: 'PDF sa nepodarilo vytvoriť. Skúste to znova.',
} as const

let prehliadac: Promise<Browser> | null = null
let casovac: ReturnType<typeof setTimeout> | null = null
let aktivne = 0
const fronta: (() => void)[] = []

/** Chromium nedovolí pieskovisko pod rootom (vývoj a testy bežia ako root, produkcia ako `macguyver`). */
export function pouzitPieskovisko(): boolean {
  return typeof process.getuid !== 'function' || process.getuid() !== 0
}

/** Na Verceli (serverless Linux bez lokálneho /srv/macguyver/browsers) sa použije pribalený @sparticuz/chromium. */
export function pouzitServerlessChromium(): boolean {
  return Boolean(process.env.VERCEL || process.env.CHROMIUM_SERVERLESS === '1')
}

async function spusti(): Promise<Browser> {
  const { chromium } = await import('playwright-core')
  if (pouzitServerlessChromium()) {
    const mod = await import('@sparticuz/chromium')
    const sparticuz = mod.default ?? mod
    const executablePath = await sparticuz.executablePath()
    return chromium.launch({
      executablePath,
      headless: true,
      timeout: 30_000,
      args: [
        ...sparticuz.args,
        '--font-render-hinting=none',
      ],
    })
  }
  return chromium.launch({
    headless: true,
    chromiumSandbox: pouzitPieskovisko(),
    timeout: 20_000,
    args: [
      // /dev/shm môže byť pri PrivateDevices malé – zdieľaná pamäť ide do /tmp (PrivateTmp)
      '--disable-dev-shm-usage',
      // rovnaké rozmiestnenie písma v PDF bez ohľadu na nastavenie systému
      '--font-render-hinting=none',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-default-apps',
      '--disable-sync',
      '--metrics-recording-only',
      '--no-first-run',
    ],
  })
}

function ziskajPrehliadac(): Promise<Browser> {
  if (!prehliadac) {
    const p = spusti().then(
      (b) => {
        b.on('disconnected', () => {
          if (prehliadac === p) prehliadac = null
        })
        return b
      },
      (e: unknown) => {
        if (prehliadac === p) prehliadac = null
        throw e
      },
    )
    prehliadac = p
  }
  return prehliadac
}

function zrusCasovac() {
  if (casovac) clearTimeout(casovac)
  casovac = null
}

function naplanujZatvorenie() {
  zrusCasovac()
  if (aktivne > 0 || fronta.length > 0) return
  casovac = setTimeout(() => void zatvorPrehliadac(), NECINNOST_MS)
  casovac.unref?.()
}

/** Zatvorí zdieľaný prehliadač (po nečinnosti, v testoch na konci). */
export async function zatvorPrehliadac(): Promise<void> {
  zrusCasovac()
  const p = prehliadac
  prehliadac = null
  if (!p) return
  try {
    await (await p).close()
  } catch {
    // prehliadač sa nespustil alebo už nebeží
  }
}

async function obsadMiesto(): Promise<void> {
  zrusCasovac()
  if (aktivne < MAX_NARAZ) {
    aktivne++
    return
  }
  if (fronta.length >= MAX_VO_FRONTE) throw new ChybaPdf(HLASKY_PDF.zaneprazdneny, 503)
  await new Promise<void>((hotovo) => fronta.push(hotovo))
}

function uvolniMiesto() {
  const dalsi = fronta.shift()
  if (dalsi) dalsi()
  else aktivne--
  naplanujZatvorenie()
}

/** Výstup z načítanej stránky (PDF, PNG). */
type Vystup = (stranka: Page) => Promise<Buffer>

async function vykresli(html: string, zrusene: { stav: boolean }, vystup: Vystup, viewport?: { width: number; height: number }): Promise<Buffer> {
  let b: Browser
  try {
    b = await ziskajPrehliadac()
  } catch (e) {
    console.error(`PDF: prehliadač sa nespustil${e instanceof Error ? ` (${e.message.split('\n')[0]})` : ''}.`)
    throw new ChybaPdf(HLASKY_PDF.prehliadac, 503)
  }
  const kontext = await b.newContext({
    javaScriptEnabled: false,
    acceptDownloads: false,
    serviceWorkers: 'block',
    locale: 'sk-SK',
    ...(viewport ? { viewport, deviceScaleFactor: 1 } : {}),
  })
  try {
    if (zrusene.stav) throw new ChybaPdf(HLASKY_PDF.limit, 504)
    const stranka = await kontext.newPage()
    await stranka.route('**/*', (poziadavka) =>
      poziadavka.request().url() === ADRESA_DOKUMENTU
        ? poziadavka.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
        : poziadavka.abort('blockedbyclient'),
    )
    await stranka.goto(ADRESA_DOKUMENTU, { waitUntil: 'load', timeout: LIMIT_MS })
    if (zrusene.stav) throw new ChybaPdf(HLASKY_PDF.limit, 504)
    return await vystup(stranka)
  } finally {
    await kontext.close().catch(() => undefined)
  }
}

/**
 * HTML → PDF (A4 na výšku alebo na šírku). Výnimka je vždy {@link ChybaPdf} so slovenskou hláškou; podrobnosti idú
 * iba do logu servera.
 */
export async function vykresliPdf(html: string, { krajina = false }: { krajina?: boolean } = {}): Promise<Buffer> {
  return vRade(html, (stranka) =>
    stranka.pdf({
      format: 'A4',
      landscape: krajina,
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
      outline: true,
    }),
  )
}

/**
 * HTML → PNG s priehľadným pozadím (rastrovanie loga SVG v Nastaveniach). Okno má presne `sirka` × `vyska` px.
 * `kontrola` sa spustí pred snímkou (napr. či sa obrázok načítal); `false` = bez snímky, výsledok `null`.
 * JavaScript stránky je vypnutý, kontrola beží cez Playwright mimo stránky.
 */
export async function vykresliPng(
  html: string,
  rozmer: { sirka: number; vyska: number },
  kontrola?: (stranka: Page) => Promise<boolean>,
): Promise<Buffer | null> {
  const viewport = { width: rozmer.sirka, height: rozmer.vyska }
  const png = await vRade(
    html,
    async (stranka) => {
      if (kontrola && !(await kontrola(stranka))) return Buffer.alloc(0)
      return stranka.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, ...viewport } })
    },
    viewport,
  )
  return png.length > 0 ? png : null
}

/** Vykreslenie vo fronte zdieľaného prehliadača s časovým limitom. */
async function vRade(html: string, vystup: Vystup, viewport?: { width: number; height: number }): Promise<Buffer> {
  await obsadMiesto()
  const zrusene = { stav: false }
  let limit: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      vykresli(html, zrusene, vystup, viewport),
      new Promise<never>((_, zlyhaj) => {
        limit = setTimeout(() => {
          zrusene.stav = true
          // zaseknutý prehliadač sa zatvorí; ďalšia požiadavka spustí nový
          void zatvorPrehliadac()
          zlyhaj(new ChybaPdf(HLASKY_PDF.limit, 504))
        }, LIMIT_MS)
      }),
    ])
  } catch (e) {
    if (e instanceof ChybaPdf) throw e
    console.error(`PDF: vykreslenie zlyhalo${e instanceof Error ? ` (${e.message.split('\n')[0]})` : ''}.`)
    throw new ChybaPdf(HLASKY_PDF.chyba, 500)
  } finally {
    clearTimeout(limit)
    uvolniMiesto()
  }
}

/** Stav fronty (testy, diagnostika). */
export function stavPdf(): { aktivne: number; vofronte: number; prehliadac: boolean } {
  return { aktivne, vofronte: fronta.length, prehliadac: prehliadac !== null }
}
