'use client'

import type { ReactNode } from 'react'
import { KOD_STAVBY } from '@/lib/konfigurator/stavba'
import { MiestoAsistenta } from './MiestoAsistenta'
import { RamModulu } from './RamModulu'
import { Stavba } from './Stavba'
import { StavbaProvider, useStavba } from './StavbaKontext'

export type KonfiguratorStavbyProps = {
  /** komponenty asistenta (AssistantFab, AssistantPanel) – ukážu sa iba v zobrazení Interné */
  asistent?: ReactNode
  /** náhľad pre klienta (ClientPreview) zo serverom zostaveného objektu bez nákupných cien */
  nahladPreKlienta?: ReactNode
}

/**
 * Konfigurátor „1 · Stavba – práca“ v ráme modulu: StavbaProvider obaľuje celý rám, aby stav Stavby videla hlavička
 * (tlačidlo „N položiek bez ceny ↓“ = ďalšia položka bez ceny) aj plávajúci asistent (slot `plavajuce`).
 */
export function KonfiguratorStavby({ asistent, nahladPreKlienta }: KonfiguratorStavbyProps) {
  return (
    <StavbaProvider>
      <Ram asistent={asistent} nahladPreKlienta={nahladPreKlienta} />
    </StavbaProvider>
  )
}

function Ram({ asistent, nahladPreKlienta }: KonfiguratorStavbyProps) {
  const { dalsiaBezCeny } = useStavba()
  return (
    <RamModulu kod={KOD_STAVBY} naDalsiuBezCeny={() => dalsiaBezCeny()} plavajuce={<MiestoAsistenta>{asistent}</MiestoAsistenta>}>
      <Stavba nahladPreKlienta={nahladPreKlienta} />
    </RamModulu>
  )
}
