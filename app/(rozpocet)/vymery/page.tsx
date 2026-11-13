import type { Metadata } from 'next'
import { VymeryZakazky } from '@/components/vymery/VymeryZakazky'
import { MODULY } from '@/lib/moduly'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { zostavyKonfiguratora } from '@/lib/sprava/akcie'

export const metadata: Metadata = { title: 'Výmery' }

/**
 * Krok 2 zákazky – Výmery (Koncept 3 §4.3). Obsah počíta klient z obchodu rozpočtu (layout); server overí aktívnu
 * zákazku (bez nej presmeruje na /zakazky) a dodá bežné výmery firmy (výmery vzoru a kódy, ktoré používa cenník
 * a zostavy) – prázdna zákazka ich ponúkne ako polia. Bežné výmery nezávisia od konfigurátora; vracia ich doterajšia
 * akcia zostáv (Admin, Rozpočtár – Čitateľ výmery nepridáva, dostane prázdny zoznam). Za obsahom spodná lišta krokov.
 */
export default async function VymeryStranka() {
  const [, zostavy] = await Promise.all([nacitajVypocitanuZakazku(), zostavyKonfiguratora(MODULY[0]?.kod ?? '', { ibaAktivne: true })])
  return <VymeryZakazky bezne={zostavy.ok ? zostavy.bezneVymery : []} />
}
