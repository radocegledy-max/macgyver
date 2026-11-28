import { test } from './test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { vratDefinicie, zrusDefinicie } from '../../lib/db/testy/bez-definicie.ts'

/**
 * Konfigurátor bez definície v E2E (docs/KOLO-K17.md K6, docs/KONFIGURATOR-REZIA.md §6.2): po k17 má definíciu
 * každý modul 01 – 18; testy starého tabuľkového konfigurátora (Skladanie z cenníka, zostavy, výmery z väzieb …) si
 * ju na svojich moduloch dočasne zrušia a po sebe vrátia (`lib/db/testy/bez-definicie.ts`). Zákazka, ktorej modul
 * ešte nemá voľby, je potom tabuľková. Spadnutý beh bez obnovy opraví globálna príprava (`obnovUkazovateleDefinicii`).
 *
 * ```ts
 * modulyBezDefinicie([GENERICKY, SANITA])          // celý súbor: test.beforeAll / test.afterAll
 * // jeden test:
 * const obnov = await bezDefinicie(['okna'])
 * try { … } finally { await obnov() }
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-bez-definicie' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Moduly `kody` dočasne bez definície; vráti funkciu, ktorá ich definície vráti. */
export async function bezDefinicie(kody: readonly string[]): Promise<() => Promise<void>> {
  const zrusene = await sDatabazou((databaza) => zrusDefinicie(databaza, kody))
  return () => sDatabazou((databaza) => vratDefinicie(databaza, zrusene))
}

/** Celý súbor testov s modulmi `kody` bez definície (pred prvým testom zruší, po poslednom vráti). */
export function modulyBezDefinicie(kody: readonly string[]): void {
  let obnov: (() => Promise<void>) | null = null
  test.beforeAll(async () => {
    obnov = await bezDefinicie(kody)
  })
  test.afterAll(async () => {
    await obnov?.()
    obnov = null
  })
}
