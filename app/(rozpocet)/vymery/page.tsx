import type { Metadata } from 'next'
import { VymeryZakazky } from '@/components/vymery/VymeryZakazky'
import { MODULY } from '@/lib/moduly'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { zostavyKonfiguratora } from '@/lib/sprava/akcie'
import { sablonaMiestnostiZakazky } from '@/lib/sprava/akcie-miestnosti'

export const metadata: Metadata = { title: 'Výmery' }

/**
 * Krok 2 zákazky – Výmery (Koncept 3 §4.3, docs/KONFIGURATOR-DYNAMICKY.md §6.4). Obsah počíta klient z obchodu
 * rozpočtu (layout, ktorý dodá aj definície dynamických konfigurátorov – zmena miestností prepočíta ich riadky na
 * klientovi); server overí aktívnu zákazku (bez nej presmeruje na /zakazky) a dodá:
 * - aktívne šablóny miestností zo Správy (čipy „Pridať miestnosť“);
 * - bežné výmery firmy (výmery vzoru a kódy, ktoré používa cenník a zostavy, s konfigurátormi, ktoré ich potrebujú) –
 *   prázdne polia z nich klient ponúkne iba pre zapnuté konfigurátory bez definície (`bezneVymeryKroku`). Vracia ich
 *   doterajšia akcia zostáv (Admin, Rozpočtár – Čitateľ výmery nepridáva, dostane prázdny zoznam).
 * Za obsahom spodná lišta krokov.
 */
export default async function VymeryStranka() {
  // aktívna zákazka (bez nej presmeruje na /zakazky); definície konfigurátorov má klient z rámu
  const [, zostavy, sablona] = await Promise.all([
    nacitajVypocitanuZakazku(),
    zostavyKonfiguratora(MODULY[0]?.kod ?? '', { ibaAktivne: true }),
    sablonaMiestnostiZakazky(),
  ])
  return <VymeryZakazky bezne={zostavy.ok ? zostavy.bezneVymery : []} sablona={sablona.ok ? sablona.sablona : []} />
}
