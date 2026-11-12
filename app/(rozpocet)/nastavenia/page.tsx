import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { NastaveniaAplikacie } from '@/components/nastavenia/NastaveniaAplikacie'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'

export const metadata: Metadata = { title: 'Nastavenia' }

/**
 * Nastavenia aplikácie (R20) – iba Admin: údaje firmy do PDF ponuky s logom, predvolené hodnoty rozpočtov
 * a minimálna prirážka, AI (vypínač, denné limity, spotreba, stav kľúča). Ostatné roly dostanú „Nemáte oprávnenie“.
 * Funguje aj bez aktívnej zákazky (ukážkové PDF potom nie je k dispozícii).
 */
export default async function NastaveniaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const obal = 'mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6'
  if (pouzivatel.rola !== 'admin') {
    return (
      <main data-g="rezia" className={obal}>
        <BezOpravnenia nazov="Nastavenia" />
      </main>
    )
  }
  const [udaje, aktivny] = await Promise.all([udajeNastaveni(), nacitajAktivnyRozpocetAkJe()])
  return (
    <main data-g="rezia" className={obal}>
      {udaje.ok ? (
        <NastaveniaAplikacie
          nastavenia={udaje.nastavenia}
          ai={udaje.ai}
          spotreba={udaje.spotreba}
          ukazkovePdf={aktivny ? { zakazka: aktivny.zakazka.nazov, verzia: aktivny.verzia.cislo } : null}
        />
      ) : udaje.dovod === 'pristup' ? (
        <BezOpravnenia nazov="Nastavenia" />
      ) : (
        <p role="status" className="max-w-2xl rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {udaje.sprava}
        </p>
      )}
    </main>
  )
}
