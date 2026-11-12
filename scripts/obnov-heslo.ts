// Obnoví heslo existujúceho používateľa zo servera (keď ho zabudol jediný admin a v aplikácii ho nemá kto obnoviť).
//   corepack pnpm obnov-heslo <e-mail> [--test]
// Vygeneruje nové dočasné heslo, vypíše ho raz, zruší všetky relácie používateľa a pri ďalšom prihlásení vyžiada
// zmenu hesla. --test = DATABASE_URL_TEST namiesto DATABASE_URL.
import { parseArgs } from 'node:util'
import { nazovDatabazy, vytvorDatabazu } from '../lib/db/klient.ts'
import { vytvorAuth } from '../lib/auth/konfiguracia.ts'
import { obnovHesloZoServera } from '../lib/auth/prvy-admin.ts'
import { nastaveniaZProstredia } from '../lib/auth/server.ts'

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: { email: { type: 'string' }, test: { type: 'boolean', default: false } },
  allowPositionals: true,
})

const email = values.email ?? positionals[0]
if (!email) {
  console.error('Použitie: corepack pnpm obnov-heslo <e-mail> [--test]')
  process.exit(1)
}

const premenna = values.test ? 'DATABASE_URL_TEST' : 'DATABASE_URL'
const adresa = process.env[premenna]
if (!adresa) {
  console.error(`Chýba ${premenna}.`)
  process.exit(1)
}

const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov: 'rozpocet-obnov-heslo' })
try {
  // skript beží mimo Next.js: nastavenia ako v produkcii (BETTER_AUTH_URL / APP_URL, BETTER_AUTH_SECRET)
  const a = vytvorAuth({ db: databaza, ...nastaveniaZProstredia({ ...process.env, NODE_ENV: 'production' }) })
  const vysledok = await obnovHesloZoServera(a, databaza, email)
  if (vysledok.stav === 'neexistuje') {
    console.error(`Používateľ ${vysledok.email} v databáze ${nazovDatabazy(adresa)} nie je.`)
    process.exitCode = 1
  } else if (vysledok.stav === 'bezHesla') {
    console.error(`Používateľ ${vysledok.email} nemá prihlásenie heslom – nič som nezmenil.`)
    process.exitCode = 1
  } else {
    console.log(`Heslo používateľa ${vysledok.email} (rola ${vysledok.rola}) je obnovené v databáze ${nazovDatabazy(adresa)}.`)
    console.log('Dočasné heslo (zobrazí sa iba teraz, pri prvom prihlásení ho treba zmeniť):')
    console.log(`  ${vysledok.docasneHeslo}`)
  }
} catch (chyba) {
  console.error('Obnova hesla zlyhala:', chyba instanceof Error ? chyba.message : chyba)
  process.exitCode = 1
} finally {
  await databaza.$client.end()
}
