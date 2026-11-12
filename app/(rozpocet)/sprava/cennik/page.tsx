import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import type { KontextCennika } from '@/components/sprava/cennik/kontext'
import { ObrazovkaCennika } from '@/components/sprava/cennik/ObrazovkaCennika'
import { filterZoStavu, poctyFiltrov, poctySkupinStrany, stavZAdresy } from '@/components/sprava/cennik/stav'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { dnesnyDatum } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import {
  detailPolozkyCennika,
  nastaveniaKonfiguratorov,
  zoznamCennika,
  zoznamDodavatelov,
  zoznamMernychJednotiek,
  zoznamSablonSekcii,
} from '@/lib/sprava/akcie'
import type { PolozkaCennika } from '@/lib/sprava/typy'

const OBRAZOVKA = obrazovkaSpravy('cennik')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

type Chyba = { ok: false; dovod: string; sprava: string }

/** Celý cenník (aj archivovaný) na počty pri filtroch – ostáva na serveri, do prehliadača idú iba čísla. */
async function celyCennik(): Promise<{ ok: true; polozky: PolozkaCennika[] } | Chyba> {
  const polozky: PolozkaCennika[] = []
  for (let strana = 1; ; strana++) {
    const v = await zoznamCennika({ archivovane: 'vsetky', strana, naStranu: 500 })
    if (!v.ok) return v
    polozky.push(...v.polozky)
    if (strana >= v.pocetStran) return { ok: true, polozky }
  }
}

/**
 * Správa · Cenník (Koncept 2 §4) – Admin zapisuje, Rozpočtár iba číta, Čitateľ „Nemáte oprávnenie“. Stav filtrov je
 * v adrese; server načíta jednu stranu zoznamu (50 položiek), počty pri filtroch z celého cenníka, šablóny sekcií,
 * dodávateľov, merné jednotky a pri `?polozka=` aj detail položky s históriou cien.
 */
export default async function CennikStranka({ searchParams }: PageProps<'/sprava/cennik'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('cennik', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const upravy = pouzivatel.rola === 'admin'
  const stav = stavZAdresy(await searchParams)
  const [strana, cely, sablony, dodavatelia, jednotky, nastavenia, detail] = await Promise.all([
    zoznamCennika(filterZoStavu(stav)),
    celyCennik(),
    zoznamSablonSekcii(),
    zoznamDodavatelov(),
    zoznamMernychJednotiek(),
    upravy ? nastaveniaKonfiguratorov() : Promise.resolve(null),
    stav.polozka && stav.polozka !== 'nova' ? detailPolozkyCennika(stav.polozka) : Promise.resolve(null),
  ])
  for (const v of [strana, cely, sablony, dodavatelia, jednotky]) {
    if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  }
  if (!strana.ok || !cely.ok || !sablony.ok || !dodavatelia.ok || !jednotky.ok) return null

  const pocty = poctyFiltrov(cely.polozky, stav)
  const prirazky: Record<string, Cislo> = {}
  for (const p of cely.polozky) if (p.modulKod) prirazky[p.modulKod] ??= p.prirazka
  if (nastavenia?.ok) for (const m of nastavenia.moduly) prirazky[m.kod] = m.efektivnaPrirazka
  const kontext: KontextCennika = {
    sablony: sablony.sablony.map(({ id, modulKod, nazov, poradie, aktivna }) => ({ id, modulKod, nazov, poradie, aktivna })),
    dodavatelia: dodavatelia.dodavatelia.map((d) => ({ id: d.id, nazov: d.nazov, aktivny: d.aktivny })),
    jednotky: jednotky.jednotky.map((j) => ({ znacka: j.znacka, nazov: j.nazov, aktivna: j.aktivna })),
    vazby: [...new Set(cely.polozky.flatMap((p) => (p.predvolenaVazba ? [p.predvolenaVazba] : [])))].sort(),
    prirazky,
    dnes: dnesnyDatum(),
  }
  const aktivne = cely.polozky.filter((p) => p.aktivna)

  return (
    <ObrazovkaCennika
      stav={stav}
      strana={strana}
      pocty={{ ...pocty, skupiny: poctySkupinStrany(pocty.skupiny, strana.polozky) }}
      kontext={kontext}
      suhrn={{ aktivne: aktivne.length, bezCeny: aktivne.filter((p) => p.rezim === 'bezCeny').length }}
      upravy={upravy}
      detail={detail?.ok ? detail.polozka : null}
    />
  )
}
