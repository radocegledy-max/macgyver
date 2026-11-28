import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { request, type FullConfig } from '@playwright/test'
import { like } from 'drizzle-orm'
import { vytvorAuth } from '../../lib/auth/konfiguracia.ts'
import { naplnSpravu } from '../../lib/data/jadro/naplnenie-spravy.ts'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../../lib/data/jadro/seed.ts'
import { nastaveniaZProstredia } from '../../lib/auth/server.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { migrujAdresu } from '../../lib/db/migracie.ts'
import { obnovUkazovateleDefinicii } from '../../lib/db/testy/bez-definicie.ts'
import { pouzivatel } from '../../lib/db/schema/auth.ts'
import { emailZmenyHesla, HESLO_E2E, POUZIVATELIA_E2E, STAV_PRIHLASENIA, type RolaE2e } from './stav.ts'

/**
 * Globálna príprava E2E (beží po štarte servera, pred testami):
 * 1. zmigruje testovaciu databázu (server pod testom beží proti DATABASE_URL_TEST),
 * 2. nanovo založí používateľov e2e-*@test.sk pre roly admin / rozpoctar / citatel
 *    a pre každý projekt jedného s dočasným heslom,
 * 3. naseeduje vzorovú zákazku „VZOR – s klimatizáciami“ (ako `db:seed`; ak už je, nič nezmení) a naplní z nej Správu
 *    – cenník po sekciách, šablóny, číselníky, nastavenia a definície konfigurátorov (ako `db:napln-spravu` pri
 *    nasadení); poistka: modul s revíziou bez ukazovateľa aktívnej definície (spadnutý beh `bezDefinicie` proti
 *    bežiacemu serveru) dostane späť poslednú revíziu,
 * 4. prihlási tri roly cez /api/auth a uloží cookies do e2e/.auth/<rola>.json.
 */
export default async function globalnaPriprava(config: FullConfig) {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST – E2E testy bežia iba proti testovacej databáze.')
  overTestovaciuDatabazu(adresa)
  const baseURL = config.projects[0]?.use.baseURL
  if (!baseURL) throw new Error('Chýba baseURL v playwright.config.ts.')

  await migrujAdresu(adresa, 'rozpocet-e2e-priprava')

  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov: 'rozpocet-e2e-priprava' })
  try {
    const a = vytvorAuth({
      db: databaza,
      ...nastaveniaZProstredia({ ...process.env, NODE_ENV: 'production', APP_URL: baseURL, BETTER_AUTH_URL: baseURL }),
    })
    const zmenaHesla = [...new Set(config.projects.map((p) => emailZmenyHesla(p.name)))]
    await databaza.delete(pouzivatel).where(like(pouzivatel.email, 'e2e-%@test.sk'))
    for (const [rola, u] of Object.entries(POUZIVATELIA_E2E) as [RolaE2e, (typeof POUZIVATELIA_E2E)[RolaE2e]][]) {
      await a.api.createUser({
        body: { email: u.email, name: u.meno, password: HESLO_E2E, role: rola, data: { emailVerified: true } },
      })
    }
    for (const email of zmenaHesla) {
      await a.api.createUser({
        body: {
          email,
          name: 'E2E Nový používateľ',
          password: HESLO_E2E,
          role: 'rozpoctar',
          data: { emailVerified: true, musiZmenitHeslo: true },
        },
      })
    }
    await seedVzorovejZakazky(databaza, readFileSync(resolve(process.cwd(), SUBOR_VZORU)))
    await naplnSpravu(databaza)
    await obnovUkazovateleDefinicii(databaza)
  } finally {
    await databaza.$client.end()
  }

  let ip = 0
  for (const [rola, u] of Object.entries(POUZIVATELIA_E2E) as [RolaE2e, (typeof POUZIVATELIA_E2E)[RolaE2e]][]) {
    ip += 1
    const kontext = await request.newContext({
      baseURL,
      extraHTTPHeaders: { origin: new URL(baseURL).origin, 'x-forwarded-for': `10.250.0.${ip}` },
    })
    const odpoved = await kontext.post('/api/auth/sign-in/email', { data: { email: u.email, password: HESLO_E2E } })
    if (!odpoved.ok()) throw new Error(`Prihlásenie ${u.email} zlyhalo: ${odpoved.status()} ${await odpoved.text()}`)
    mkdirSync(dirname(STAV_PRIHLASENIA[rola]), { recursive: true })
    await kontext.storageState({ path: STAV_PRIHLASENIA[rola] })
    await kontext.dispose()
  }
}
