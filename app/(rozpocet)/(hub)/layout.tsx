import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { RozcestnikKontajner } from '@/components/hub/RozcestnikKontajner'
import { SkriptNabehu } from '@/components/hub/SkriptNabehu'
import { PodPrekrytim } from '@/components/shell/PodPrekrytim'
import { HlaskaPlanu } from '@/components/sprievodca/HlaskaPlanu'
import { PrechodProvider } from '@/lib/anim/useSharedTransition'
import { pohladRozcestnika } from '@/lib/pohlady/rozcestnik'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

/**
 * Rozcestník a jeho prekrytia (R13). Tento layout ostáva pripojený pri prechodoch
 * `/` ↔ `/modul/[kod]` ↔ `/zhrnutie` – mení sa iba `children` (stránka v prekrytí, na `/` nič).
 * Rozcestník je preto pod prekrytím stále vykreslený (zdieľaný prechod dlaždica ↔ konfigurátor,
 * dlaždica má pri zatváraní platnú polohu) a pri priamom otvorení URL konfigurátora je pod ním.
 *
 * Dáta: aktívny rozpočet → engine → pohľad rozcestníka (všetko z enginu, nič natvrdo).
 * Nad rozcestníkom je hláška „Rozpočet založený podľa plánu“ so Späť (iba hneď po založení zo sprievodcu).
 */
export default async function HubLayout({ children }: { children: ReactNode }) {
  const [vstup, hlavicky] = await Promise.all([nacitajVypocitanuZakazku(), headers()])
  const pohlad = pohladRozcestnika(vstup)
  return (
    <PrechodProvider>
      <SkriptNabehu nonce={hlavicky.get('x-nonce') ?? undefined} />
      <PodPrekrytim>
        <HlaskaPlanu verziaId={vstup.aktivny.verzia.id} />
        <RozcestnikKontajner pohlad={pohlad} />
      </PodPrekrytim>
      {children}
    </PrechodProvider>
  )
}
