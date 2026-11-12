'use client'

import type { ReactNode } from 'react'
import { Konfigurator } from './Konfigurator'
import { KonfiguratorProvider, useKonfigurator } from './KonfiguratorKontext'
import { MiestoAsistenta } from './MiestoAsistenta'
import { RamModulu } from './RamModulu'

export type KonfiguratorModuluProps = {
  /** kód modulu 1–18 (`stavba-praca`, `dvere` …) */
  kod: string
  /** komponenty asistenta (AssistantFab, AssistantPanel) – ukážu sa iba v zobrazení Interné */
  asistent?: ReactNode
  /** náhľad pre klienta (ClientPreview) zo serverom zostaveného objektu bez nákupných cien */
  nahladPreKlienta?: ReactNode
}

/**
 * Konfigurátor modulu v ráme (R49 – jeden pre všetkých 18 modulov, Stavba je jeho inštancia): `KonfiguratorProvider`
 * obaľuje celý rám, aby stav modulu videla hlavička (štítok stavu „N položiek bez ceny ↓“ = ďalšia položka
 * s upozornením) aj plávajúci asistent (slot `plavajuce`). `key={kod}`: iný modul = nový stav (otvorené sekcie,
 * detail, zobrazenie a asistent nepretečú z jedného modulu do druhého).
 */
export function KonfiguratorModulu({ kod, asistent, nahladPreKlienta }: KonfiguratorModuluProps) {
  return (
    <KonfiguratorProvider key={kod} kod={kod}>
      <Ram kod={kod} asistent={asistent} nahladPreKlienta={nahladPreKlienta} />
    </KonfiguratorProvider>
  )
}

function Ram({ kod, asistent, nahladPreKlienta }: KonfiguratorModuluProps) {
  const { dalsiaSUpozornenim } = useKonfigurator()
  return (
    <RamModulu kod={kod} naDalsiuSUpozornenim={() => dalsiaSUpozornenim()} plavajuce={<MiestoAsistenta>{asistent}</MiestoAsistenta>}>
      <Konfigurator nahladPreKlienta={nahladPreKlienta} />
    </RamModulu>
  )
}
