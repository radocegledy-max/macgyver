import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { RozcestnikKontajner } from '@/components/hub/RozcestnikKontajner'
import { SkriptNabehu } from '@/components/hub/SkriptNabehu'
import { PodPrekrytim } from '@/components/shell/PodPrekrytim'
import { HlaskaPlanu } from '@/components/sprievodca/HlaskaPlanu'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { PrechodProvider } from '@/lib/anim/useSharedTransition'
import { pohladRozcestnika } from '@/lib/pohlady/rozcestnik'
import { smieVidietSpravu } from '@/lib/pohlady/sprava'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { zobrazenieKonfiguratorov } from '@/lib/sprava/akcie'

/**
 * Rozcestník a jeho prekrytia (R13). Tento layout ostáva pripojený pri prechodoch
 * `/` ↔ `/modul/[kod]` ↔ `/zhrnutie` – mení sa iba `children` (stránka v prekrytí, na `/` nič).
 * Rozcestník je preto pod prekrytím stále vykreslený (zdieľaný prechod dlaždica ↔ konfigurátor,
 * dlaždica má pri zatváraní platnú polohu) a pri priamom otvorení URL konfigurátora je pod ním.
 *
 * Dáta: aktívny rozpočet → engine → pohľad rozcestníka (výber konfigurátora bez peňazí, Koncept 2 §7.1); poradie,
 * skrytie a popis dlaždíc zo Správy → Konfigurátory; skratka „Nastaviť“ iba pre rolu, ktorá vidí nastavenia
 * konfigurátorov. Nad rozcestníkom je hláška „Rozpočet založený podľa plánu“ so Späť (iba hneď po založení zo
 * sprievodcu).
 */
export default async function HubLayout({ children }: { children: ReactNode }) {
  const [vstup, hlavicky, z, pouzivatel] = await Promise.all([nacitajVypocitanuZakazku(), headers(), zobrazenieKonfiguratorov(), vyzadujPouzivatela()])
  // poradie, skrytie a popis dlaždíc zo Správy → Konfigurátory (pri chybe poradie dizajnu, nič skryté, predvolené popisy)
  const zobrazenie = z.ok ? z.konfiguratory : undefined
  const nastavenia = smieVidietSpravu('konfiguratory', pouzivatel.rola)
  const cisloZakazky = vstup.aktivny.zakazka.cislo
  const pohlad = pohladRozcestnika({ ...vstup, zakazka: { ...vstup.zakazka, cislo: cisloZakazky }, zobrazenie, nastavenia })
  return (
    <PrechodProvider>
      <SkriptNabehu nonce={hlavicky.get('x-nonce') ?? undefined} />
      <PodPrekrytim>
        <HlaskaPlanu verziaId={vstup.aktivny.verzia.id} />
        <RozcestnikKontajner pohlad={pohlad} zobrazenie={zobrazenie} cisloZakazky={cisloZakazky} nastavenia={nastavenia} />
      </PodPrekrytim>
      {children}
    </PrechodProvider>
  )
}
