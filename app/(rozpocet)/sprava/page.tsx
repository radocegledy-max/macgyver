import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { prvaObrazovkaSpravy, trasaSpravy } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Správa' }

/**
 * Správa – úvod (Koncept 3 §4.7): rozcestník kariet zanikol, Správa sa otvára rovno na prvej obrazovke menu, ktorú
 * rola vidí (Položky a ceny). Rola bez obrazoviek (Len na čítanie) dostane „Nemáte oprávnenie“.
 */
export default async function SpravaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const prva = prvaObrazovkaSpravy(pouzivatel.rola)
  if (!prva) return <BezOpravnenia nazov="Správa" />
  redirect(trasaSpravy(prva))
}
