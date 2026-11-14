import type { Metadata } from 'next'
import { Stranka } from '@/components/ram/Stranka'
import { PrehladZakaziek } from '@/components/zakazky/PrehladZakaziek'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { zoznamZakaziek } from '@/lib/data/zakazky'

export const metadata: Metadata = { title: 'Zákazky' }

/**
 * Zákazky – domov po prihlásení (Koncept 3 §4.1). Funguje aj bez aktívnej zákazky (prázdna databáza) – nepotrebuje
 * obchod rozpočtu. Zákazky, archivované zákazky a právo meniť načíta server; hľadanie a výber stavu bežia
 * v prehliadači. Údaje zákazky sú na `/zakazky/[id]`.
 */
export default async function ZakazkyStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const [zakazky, archivovane, aktivny, upravy] = await Promise.all([
    zoznamZakaziek(),
    zoznamZakaziek({ archivovane: true }),
    nacitajAktivnyRozpocetAkJe(),
    smieUpravovat(pouzivatel),
  ])
  return (
    <Stranka>
      <PrehladZakaziek zakazky={zakazky} archivovane={archivovane} aktivnaId={aktivny?.zakazka.id ?? null} upravy={upravy} />
    </Stranka>
  )
}
