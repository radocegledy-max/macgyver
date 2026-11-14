import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { SpravaDodavatelov } from '@/components/sprava/dodavatelia/SpravaDodavatelov'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { zoznamDodavatelov } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('dodavatelia')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Dodávatelia (Koncept 3 §4.7) – Admin zakladá, upravuje, deaktivuje a maže (bez položiek); Rozpočtár číta.
 * Všetci dodávatelia naraz (desiatky) – výber stavu a hľadanie bežia v prehliadači.
 */
export default async function DodavateliaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('dodavatelia', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const v = await zoznamDodavatelov()
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  return <SpravaDodavatelov dodavatelia={v.dodavatelia} upravy={pouzivatel.rola === 'admin'} />
}
