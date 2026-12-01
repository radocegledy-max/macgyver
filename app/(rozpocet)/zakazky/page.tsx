import type { Metadata } from 'next'
import { Stranka } from '@/components/ram/Stranka'
import { PrehladZakaziek } from '@/components/zakazky/PrehladZakaziek'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { firmyNaVyber } from '@/lib/data/firmy'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { zoznamZakaziek } from '@/lib/data/zakazky'
import { stavAgenta } from '@/lib/agent/akcie'

export const metadata: Metadata = { title: 'Zákazky' }

/**
 * Zákazky – domov po prihlásení (Koncept 3 §4.1). Funguje aj bez aktívnej zákazky (prázdna databáza) – nepotrebuje
 * obchod rozpočtu. Zákazky, archivované zákazky a právo meniť načíta server; hľadanie a výber stavu bežia
 * v prehliadači. Údaje zákazky sú na `/zakazky/[id]`. Firmy, ktoré vystavujú ponuku (výber v Novej zákazke, firma
 * v riadku zákazky), dodá server spolu so zákazkami – dialóg ich po otvorení nenačítava.
 */
export default async function ZakazkyStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const [zakazky, archivovane, aktivny, upravy, firmy, agent] = await Promise.all([
    zoznamZakaziek(),
    zoznamZakaziek({ archivovane: true }),
    nacitajAktivnyRozpocetAkJe(),
    smieUpravovat(pouzivatel),
    firmyNaVyber(),
    stavAgenta(),
  ])
  // aktívne skripty firmy pre „Začať skriptom“ (Čitateľ žiadne)
  const skripty = agent.ok ? agent.stav.skripty.map(({ id, nazov, popis }) => ({ id, nazov, popis })) : []
  return (
    <Stranka>
      <PrehladZakaziek zakazky={zakazky} archivovane={archivovane} aktivnaId={aktivny?.zakazka.id ?? null} upravy={upravy} spravca={pouzivatel.rola === 'admin'} firmy={firmy.ok ? firmy.firmy : []} skripty={skripty} />
    </Stranka>
  )
}
