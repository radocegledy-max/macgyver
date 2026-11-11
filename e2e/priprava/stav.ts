import { join } from 'node:path'

/**
 * Spoločná príprava E2E testov – konštanty (používatelia a uložené prihlásenia).
 *
 * Globálna príprava (globalna-priprava.ts) pred testami zmigruje testovaciu DB, založí používateľov
 * pre tri roly a uloží ich prihlásený stav. Predvolene je každý test prihlásený ako rozpočtár
 * (`use.storageState` v playwright.config.ts). Iná rola: `test.use({ storageState: STAV_PRIHLASENIA.admin })`,
 * bez prihlásenia: `test.use({ storageState: BEZ_PRIHLASENIA })`.
 */

export type RolaE2e = 'admin' | 'rozpoctar' | 'citatel'

export const HESLO_E2E = 'E2e-testovacie-heslo-2026'

export const POUZIVATELIA_E2E: Record<RolaE2e, { email: string; meno: string }> = {
  admin: { email: 'e2e-admin@test.sk', meno: 'E2E Admin' },
  rozpoctar: { email: 'e2e-rozpoctar@test.sk', meno: 'E2E Rozpočtár' },
  citatel: { email: 'e2e-citatel@test.sk', meno: 'E2E Čitateľ' },
}

/** Používateľ s dočasným heslom („musí zmeniť heslo“) – pre každý projekt Playwrightu vlastný. */
export function emailZmenyHesla(projekt: string): string {
  return `e2e-zmena-${projekt.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}@test.sk`
}

const PRIECINOK = join(__dirname, '..', '.auth')

export const STAV_PRIHLASENIA: Record<RolaE2e, string> = {
  admin: join(PRIECINOK, 'admin.json'),
  rozpoctar: join(PRIECINOK, 'rozpoctar.json'),
  citatel: join(PRIECINOK, 'citatel.json'),
}

export const BEZ_PRIHLASENIA = { cookies: [], origins: [] }
