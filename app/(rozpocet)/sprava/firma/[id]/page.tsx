import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { UpravaFirmy } from '@/components/sprava/firmy/UpravaFirmy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { cislovanieFiriem, detailFirmy, zoznamFiriem } from '@/lib/data/firmy'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { nazovFirmy } from '@/lib/firmy/vstupy'
import { obrazovkaSpravy, smieVidietSpravu, trasaSpravy } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('firma')

export async function generateMetadata({ params }: PageProps<'/sprava/firma/[id]'>): Promise<Metadata> {
  const v = await detailFirmy((await params).id.toLowerCase())
  return { title: v.ok ? `${nazovFirmy(v.firma)} · ${OBRAZOVKA.nazov}` : OBRAZOVKA.nazov }
}

/**
 * Správa · Firmy a ponuka · jedna firma (kolo k9, iba Admin): úprava firmy s tichým „‹ Firmy a ponuka“ – údaje,
 * texty ponuky, logo, ukážka ponuky a stav (predvolená, deaktivácia, kópia, odstránenie). Neznáme id → 404; jediná
 * firma → `/sprava/firma` (tam je jej úprava bez zoznamu). `?nova=pridana|kopia` = tichá hláška po pridaní / kópii.
 */
export default async function FirmaStranka({ params, searchParams }: PageProps<'/sprava/firma/[id]'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('firma', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const id = (await params).id.toLowerCase()
  const [v, c, aktivny] = await Promise.all([zoznamFiriem(), cislovanieFiriem(), nacitajAktivnyRozpocetAkJe()])
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  if (!c.ok) return c.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={c.sprava} />
  const firma = v.firmy.find((f) => f.id === id)
  if (!firma) notFound()
  if (v.firmy.length === 1) redirect(trasaSpravy('firma'))
  const nova = (await searchParams).nova
  return (
    <UpravaFirmy
      firma={firma}
      pocetFiriem={v.firmy.length}
      ukazkovePdf={aktivny !== null}
      nova={nova === 'pridana' || nova === 'kopia' ? nova : null}
      cislovanie={c.cislovanie}
    />
  )
}
