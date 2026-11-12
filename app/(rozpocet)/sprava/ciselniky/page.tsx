import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { Ciselniky } from '@/components/sprava/ciselniky/Ciselniky'
import { DRUHY_CISELNIKOV, type DruhCiselnika } from '@/components/sprava/ciselniky/druhy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { MODULY, modulPodlaKodu } from '@/lib/moduly'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { zoznamMernychJednotiek, zoznamSablonMiestnosti, zoznamSablonSekcii } from '@/lib/sprava/akcie'

const OBRAZOVKA = obrazovkaSpravy('ciselniky')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

const prvy = (x: string | string[] | undefined) => (Array.isArray(x) ? x[0] : x)

/**
 * Správa · Číselníky (Koncept 2 §4): merné jednotky, sekcie konfigurátorov (šablóna pre každý z 18 modulov) a
 * miestnosti. Admin zapisuje, Rozpočtár číta. Zvolený číselník a konfigurátor sú v adrese
 * (`?ciselnik=sekcie&konfigurator=stavba-praca`); všetky tri zoznamy sú malé a načítajú sa naraz.
 */
export default async function CiselnikyStranka({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('ciselniky', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const parametre = await searchParams
  const [jednotky, sablony, miestnosti] = await Promise.all([zoznamMernychJednotiek(), zoznamSablonSekcii(), zoznamSablonMiestnosti()])
  for (const v of [jednotky, sablony, miestnosti]) {
    if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  }
  if (!jednotky.ok || !sablony.ok || !miestnosti.ok) return null
  const druh = prvy(parametre.ciselnik)
  const modul = modulPodlaKodu(prvy(parametre.konfigurator) ?? '') ?? MODULY[0]!
  return (
    <Ciselniky
      jednotky={jednotky.jednotky}
      sablony={sablony.sablony}
      miestnosti={miestnosti.miestnosti}
      druh={DRUHY_CISELNIKOV.includes(druh as DruhCiselnika) ? (druh as DruhCiselnika) : 'jednotky'}
      modulKod={modul.kod}
      upravy={pouzivatel.rola === 'admin'}
    />
  )
}
