import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { NastaveniaAi } from '@/components/nastavenia/NastaveniaAi'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('ai')
export const metadata: Metadata = { title: 'AI asistent' }

/** Správa · AI (dnešná časť Nastavení o AI) – iba Admin: vypínač, denné limity, stav kľúča a spotreba AI. */
export default async function AiStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('ai', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const udaje = await udajeNastaveni()
  if (!udaje.ok) return udaje.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={udaje.sprava} />
  return <NastaveniaAi nastavenia={udaje.nastavenia} ai={udaje.ai} spotreba={udaje.spotreba} />
}
