'use client'

import type { ReactNode } from 'react'
import type { Pohlad } from '@/lib/konfigurator/vyber'
import { Konfigurator } from './Konfigurator'
import { KonfiguratorProvider, useKonfigurator } from './KonfiguratorKontext'
import { MiestoAsistenta } from './MiestoAsistenta'
import { RamModulu } from './RamModulu'
import { ListaHore } from './Konfigurator'
import { DataVyberuProvider, type DataVyberu } from './vyber/DataVyberu'

export type KonfiguratorModuluProps = {
  /** kód modulu 1–18 (`stavba-praca`, `dvere` …) */
  kod: string
  /** pohľad z adresy (`?pohlad=`); predvolene Konfigurátor */
  pohlad?: Pohlad
  /** cenník modulu a oprávnenia pre pohľad Konfigurátor (zo servera) */
  vyber?: DataVyberu
  /** komponenty asistenta (AssistantFab, AssistantPanel) – ukážu sa iba v internom pohľade (Konfigurátor, Tabuľka) */
  asistent?: ReactNode
  /** náhľad pre klienta (ClientPreview) zo serverom zostaveného objektu bez nákupných cien */
  nahladPreKlienta?: ReactNode
}

/**
 * Konfigurátor modulu v ráme (R49 – jeden pre všetkých 18 modulov, Stavba je jeho inštancia): `KonfiguratorProvider`
 * obaľuje celý rám, aby stav modulu videla hlavička (štítok stavu „N položiek bez ceny ↓“ = ďalšia položka
 * s upozornením) aj plávajúci asistent (slot `plavajuce`). `key={kod}`: iný modul = nový stav (pohľad, krok, otvorené
 * sekcie, detail a asistent nepretečú z jedného modulu do druhého).
 */
export function KonfiguratorModulu({ kod, pohlad, vyber, asistent, nahladPreKlienta }: KonfiguratorModuluProps) {
  return (
    <DataVyberuProvider data={vyber}>
      <KonfiguratorProvider key={kod} kod={kod} pohlad={pohlad}>
        <Ram kod={kod} asistent={asistent} nahladPreKlienta={nahladPreKlienta} />
      </KonfiguratorProvider>
    </DataVyberuProvider>
  )
}

function Ram({ kod, asistent, nahladPreKlienta }: Pick<KonfiguratorModuluProps, 'kod' | 'asistent' | 'nahladPreKlienta'>) {
  const { dalsiaSUpozornenim } = useKonfigurator()
  return (
    <RamModulu
      kod={kod}
      naDalsiuSUpozornenim={() => dalsiaSUpozornenim()}
      plavajuce={<MiestoAsistenta>{asistent}</MiestoAsistenta>}
      vpravoHore={<ListaHore />}
    >
      <Konfigurator nahladPreKlienta={nahladPreKlienta} />
    </RamModulu>
  )
}
