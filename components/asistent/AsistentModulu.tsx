'use client'

import { useAsistentVListe } from '@/components/ram/RamKontext'
import { AsistentProvider, useAsistent } from './AsistentKontext'
import { AssistantPanel } from './AssistantPanel'

/**
 * Asistent a kontrola v konfigurátore modulu (slot `asistent` v `KonfiguratorModulu`, všetkých 18 modulov – R41):
 * stav (kontroly, návrhy, príkaz) ostáva pripojený počas celej práce v konfigurátore (aj pri prechode krokmi
 * a do Tabuľky). Panel otvára tlačidlo „Asistent“ s počtom v hornej lište (prihlási sa `useAsistentVListe`; plávajúce
 * tlačidlo Koncept 3 zrušil). Modul (kód, názov) berie z `useKonfigurator()`.
 */
export function AsistentModulu() {
  return (
    <AsistentProvider>
      <VListe />
      <AssistantPanel />
    </AsistentProvider>
  )
}

/** Tlačidlo „Asistent“ v hornej lište (počet upozornení, otvorenie panela). */
function VListe() {
  const { pocet, otvoreny, otvor } = useAsistent()
  useAsistentVListe(pocet, otvoreny, otvor)
  return null
}
