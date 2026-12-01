import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { SpravaPouzivatelov } from '@/components/pouzivatelia/SpravaPouzivatelov'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { adresaAplikacie } from '@/lib/auth/cesty'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { zoznamPouzivatelov } from '@/lib/data/pouzivatelia'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('pouzivatelia')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Používatelia (R20, dnešné /nastavenia/pouzivatelia) – iba Admin: zoznam, založenie s dočasným heslom,
 * zmena roly, reset hesla, deaktivácia a aktivácia.
 */
export default async function PouzivateliaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('pouzivatelia', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const zoznam = await zoznamPouzivatelov()
  if (!zoznam.ok) return zoznam.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={zoznam.sprava} />
  // adresa aplikácie pri dočasnom hesle – kde sa nový človek prihlási (kolo k24 a-B5)
  return <SpravaPouzivatelov pouzivatelia={zoznam.pouzivatelia} adresa={adresaAplikacie()} />
}
