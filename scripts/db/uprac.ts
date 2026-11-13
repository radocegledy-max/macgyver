// Upratovanie databázy: zmaže uložené dávky (idempotencia ukladania) staršie než 30 dní, prijaté / zamietnuté
// AI návrhy rozhodnuté pred viac než 180 dňami a obrázky cenníka, ktoré nemá žiadna položka; vypíše počty. Nič iné
// (lib/db/upratovanie.ts).
//   corepack pnpm db:uprac          → DATABASE_URL (ostrá databáza; spúšťa ho scripts/zaloha.sh po úspešnej zálohe)
//   corepack pnpm db:uprac --test   → DATABASE_URL_TEST
// Beží priamo v Node 22 (type stripping), .env načíta --env-file-if-exists (premenné prostredia majú prednosť).
import { nazovDatabazy, overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { popisUpratovania, upracDatabazu } from '../../lib/db/upratovanie.ts'

const test = process.argv.includes('--test')
const premenna = test ? 'DATABASE_URL_TEST' : 'DATABASE_URL'
const adresa = process.env[premenna]

if (!adresa) {
  console.error(`Chýba ${premenna}.`)
  process.exit(1)
}
if (test) overTestovaciuDatabazu(adresa)

const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-upratovanie', limitPrikazuMs: 120_000 })
try {
  const v = await upracDatabazu(databaza)
  console.log(`Upratovanie (${nazovDatabazy(adresa)}): ${popisUpratovania(v)}.`)
} catch (chyba) {
  console.error('Upratovanie zlyhalo:', chyba instanceof Error ? chyba.message : chyba)
  process.exitCode = 1
} finally {
  await databaza.$client.end()
}
