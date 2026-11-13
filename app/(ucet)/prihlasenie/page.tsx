import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FormularPrihlasenia } from '@/components/ucet/FormularPrihlasenia'
import { bezpecnyNavrat, CESTA_ZMENY_HESLA } from '@/lib/auth/cesty'
import { ziskajPouzivatela } from '@/lib/auth/straz'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Prihlásenie' }

/** Prihlásenie v úzkom stĺpci (`RamUctu` v layoute); nadpis a vetu kreslí formulár – menia sa pri kroku 2FA. */
export default async function StrankaPrihlasenia({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { spat } = await searchParams
  const navrat = bezpecnyNavrat(typeof spat === 'string' ? spat : null)
  const pouzivatel = await ziskajPouzivatela()
  // domov po prihlásení sú Zákazky (Koncept 3 §4.1); iná stránka, z ktorej prišiel, má prednosť
  if (pouzivatel) redirect(pouzivatel.musiZmenitHeslo ? CESTA_ZMENY_HESLA : navrat === '/' ? TRASY.zakazky : navrat)

  return <FormularPrihlasenia spat={navrat} />
}
