'use client'

import { useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { UlozitDoSpravy } from '@/components/sprava/konfiguratory/definicia/UlozitDoSpravy'
import { TichyBlok } from '@/components/ui/TichyBlok'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { podobaKonfiguratora } from '@/lib/konfigurator/dynamicky/podoba'
import { krokyDefinicie } from '@/lib/konfigurator/dynamicky/pohlad'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { SkladanieDynamicke } from './dynamicky/SkladanieDynamicke'
import type { DataDynamicka } from './dynamicky/KontextDynamicky'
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
  /**
   * dynamický konfigurátor (docs/KONFIGURATOR-DYNAMICKY.md §6.1): modul má voľby alebo aktívnu definíciu – nové
   * ovládanie aj s pôvodnými položkami; null / vynechané = dnešné skladanie z cenníka
   */
  dynamicky?: DataDynamicka | null
}

const bezOdberu = () => () => {}

/**
 * Krok 3 Skladanie pre konfigurátor `kod` (R49 – jeden pre všetkých 18 modulov): cenník a oprávnenia zo servera,
 * stav konfigurátora (krok a pohľad v adrese, interné údaje, skoky) a obrazovka – dynamický konfigurátor (modul
 * s definíciou, kroky z definície), Skladanie krok za krokom, Tabuľka (`?pohlad=tabulka`) alebo veta pri vypnutom
 * konfigurátore. `key={kod}`: iný modul = nový stav (krok, dialógy a asistent nepretečú z jedného konfigurátora do
 * druhého).
 */
export function KonfiguratorModulu({ kod, vyber, asistent, dynamicky = null }: KonfiguratorModuluProps) {
  // definícia modulu z rámu (definície zákazky idú na klienta jedinou cestou – layout); podoba podľa volieb (kolo k24 b-B3 –
  // konfigurátor bez obsahu z dlaždíc v upraviteľnej verzii = najnovšia aktívna, aj hneď po „Začať odznova“)
  const { definicie, aktivne } = useKonfiguratoryZakazky()
  const konfig = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.konfig ?? null)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const definicia = dynamicky ? (definicie[podobaKonfiguratora(konfig, dynamicky.konfigurator.definiciaId, aktivne[kod], upravy, definicie)] ?? null) : null
  const kroky = useMemo(() => (definicia ? krokyDefinicie(definicia) : undefined), [definicia])
  return (
    <DataVyberuProvider data={vyber}>
      <KonfiguratorProvider key={kod} kod={kod} kroky={kroky}>
        <Obrazovka asistent={asistent} dynamicky={dynamicky} definicia={definicia} />
      </KonfiguratorProvider>
    </DataVyberuProvider>
  )
}

/**
 * „Uložiť do Správy“ v editore výskytu (§7.4) – `DynamickyProvider` ho ukáže iba Adminovi. Kľúč = čo sa uloží: iná
 * hodnota alebo iný variant na tom istom mieste ponúkne uloženie znova (inak by ostal oznam „Uložené…“ z predošlej).
 */
const ulozitDoSpravy = (vstup: VstupUlozeniaDoSpravy) => <UlozitDoSpravy key={JSON.stringify(vstup)} vstup={vstup} />

/**
 * Koreň obrazovky (`data-rz="konfigurator"`, `data-pohlad`, `data-krok`, `data-pripravene` po hydratácii – testy
 * naň čakajú; `data-ovladanie="dynamicke"` pri module s definíciou): stĺpec, ktorý vyplní okno, aby spodná lišta stála
 * dole. Dialógy a oznámenia pre čítačky sú v ňom.
 */
function Obrazovka({ asistent, dynamicky, definicia }: { asistent?: ReactNode; dynamicky: DataDynamicka | null; definicia: DefiniciaKonfiguratora | null }) {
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
      data-ovladanie={dynamicky ? 'dynamicke' : undefined}
      data-pripravene={pripravene || undefined}
      className="flex flex-1 flex-col"
    >
      {!zapnuty ? (
        <VypnutyKonfigurator />
      ) : (
        <>
          {pohlad === 'tabulka' ? (
            <TabulkaKonfiguratora />
          ) : dynamicky && definicia ? (
            <SkladanieDynamicke data={dynamicky} definicia={definicia} ulozitDoSpravy={ulozitDoSpravy} />
          ) : dynamicky ? (
            <TichyBlok as="p" className="m-5 font-medium text-ink-2" data-rz="chyba-definicie">
              Konfigurátor má novšiu podobu – načítajte stránku znova.
            </TichyBlok>
          ) : (
            <Skladanie />
          )}
          {asistent}
          <DialogPrirazky />
        </>
      )}
    </div>
  )
}
