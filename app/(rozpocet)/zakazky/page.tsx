import type { Metadata } from 'next'
import { PrehladZakaziek } from '@/components/zakazky/PrehladZakaziek'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { zoznamZakaziek } from '@/lib/data/zakazky'

export const metadata: Metadata = { title: 'Prehľad zákaziek' }

/**
 * Prehľad zákaziek (Main:256–285, R34). Funguje aj bez aktívnej zákazky (prázdna databáza) – nepotrebuje obchod
 * rozpočtu. Zákazky, archivované zákazky a právo meniť načíta server; verzie dočíta panel karty.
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
    <main data-g="rezia" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <PrehladZakaziek
        zakazky={zakazky}
        archivovane={archivovane}
        aktivnaId={aktivny?.zakazka.id ?? null}
        aktivnaVerziaId={aktivny?.verzia.id ?? null}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
      />
    </main>
  )
}
