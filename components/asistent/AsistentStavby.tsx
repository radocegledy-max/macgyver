'use client'

import { useStavba } from '@/components/modul/StavbaKontext'
import { AsistentProvider } from './AsistentKontext'
import { AssistantFab } from './AssistantFab'
import { AssistantPanel } from './AssistantPanel'

/**
 * Asistent a kontrola v konfigurátore Stavba (slot `asistent` v `KonfiguratorStavby`): stav (kontroly, návrhy,
 * príkaz) ostáva pripojený počas celej práce v Stavbe, tlačidlo a panel sa ukazujú iba v zobrazení Interné.
 */
export function AsistentStavby() {
  return (
    <AsistentProvider>
      <Viditelny />
    </AsistentProvider>
  )
}

function Viditelny() {
  const { zobrazenie } = useStavba()
  if (zobrazenie !== 'interne') return null
  return (
    <>
      <AssistantFab />
      <AssistantPanel />
    </>
  )
}
