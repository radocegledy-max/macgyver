'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { KonfiguratorProvider, useKonfigurator } from './KonfiguratorKontext'
import { Skladanie, VypnutyKonfigurator } from './Skladanie'
import { TabulkaKonfiguratora } from './TabulkaKonfiguratora'
import { DataVyberuProvider, type DataVyberu } from './vyber/DataVyberu'
import { DialogPrirazky } from './vyber/SpodnaListaSkladania'

export type KonfiguratorModuluProps = {
  /** kód modulu 1–18 (`stavba-praca`, `dvere` …) */
  kod: string
  /** cenník modulu, zostavy a oprávnenia (zo servera; Čitateľ cenník ani zostavy nedostane) */
  vyber?: DataVyberu
  /** asistent obrazovky (`AsistentModulu` – tlačidlo v prvom riadku obsahu a panel) */
  asistent?: ReactNode
}

const bezOdberu = () => () => {}

/**
 * Krok 3 Skladanie pre konfigurátor `kod` (R49 – jeden pre všetkých 18 modulov): cenník a oprávnenia zo servera,
 * stav konfigurátora (krok a pohľad v adrese, interné údaje, skoky) a obrazovka – Skladanie krok za krokom,
 * Tabuľka (`?pohlad=tabulka`) alebo veta pri vypnutom konfigurátore. `key={kod}`: iný modul = nový stav (krok,
 * dialógy a asistent nepretečú z jedného konfigurátora do druhého).
 */
export function KonfiguratorModulu({ kod, vyber, asistent }: KonfiguratorModuluProps) {
  return (
    <DataVyberuProvider data={vyber}>
      <KonfiguratorProvider key={kod} kod={kod}>
        <Obrazovka asistent={asistent} />
      </KonfiguratorProvider>
    </DataVyberuProvider>
  )
}

/**
 * Koreň obrazovky (`data-rz="konfigurator"`, `data-pohlad`, `data-krok`, `data-pripravene` po hydratácii – testy
 * naň čakajú): stĺpec, ktorý vyplní okno, aby spodná lišta stála dole. Dialógy a oznámenia pre čítačky sú v ňom.
 */
function Obrazovka({ asistent }: { asistent?: ReactNode }) {
  const { kod, pohlad, index, korenRef } = useKonfigurator()
  const zapnuty = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.zapnuty)
  const maVysledok = useVysledok((v) => v.moduly[kod] !== undefined)
  const pripravene = useSyncExternalStore(bezOdberu, () => true, () => false)
  if (zapnuty === undefined || !maVysledok) return null
  return (
    <div
      ref={korenRef}
      data-rz="konfigurator"
      data-modul={kod}
      data-pohlad={zapnuty ? pohlad : 'vypnuty'}
      data-krok={index + 1}
      data-pripravene={pripravene || undefined}
      className="flex flex-1 flex-col"
    >
      {!zapnuty ? (
        <VypnutyKonfigurator />
      ) : (
        <>
          {pohlad === 'tabulka' ? <TabulkaKonfiguratora /> : <Skladanie />}
          {asistent}
          <DialogPrirazky />
        </>
      )}
    </div>
  )
}
