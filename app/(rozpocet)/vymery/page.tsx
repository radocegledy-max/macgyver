import type { Metadata } from 'next'
import { Pripravuje } from '@/components/shell/Pripravuje'
import { nacitajShell, popisZakazky } from '@/lib/pohlady/shell'

export const metadata: Metadata = { title: 'Výmery zákazky' }

/** Výmery zákazky (zatiaľ zástupná stránka; hlavička podľa Main:214–216). */
export default async function VymeryStranka() {
  const { zakazka } = await nacitajShell()
  return (
    <main data-g="stavba" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <p className="text-sm font-medium text-ink-2">Zákazka {popisZakazky(zakazka)}</p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Výmery zákazky</h1>
      <Pripravuje className="mt-8" />
    </main>
  )
}
