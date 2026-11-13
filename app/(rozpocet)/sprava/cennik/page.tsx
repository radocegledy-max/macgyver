import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { nacitajObrazovkuCennika } from '@/components/sprava/cennik/nacitanie'
import { ObrazovkaCennika } from '@/components/sprava/cennik/ObrazovkaCennika'
import { stavZAdresy } from '@/components/sprava/cennik/stav'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('cennik')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Cenník (Koncept 2 §4) – Admin zapisuje, Rozpočtár iba číta, Čitateľ „Nemáte oprávnenie“. Stav filtrov je
 * v adrese; server načíta jednu stranu zoznamu (50 položiek), počty pri filtroch z celého cenníka, šablóny sekcií,
 * dodávateľov, merné jednotky a pri `?polozka=` aj detail položky s históriou cien (`nacitajObrazovkuCennika`).
 */
export default async function CennikStranka({ searchParams }: PageProps<'/sprava/cennik'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('cennik', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const v = await nacitajObrazovkuCennika(stavZAdresy(await searchParams), pouzivatel.rola === 'admin')
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  return <ObrazovkaCennika {...v.data} />
}
