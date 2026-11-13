'use client'

import { TerminKonfiguratora } from '@/components/ponuka/TerminKonfiguratora'
import { useKonfigurator } from './KonfiguratorKontext'

export { textDohody } from '@/components/ponuka/TerminKonfiguratora'

/**
 * DOČASNÝ obal (Koncept 3): Termín sa presunul do Textov ponuky na obrazovke Ponuka
 * (`components/ponuka/TerminKonfiguratora.tsx`). Obal drží doterajšie použitie v module (a `textDohody` pre Správu),
 * kým ho skladanie neprestane používať – potom ho zmazať a Správu napojiť na nové miesto.
 */
export function TermCard() {
  const { kod, katalog } = useKonfigurator()
  return <TerminKonfiguratora kod={kod} nazov={katalog.nazov} />
}
