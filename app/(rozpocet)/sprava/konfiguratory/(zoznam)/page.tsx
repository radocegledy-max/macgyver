import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { SpravaKonfiguratorov } from '@/components/sprava/konfiguratory/SpravaKonfiguratorov'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { nastaveniaKonfiguratorov, poctyCennika, zostavyKonfiguratora } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('konfiguratory')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Konfigurátory (Koncept 3 §4.7, Vzhľad B, iba Admin): tabuľka 18 konfigurátorov – číslo, názov, skupina,
 * počet položiek cenníka a zostáv, prirážka, predvybraný v novej zákazke, skrytý v kroku 1. Riadok otvorí nastavenie
 * konfigurátora v záložkách.
 * Počty: položky z ľahkého dotazu počtov cenníka, zostavy zo zoznamu zostáv každého konfigurátora bez definície (iba
 * aktívne; konfigurátor s dlaždicami zostavy nepoužíva – kolo k21 B5).
 */
export default async function KonfiguratoryStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('konfiguratory', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const v = await nastaveniaKonfiguratorov()
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  // zostavy iba konfigurátorov bez definície – s dlaždicami sa nepoužívajú (kolo k21 B5)
  const soZostavami = v.moduly.filter((m) => !m.maDefiniciu)
  const [pocty, zostavy] = await Promise.all([poctyCennika(), Promise.all(soZostavami.map((m) => zostavyKonfiguratora(m.kod)))])
  const pocetZostav: Record<string, number | null> = {}
  soZostavami.forEach((m, i) => {
    const z = zostavy[i]
    pocetZostav[m.kod] = z?.ok ? z.zostavy.filter((x) => x.aktivna).length : null
  })
  return (
    <SpravaKonfiguratorov
      moduly={v.moduly}
      polozky={pocty.ok ? pocty.pocty.moduly : null}
      zostavy={pocetZostav}
    />
  )
}
