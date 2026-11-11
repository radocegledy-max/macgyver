import { existsSync } from 'node:fs'
import { obnovTestovaciuDatabazu } from '../migracie.ts'

/**
 * Vitest (projekt „databaza“): pred behom vymaže testovaciu databázu a zmigruje ju nanovo.
 * Beží raz v hlavnom procese Vitestu.
 */
export default async function globalnaPriprava() {
  if (existsSync('.env')) process.loadEnvFile('.env')
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST – integračné testy bežia iba proti testovacej databáze.')
  await obnovTestovaciuDatabazu(adresa)
}
