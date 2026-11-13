import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { nacitajObrazovkuCennika } from '@/components/sprava/cennik/nacitanie'
import { stavZAdresy } from '@/components/sprava/cennik/stav'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { NastaveniaKonfiguratora } from '@/components/sprava/konfiguratory/NastaveniaKonfiguratora'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { modulPodlaKodu } from '@/lib/moduly'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { cennikModulu, detailKonfiguratora, zostavyKonfiguratora, zoznamSablonSekcii } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('konfiguratory')

export async function generateMetadata({ params }: PageProps<'/sprava/konfiguratory/[kod]'>): Promise<Metadata> {
  const modul = modulPodlaKodu((await params).kod)
  return { title: modul ? `${modul.nazov} · ${OBRAZOVKA.nazov}` : OBRAZOVKA.nazov }
}

/**
 * Správa · Konfigurátory · jeden konfigurátor (KONCEPT-2 §7.2, iba Admin): základ, ceny, kroky, položky a ceny (ten
 * istý cenník ako Správa → Cenník, filter v adrese bez `modul`), zostavy a predvolené texty novej zákazky. Neznámy
 * kód → 404.
 */
export default async function NastaveniaKonfiguratoraStranka({ params, searchParams }: PageProps<'/sprava/konfiguratory/[kod]'>) {
  const [{ kod }, adresa] = await Promise.all([params, searchParams])
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('konfiguratory', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  // cenník tohto konfigurátora: stav z adresy, konfigurátor z trasy
  const stav = stavZAdresy({ ...adresa, modul: modul.kod })
  const [detail, sablony, cennik, zostavy, cennikZostav] = await Promise.all([
    detailKonfiguratora(modul.kod),
    zoznamSablonSekcii(modul.kod),
    nacitajObrazovkuCennika(stav, true, { modul: modul.kod }),
    zostavyKonfiguratora(modul.kod),
    cennikModulu(modul.kod),
  ])
  for (const v of [detail, sablony, cennik, zostavy, cennikZostav]) {
    if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={modul.nazov} sprava={v.sprava} />
  }
  if (!detail.ok || !sablony.ok || !cennik.ok || !zostavy.ok || !cennikZostav.ok) return null
  return (
    <NastaveniaKonfiguratora
      key={modul.kod}
      detail={detail.detail}
      sablony={sablony.sablony}
      cennik={cennik.data}
      zostavy={{ zostavy: zostavy.zostavy, bezneVymery: zostavy.bezneVymery, cennik: cennikZostav.sekcie.flatMap((s) => s.polozky) }}
    />
  )
}
