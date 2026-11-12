'use client'

import { useKonfigurator } from '@/components/modul/KonfiguratorKontext'
import { AsistentProvider } from './AsistentKontext'
import { AssistantFab } from './AssistantFab'
import { AssistantPanel } from './AssistantPanel'

/**
 * Asistent a kontrola v konfigurátore modulu (slot `asistent` v `KonfiguratorModulu`, všetkých 18 modulov – R41):
 * stav (kontroly, návrhy, príkaz) ostáva pripojený počas celej práce v module, tlačidlo a panel sa ukazujú iba
 * v zobrazení Interné. Modul (kód, názov) berie z `useKonfigurator()`.
 */
export function AsistentModulu() {
  return (
    <AsistentProvider>
      <Viditelny />
    </AsistentProvider>
  )
}

function Viditelny() {
  const { zobrazenie } = useKonfigurator()
  if (zobrazenie !== 'interne') return null
  return (
    <>
      <AssistantFab />
      <AssistantPanel />
    </>
  )
}
