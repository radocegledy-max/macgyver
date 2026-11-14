import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { CenyAPrirazky } from '@/components/sprava/ceny/CenyAPrirazky'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { cenyAPrirazky } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('ceny')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Ceny a prirážky (KONCEPT-2 §7.2, Koncept 3 §4.7, iba Admin): spoločná predvolená a minimálna prirážka
 * a sadzba DPH, prirážky 18 konfigurátorov, rabaty aktívnych dodávateľov, upozornenie na starú cenu a odkaz do
 * Položiek a cien.
 */
export default async function CenyStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('ceny', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const v = await cenyAPrirazky()
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  return (
    <CenyAPrirazky
      data={{ pravidla: v.pravidla, konfiguratory: v.konfiguratory, dodavatelia: v.dodavatelia, datumyCien: v.datumyCien, bezCeny: v.bezCeny, dnes: v.dnes }}
    />
  )
}
