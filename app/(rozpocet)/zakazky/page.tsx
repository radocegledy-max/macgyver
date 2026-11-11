import type { Metadata } from 'next'
import { Pripravuje } from '@/components/shell/Pripravuje'

export const metadata: Metadata = { title: 'Prehľad zákaziek' }

/** Prehľad zákaziek (zatiaľ zástupná stránka; nadpis podľa Main:262). */
export default function ZakazkyStranka() {
  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Prehľad zákaziek</h1>
      <Pripravuje className="mt-8" />
    </main>
  )
}
