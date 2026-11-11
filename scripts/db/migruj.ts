// Spustí čakajúce migrácie databázy.
//   corepack pnpm db:migrate        → DATABASE_URL (ostrá databáza; spúšťa koordinátor pri nasadení)
//   corepack pnpm db:migrate:test   → DATABASE_URL_TEST
// Beží priamo v Node 22 (type stripping), .env načíta --env-file-if-exists (premenné prostredia majú prednosť).
import { nazovDatabazy } from '../../lib/db/klient.ts'
import { migrujAdresu } from '../../lib/db/migracie.ts'

const test = process.argv.includes('--test')
const premenna = test ? 'DATABASE_URL_TEST' : 'DATABASE_URL'
const adresa = process.env[premenna]

if (!adresa) {
  console.error(`Chýba ${premenna}.`)
  process.exit(1)
}

try {
  await migrujAdresu(adresa)
  console.log(`Migrácie sú hotové (databáza ${nazovDatabazy(adresa)}).`)
} catch (chyba) {
  console.error('Migrácia zlyhala:', chyba instanceof Error ? chyba.message : chyba)
  process.exit(1)
}
