// Seed vzorovej zákazky „VZOR – s klimatizáciami“ z docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx
// (zákazka, verzia 1, 18 modulov, výmery a väzby, katalóg s cenami, dodávatelia, výkresy, AuditLog „import“).
//   corepack pnpm db:seed         → DATABASE_URL (ostrá databáza; pri nasadení po db:migrate)
//   corepack pnpm db:seed:test    → DATABASE_URL_TEST
// Opakované spustenie nič nezduplikuje (vzorová zákazka má pevné id). Beží z repozitára – aplikácia Excel za behu nečíta.
// Kód lib/ používa alias „@/…“ a importy bez prípony, preto skript beží so zavádzačom scripts/zavadzac.mjs.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../../lib/data/jadro/seed.ts'
import { nazovDatabazy, vytvorDatabazu } from '../../lib/db/klient.ts'

const test = process.argv.includes('--test')
const premenna = test ? 'DATABASE_URL_TEST' : 'DATABASE_URL'
const adresa = process.env[premenna]
if (!adresa) {
  console.error(`Chýba ${premenna}.`)
  process.exit(1)
}

const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov: 'rozpocet-seed', limitPrikazuMs: 120_000 })
try {
  const excel = readFileSync(resolve(process.cwd(), SUBOR_VZORU))
  const vysledok = await seedVzorovejZakazky(databaza, excel)
  if (vysledok.stav === 'existuje') {
    console.log(`Vzorová zákazka už v databáze ${nazovDatabazy(adresa)} je (${vysledok.zakazkaId}). Nič som nezmenil.`)
  } else {
    console.log(`Vzorová zákazka je založená v databáze ${nazovDatabazy(adresa)}:`)
    console.log(`  zákazka ${vysledok.zakazkaId}, verzia ${vysledok.verziaId}`)
    console.log(`  ${vysledok.moduly} modulov, ${vysledok.polozky} položiek, ${vysledok.vymery} výmer, ${vysledok.vykresy} výkresov`)
    console.log(
      `  katalóg: ${vysledok.katalog.nove} nových položiek (${vysledok.katalog.ceny} cien), ${vysledok.katalog.existujuce} existujúcich; ${vysledok.dodavatelia} nových dodávateľov`,
    )
    const chyby = vysledok.problemy.filter((p) => p.zavaznost === 'chyba').length
    console.log(`  importér: ${vysledok.problemy.length} poznámok (${chyby} chýb) – podrobnosti v náhľade importu`)
  }
} catch (chyba) {
  // bez detailov dotazu (môžu obsahovať dáta)
  const kod = (chyba as { code?: string; cause?: { code?: string } })?.cause?.code ?? (chyba as { code?: string })?.code
  console.error('Seed zlyhal:', chyba instanceof Error ? chyba.message.split('\n')[0] : chyba, kod ? `(${kod})` : '')
  process.exitCode = 1
} finally {
  await databaza.$client.end()
}
