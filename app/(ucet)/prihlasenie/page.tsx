import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FormularPrihlasenia } from '@/components/ucet/FormularPrihlasenia'
import { PrihlasenyVNovejKarte } from '@/components/ucet/PrihlasenyVNovejKarte'
import { adresaZmenyHesla, parametrePrihlasenia } from '@/lib/auth/cesty'
import { ziskajPouzivatela } from '@/lib/auth/straz'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Prihlásenie' }

/**
 * Prihlásenie v úzkom stĺpci (`RamUctu` v layoute); nadpis a vetu kreslí formulár – menia sa pri kroku 2FA.
 *
 * Kolo k24 a-A3: `?dovod=koniec` = prihlásenie skončilo (veta „Prihlásenie skončilo – prihláste sa znova.“), `email` =
 * predvyplnený e-mail, `karta=nova` = prihlásenie otvorila pôvodná karta s neuloženými zmenami – po prihlásení (aj keď
 * je človek už prihlásený) veta „Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.“ namiesto presmerovania.
 */
export default async function StrankaPrihlasenia({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const p = parametrePrihlasenia(await searchParams)
  const pouzivatel = await ziskajPouzivatela()
  if (pouzivatel?.musiZmenitHeslo) redirect(adresaZmenyHesla(p.spat, { novaKarta: p.novaKarta }))
  if (pouzivatel && p.novaKarta) return <PrihlasenyVNovejKarte />
  // domov po prihlásení sú Zákazky (Koncept 3 §4.1); iná stránka, z ktorej prišiel, má prednosť
  if (pouzivatel) redirect(p.spat === '/' ? TRASY.zakazky : p.spat)

  return <FormularPrihlasenia spat={p.spat} koniec={p.koniec} novaKarta={p.novaKarta} email={p.email} />
}
