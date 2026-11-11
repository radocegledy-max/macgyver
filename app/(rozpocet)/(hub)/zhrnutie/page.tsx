import type { Metadata } from 'next'
import { Prekrytie } from '@/components/shell/Prekrytie'
import { Pripravuje } from '@/components/shell/Pripravuje'
import { ZHRNUTIE } from '@/lib/moduly'
import { nacitajShell, popisZakazky } from '@/lib/pohlady/shell'

export const metadata: Metadata = { title: 'Zhrnutie' }

/** Zhrnutie v tom istom prekrytí ako konfigurátor – „modul 19“ (zatiaľ zástupný blok). */
export default async function ZhrnutieStranka() {
  const { zakazka } = await nacitajShell()
  return (
    <Prekrytie skupina={ZHRNUTIE.skupina} aria-labelledby="nadpis-zhrnutia">
      <Pripravuje>
        <p className="text-[13px] font-semibold text-(--g-ink)">Súhrn zákazky · {popisZakazky(zakazka)}</p>
        <h1 id="nadpis-zhrnutia" className="mt-1 font-display text-[28px] font-extrabold leading-9 tracking-tight">
          {ZHRNUTIE.nazov}
        </h1>
      </Pripravuje>
    </Prekrytie>
  )
}
