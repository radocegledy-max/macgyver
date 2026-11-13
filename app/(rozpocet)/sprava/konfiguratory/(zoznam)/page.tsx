import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { SpravaKonfiguratorov } from '@/components/sprava/konfiguratory/SpravaKonfiguratorov'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { nastaveniaKonfiguratorov } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('konfiguratory')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Konfigurátory (Koncept 2 §4, iba Admin): predvolená prirážka a zapnutie v novej zákazke, poradie a skrytie
 * dlaždíc na rozcestníku (v rámci skupiny).
 */
export default async function KonfiguratoryStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('konfiguratory', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const v = await nastaveniaKonfiguratorov()
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  return <SpravaKonfiguratorov nastavenia={{ predvolenaPrirazka: v.predvolenaPrirazka, minimalnaPrirazka: v.minimalnaPrirazka, moduly: v.moduly }} />
}
