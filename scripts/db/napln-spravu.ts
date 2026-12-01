// Naplnenie Správy zo vzorovej zákazky v databáze: sekcie, údaje, poradie a predvolená väzba položiek cenníka,
// šablóny sekcií a miestností, merné jednotky, nastavenia konfigurátorov (lib/data/jadro/naplnenie-spravy.ts).
//   corepack pnpm db:napln-spravu        → DATABASE_URL (ostrá databáza; pri nasadení hneď po db:seed)
//   corepack pnpm db:napln-spravu:test   → DATABASE_URL_TEST
// Opakované spustenie nič nezmení a nič ručne zmenené neprepíše. Vypíše, čo doplnilo – na koniec aj doplnenie k25
// (obsah z pripomienok zadávateľa do aktívnych definícií 01, 02, 03 a 09 – lib/data/jadro/doplnenie).
import { popisDoplnenia } from '../../lib/data/jadro/doplnenie/doplnenie.ts'
import { naplnSpravu, popisNaplnenia } from '../../lib/data/jadro/naplnenie-spravy.ts'
import { nazovDatabazy, vytvorDatabazu } from '../../lib/db/klient.ts'

const test = process.argv.includes('--test')
const premenna = test ? 'DATABASE_URL_TEST' : 'DATABASE_URL'
const adresa = process.env[premenna]
if (!adresa) {
  console.error(`Chýba ${premenna}.`)
  process.exit(1)
}

const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov: 'rozpocet-naplnenie', limitPrikazuMs: 120_000 })
try {
  const vysledok = await naplnSpravu(databaza)
  console.log(`Naplnenie Správy (databáza ${nazovDatabazy(adresa)}):`)
  for (const riadok of popisNaplnenia(vysledok)) console.log(`  ${riadok}`)
  if (vysledok.doplnenie) for (const riadok of popisDoplnenia(vysledok.doplnenie)) console.log(`  ${riadok}`)
} catch (chyba) {
  // bez detailov dotazu (môžu obsahovať dáta)
  const kod = (chyba as { code?: string; cause?: { code?: string } })?.cause?.code ?? (chyba as { code?: string })?.code
  console.error('Naplnenie Správy zlyhalo:', chyba instanceof Error ? chyba.message.split('\n')[0] : chyba, kod ? `(${kod})` : '')
  process.exitCode = 1
} finally {
  await databaza.$client.end()
}
