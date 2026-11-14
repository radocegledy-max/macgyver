import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { Ciselniky } from '@/components/sprava/ciselniky/Ciselniky'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { MODULY, modulPodlaKodu } from '@/lib/moduly'
import { obrazovkaSpravy, smieVidietSpravu, trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { zoznamMernychJednotiek } from '@/lib/sprava/akcie'
import { sablonaMiestnostiSpravy, vypocetMiestnosti } from '@/lib/sprava/akcie-miestnosti'

const OBRAZOVKA = obrazovkaSpravy('ciselniky')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/**
 * Správa · Jednotky a miestnosti (Koncept 3 §4.7, doterajšie Číselníky): merné jednotky, šablóna miestností so
 * značkami na výber a výpočet plôch (docs/KONFIGURATOR-DYNAMICKY.md §7.3). Kroky konfigurátorov spravuje nastavenie
 * konfigurátora. Admin zapisuje, Rozpočtár číta; všetko je malé a načíta sa naraz. Stará adresa sekcií (`?ciselnik=sekcie&konfigurator=<kód>`) presmeruje Admina na kroky konfigurátora.
 */
export default async function CiselnikyStranka({ searchParams }: PageProps<'/sprava/ciselniky'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('ciselniky', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const adresa = await searchParams
  if (adresa.ciselnik === 'sekcie' && smieVidietSpravu('konfiguratory', pouzivatel.rola)) {
    const kod = typeof adresa.konfigurator === 'string' ? adresa.konfigurator : ''
    redirect(`${trasaKonfiguratora((modulPodlaKodu(kod) ?? MODULY[0]!).kod)}?zalozka=kroky`)
  }
  const [jednotky, miestnosti, vypocet] = await Promise.all([zoznamMernychJednotiek(), sablonaMiestnostiSpravy(), vypocetMiestnosti()])
  for (const v of [jednotky, miestnosti, vypocet]) {
    if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  }
  if (!jednotky.ok || !miestnosti.ok || !vypocet.ok) return null
  return (
    <Ciselniky
      jednotky={jednotky.jednotky}
      miestnosti={miestnosti.miestnosti}
      znacky={miestnosti.znacky}
      vypocet={vypocet.vypocet}
      upravy={pouzivatel.rola === 'admin'}
    />
  )
}
