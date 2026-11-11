import type { ReactNode } from 'react'
import { PodPrekrytim } from '@/components/shell/PodPrekrytim'
import { Pripravuje } from '@/components/shell/Pripravuje'

/**
 * Rozcestník a jeho prekrytia (R13). Tento layout ostáva pripojený pri prechodoch
 * `/` ↔ `/modul/[kod]` ↔ `/zhrnutie` – mení sa iba `children` (stránka v prekrytí, na `/` nič).
 * Rozcestník je preto pod prekrytím stále vykreslený (zdieľaný prechod dlaždica ↔ konfigurátor,
 * dlaždica má pri zatváraní platnú polohu) a pri priamom otvorení URL konfigurátora je pod ním.
 *
 * Zástupný blok nahradí komponent rozcestníka (components/hub); šírka a odsadenie zástupného bloku
 * sú z hero sekcie (Main:70).
 */
export default function HubLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PodPrekrytim>
        <main data-rz="hub" className="mx-auto max-w-[1400px] px-4 pb-16 pt-4 md:px-6 xl:px-10 xl:pt-6">
          {/* dizajn rozcestníka nemá h1 – nadpis stránky pre čítačky */}
          <h1 className="sr-only">Rozcestník</h1>
          <Pripravuje />
        </main>
      </PodPrekrytim>
      {children}
    </>
  )
}
