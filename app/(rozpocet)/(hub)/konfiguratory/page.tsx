import type { Metadata } from 'next'
import { HlaskaPlanu } from '@/components/sprievodca/HlaskaPlanu'
import { VyberKonfiguratorov } from '@/components/vyber-konfiguratorov/VyberKonfiguratorov'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { zobrazenieKonfiguratorov } from '@/lib/sprava/akcie'

export const metadata: Metadata = { title: 'Konfigurátory' }

/**
 * Krok 1 zákazky (`/`) – Konfigurátory (Koncept 3 §4.2): „Čo sa bude v tejto zákazke robiť?“, výber konfigurátorov
 * dlaždicami. Výber aj počty položiek berie obrazovka z obchodu rozpočtu (layout); server dodá poradie a skrytie
 * dlaždíc zo Správy → Konfigurátory a overí aktívnu zákazku (bez nej presmeruje na /zakazky). Nad obsahom hláška
 * „Rozpočet založený podľa plánu“ so Späť (iba hneď po založení zo sprievodcu).
 */
export default async function KonfiguratoryStranka() {
  const [vstup, z] = await Promise.all([nacitajVypocitanuZakazku(), zobrazenieKonfiguratorov()])
  // pri chybe čítania Správy poradie dizajnu a nič skryté
  return (
    <>
      <HlaskaPlanu verziaId={vstup.aktivny.verzia.id} />
      <VyberKonfiguratorov zobrazenie={z.ok ? z.konfiguratory : undefined} />
    </>
  )
}
