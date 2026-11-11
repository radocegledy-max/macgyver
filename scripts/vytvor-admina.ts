// Založí prvého admina (spúšťa sa raz pri nasadení).
//   corepack pnpm vytvor-admina <e-mail> "<Meno Priezvisko>"
//   corepack pnpm vytvor-admina --email <e-mail> --meno "<Meno Priezvisko>" [--test]
// Heslo vygeneruje, vypíše ho raz a pri prvom prihlásení vyžiada jeho zmenu.
// Druhé spustenie pre ten istý e-mail nič nezmení. --test = DATABASE_URL_TEST namiesto DATABASE_URL.
import { parseArgs } from 'node:util'
import { nazovDatabazy, vytvorDatabazu } from '../lib/db/klient.ts'
import { vytvorAuth } from '../lib/auth/konfiguracia.ts'
import { zalozPrvehoAdmina } from '../lib/auth/prvy-admin.ts'
import { nastaveniaZProstredia } from '../lib/auth/server.ts'

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    email: { type: 'string' },
    meno: { type: 'string' },
    test: { type: 'boolean', default: false },
  },
  allowPositionals: true,
})

const email = values.email ?? positionals[0]
const meno = values.meno ?? positionals.slice(1).join(' ')
if (!email || !meno) {
  console.error('Použitie: corepack pnpm vytvor-admina <e-mail> "<Meno Priezvisko>" [--test]')
  process.exit(1)
}

const premenna = values.test ? 'DATABASE_URL_TEST' : 'DATABASE_URL'
const adresa = process.env[premenna]
if (!adresa) {
  console.error(`Chýba ${premenna}.`)
  process.exit(1)
}

const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov: 'rozpocet-vytvor-admina' })
try {
  // skript beží mimo Next.js: nastavenia ako v produkcii (BETTER_AUTH_URL / APP_URL, BETTER_AUTH_SECRET)
  const a = vytvorAuth({ db: databaza, ...nastaveniaZProstredia({ ...process.env, NODE_ENV: 'production' }) })
  const vysledok = await zalozPrvehoAdmina(a, databaza, { email, meno })
  if (vysledok.stav === 'existuje') {
    console.log(
      `Používateľ ${vysledok.email} už existuje (rola ${vysledok.rola}) v databáze ${nazovDatabazy(adresa)}. Nič som nezmenil.`,
    )
  } else {
    console.log(`Admin ${vysledok.email} je založený v databáze ${nazovDatabazy(adresa)}.`)
    console.log('Dočasné heslo (zobrazí sa iba teraz, pri prvom prihlásení ho treba zmeniť):')
    console.log(`  ${vysledok.docasneHeslo}`)
  }
} catch (chyba) {
  console.error('Založenie admina zlyhalo:', chyba instanceof Error ? chyba.message : chyba)
  process.exitCode = 1
} finally {
  await databaza.$client.end()
}
