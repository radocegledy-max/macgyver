import type { Metadata } from 'next'
import { SpodnaListaVymer } from '@/components/vymery/SpodnaListaVymer'
import { VymeryZakazky } from '@/components/vymery/VymeryZakazky'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Výmery zákazky' }

/**
 * Krok 2 zákazky – Výmery (obsah DOČASNE ešte doterajšia obrazovka, Koncept 3 §4.3 ju prestaví ďalšia fáza). Obsah
 * počíta klient z obchodu rozpočtu (layout); server iba overí aktívnu zákazku (bez nej presmeruje na /zakazky).
 * Za obsahom spodná lišta krokov (Späť → Konfigurátory, Ďalej → Skladanie).
 */
export default async function VymeryStranka() {
  await nacitajVypocitanuZakazku()
  return (
    <>
      <main className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 md:px-6 xl:px-10">
        <VymeryZakazky />
      </main>
      <SpodnaListaVymer />
    </>
  )
}
