import type { Metadata } from 'next'
import { VymeryZakazky } from '@/components/vymery/VymeryZakazky'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Výmery zákazky' }

/**
 * Výmery zákazky (Main:211–254). Obsah počíta klient z obchodu rozpočtu (layout); server iba overí aktívnu zákazku
 * (bez nej presmeruje na /zakazky). Rozloženie cez media queries (R25): `md` = @tab, `xl` = @desk.
 */
export default async function VymeryStranka() {
  await nacitajVypocitanuZakazku()
  return (
    <main data-g="stavba" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <VymeryZakazky />
    </main>
  )
}
