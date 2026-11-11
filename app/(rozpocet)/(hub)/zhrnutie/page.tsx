import type { Metadata } from 'next'
import { RamKonfiguratora } from '@/components/modul/RamKonfiguratora'
import { ObsahZhrnutia } from '@/components/zhrnutie/ObsahZhrnutia'
import { pohladHlavickyZhrnutia } from '@/lib/pohlady/rozcestnik'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Zhrnutie' }

/** Zhrnutie v tom istom ráme ako konfigurátor – „modul 19“ (rozbor §0 bod 2, §3.4). */
export default async function ZhrnutieStranka() {
  const vstup = await nacitajVypocitanuZakazku()
  return (
    <RamKonfiguratora hlavicka={pohladHlavickyZhrnutia(vstup)}>
      <ObsahZhrnutia />
    </RamKonfiguratora>
  )
}
