'use client'

import { PoznamkyKonfiguratora } from '@/components/ponuka/PoznamkyKonfiguratora'
import { useKonfigurator } from './KonfiguratorKontext'

/**
 * DOČASNÝ obal (Koncept 3): Poznámky sa presunuli do Textov ponuky na obrazovke Ponuka
 * (`components/ponuka/PoznamkyKonfiguratora.tsx`). Obal drží doterajšie použitie v module, kým ho skladanie
 * neprestane používať – potom ho zmazať.
 */
export function NotesCard() {
  const { kod, katalog } = useKonfigurator()
  return <PoznamkyKonfiguratora kod={kod} nazov={katalog.nazov} />
}
