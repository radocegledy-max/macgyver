import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { FirmaAPonuka } from '@/components/nastavenia/FirmaAPonuka'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { textyPonuky } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('firma')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Firma a ponuka (Koncept 3 §4.7) – iba Admin: údaje firmy do PDF ponuky, logo a texty ponuky. Funguje aj
 * bez aktívnej zákazky (ukážkové PDF potom nie je). Názov zákazky sa v Správe neukazuje – iba či ukážka je.
 */
export default async function FirmaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('firma', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const [udaje, aktivny, texty] = await Promise.all([udajeNastaveni(), nacitajAktivnyRozpocetAkJe(), textyPonuky()])
  if (!udaje.ok) return udaje.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={udaje.sprava} />
  if (!texty.ok) return <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={texty.sprava} />
  return <FirmaAPonuka nastavenia={udaje.nastavenia} texty={texty.texty} ukazkovePdf={aktivny !== null} />
}
