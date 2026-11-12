import type { Metadata } from 'next'
import { ObsahZhrnutia } from '@/components/zhrnutie/ObsahZhrnutia'
import { RamZhrnutia } from '@/components/zhrnutie/RamZhrnutia'
import { pohladHlavickyZhrnutia } from '@/lib/pohlady/rozcestnik'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Zhrnutie' }

/**
 * Zhrnutie v tom istom ráme ako konfigurátor – „modul 19“ (rozbor §0 bod 2, §3.4). Obsah aj hlavičku počíta klient
 * z obchodu rozpočtu (layout), server iba overí aktívnu zákazku (bez nej presmeruje na /zakazky).
 */
export default async function ZhrnutieStranka() {
  const vstup = await nacitajVypocitanuZakazku()
  return (
    <RamZhrnutia hlavicka={pohladHlavickyZhrnutia(vstup)}>
      <ObsahZhrnutia />
    </RamZhrnutia>
  )
}
