import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { FirmaAPonuka } from '@/components/nastavenia/FirmaAPonuka'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'

const OBRAZOVKA = obrazovkaSpravy('firma')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Firma a ponuka (dnešné /nastavenia bez AI) – iba Admin: údaje firmy do PDF ponuky s logom, predvolená
 * sadzba DPH, predvolená a minimálna prirážka. Funguje aj bez aktívnej zákazky (ukážkové PDF potom nie je).
 */
export default async function FirmaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('firma', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const [udaje, aktivny] = await Promise.all([udajeNastaveni(), nacitajAktivnyRozpocetAkJe()])
  if (!udaje.ok) return udaje.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={udaje.sprava} />
  return (
    <FirmaAPonuka
      nastavenia={udaje.nastavenia}
      ukazkovePdf={aktivny ? { zakazka: aktivny.zakazka.nazov, verzia: aktivny.verzia.cislo } : null}
    />
  )
}
