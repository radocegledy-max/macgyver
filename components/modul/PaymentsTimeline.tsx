'use client'

import { PlatbyKonfiguratora } from '@/components/ponuka/PlatbyKonfiguratora'
import { useKonfigurator } from './KonfiguratorKontext'

/**
 * DOČASNÝ obal (Koncept 3): Platobné podmienky sa presunuli do Textov ponuky na obrazovke Ponuka
 * (`components/ponuka/PlatbyKonfiguratora.tsx`). Obal drží doterajšie použitie v module, kým ho skladanie
 * neprestane používať – potom ho zmazať.
 */
export function PaymentsTimeline() {
  const { kod, katalog } = useKonfigurator()
  return <PlatbyKonfiguratora kod={kod} nazov={katalog.nazov} />
}
