import { existsSync } from 'node:fs'
import { TESTOVACI_POVOD } from './pomocky.ts'

/**
 * Vitest (projekt „databaza“): prostredie pre každý testovací súbor.
 * - .env (DATABASE_URL_TEST, BETTER_AUTH_SECRET); premenné z prostredia majú prednosť,
 * - adresa aplikácie pre Better Auth je pevná testovacia (cookies bez Secure, známy Origin).
 * Klient DB pri NODE_ENV=test vždy berie DATABASE_URL_TEST (lib/db/klient.ts).
 */
if (existsSync('.env')) process.loadEnvFile('.env')
process.env.APP_URL = TESTOVACI_POVOD
process.env.BETTER_AUTH_URL = TESTOVACI_POVOD
