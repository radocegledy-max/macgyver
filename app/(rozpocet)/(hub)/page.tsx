import type { Metadata } from 'next'
import { RozcestnikKontajner } from '@/components/hub/RozcestnikKontajner'
import { HlaskaPlanu } from '@/components/sprievodca/HlaskaPlanu'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { pohladRozcestnika } from '@/lib/pohlady/rozcestnik'
import { smieVidietSpravu } from '@/lib/pohlady/sprava'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { zobrazenieKonfiguratorov } from '@/lib/sprava/akcie'

export const metadata: Metadata = { title: 'Konfigurátory' }

/**
 * Krok 1 zákazky (`/`) – DOČASNE ešte starý rozcestník (výber konfigurátora) bez 3D makety a nábehu; obrazovku
 * „Čo sa bude v tejto zákazke robiť?“ (Koncept 3 §4.2) postaví ďalšia fáza.
 *
 * Dáta: aktívny rozpočet → engine → pohľad rozcestníka; poradie, skrytie a popis dlaždíc zo Správy → Konfigurátory;
 * skratka „Nastaviť“ iba pre rolu, ktorá vidí nastavenia konfigurátorov. Nad ním hláška „Rozpočet založený podľa
 * plánu“ so Späť (iba hneď po založení zo sprievodcu). Bez aktívnej zákazky presmeruje na /zakazky.
 */
export default async function RozcestnikStranka() {
  const [vstup, z, pouzivatel] = await Promise.all([nacitajVypocitanuZakazku(), zobrazenieKonfiguratorov(), vyzadujPouzivatela()])
  // poradie, skrytie a popis dlaždíc zo Správy → Konfigurátory (pri chybe poradie dizajnu, nič skryté, predvolené popisy)
  const zobrazenie = z.ok ? z.konfiguratory : undefined
  const nastavenia = smieVidietSpravu('konfiguratory', pouzivatel.rola)
  const cisloZakazky = vstup.aktivny.zakazka.cislo
  const pohlad = pohladRozcestnika({ ...vstup, zakazka: { ...vstup.zakazka, cislo: cisloZakazky }, zobrazenie, nastavenia })
  return (
    <>
      <HlaskaPlanu verziaId={vstup.aktivny.verzia.id} />
      <RozcestnikKontajner pohlad={pohlad} zobrazenie={zobrazenie} cisloZakazky={cisloZakazky} nastavenia={nastavenia} />
    </>
  )
}
