// Vymaže testovaciu databázu (DATABASE_URL_TEST) a zmigruje ju nanovo.
//   corepack pnpm db:test:obnov
// Odmietne bežať nad databázou, ktorej názov nekončí na _test.
import { nazovDatabazy } from '../../lib/db/klient.ts'
import { obnovTestovaciuDatabazu } from '../../lib/db/migracie.ts'

const adresa = process.env.DATABASE_URL_TEST
if (!adresa) {
  console.error('Chýba DATABASE_URL_TEST.')
  process.exit(1)
}

try {
  await obnovTestovaciuDatabazu(adresa)
  console.log(`Testovacia databáza ${nazovDatabazy(adresa)} je čistá a zmigrovaná.`)
} catch (chyba) {
  console.error('Obnova testovacej databázy zlyhala:', chyba instanceof Error ? chyba.message : chyba)
  process.exit(1)
}
