/**
 * Načítanie obrazovky Cenník na serveri (stránka Správa → Cenník aj cenník vložený do nastavení konfigurátora):
 * jedna strana zoznamu podľa stavu z adresy, počty pri filtroch z celého cenníka (alebo cenníka konfigurátora),
 * šablóny sekcií, dodávatelia s rabatom, merné jednotky, prirážky konfigurátorov a pri `?polozka=` detail položky.
 * Volajú ho iba serverové komponenty (server actions overia oprávnenie).
 */
import { dnesnyDatum } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import {
  detailPolozkyCennika,
  nastaveniaKonfiguratorov,
  zoznamCennika,
  zoznamDodavatelov,
  zoznamMernychJednotiek,
  zoznamSablonSekcii,
} from '@/lib/sprava/akcie'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import type { KontextCennika } from './kontext'
import type { ObrazovkaCennikaProps } from './ObrazovkaCennika'
import { filterZoStavu, poctyFiltrov, poctySkupinStrany, type StavCennika } from './stav'

type Chyba = { ok: false; dovod: string; sprava: string }

/** Celý cenník (aj archivovaný; voliteľne iba konfigurátora) na počty pri filtroch – ostáva na serveri. */
async function celyCennik(modul?: string): Promise<{ ok: true; polozky: PolozkaCennika[] } | Chyba> {
  const polozky: PolozkaCennika[] = []
  for (let strana = 1; ; strana++) {
    const v = await zoznamCennika({ ...(modul ? { modul } : {}), archivovane: 'vsetky', strana, naStranu: 500 })
    if (!v.ok) return v
    polozky.push(...v.polozky)
    if (strana >= v.pocetStran) return { ok: true, polozky }
  }
}

export type DataObrazovkyCennika = Omit<ObrazovkaCennikaProps, 'vlozeny'>

/**
 * Dáta obrazovky Cenník pre stav z adresy. `modul` = cenník jedného konfigurátora (počty iba z neho). Admin dostane
 * aj prirážky konfigurátorov zo Správy (náhľad predaja v novej položke).
 */
export async function nacitajObrazovkuCennika(stav: StavCennika, upravy: boolean, moznosti: { modul?: string } = {}): Promise<{ ok: true; data: DataObrazovkyCennika } | Chyba> {
  const [strana, cely, sablony, dodavatelia, jednotky, nastavenia, detail] = await Promise.all([
    zoznamCennika(filterZoStavu(stav)),
    celyCennik(moznosti.modul),
    zoznamSablonSekcii(),
    zoznamDodavatelov(),
    zoznamMernychJednotiek(),
    upravy ? nastaveniaKonfiguratorov() : Promise.resolve(null),
    stav.polozka && stav.polozka !== 'nova' ? detailPolozkyCennika(stav.polozka) : Promise.resolve(null),
  ])
  for (const v of [strana, cely, sablony, dodavatelia, jednotky]) if (!v.ok) return v
  if (!strana.ok || !cely.ok || !sablony.ok || !dodavatelia.ok || !jednotky.ok) return { ok: false, dovod: 'chyba', sprava: 'Cenník sa nepodarilo načítať.' }

  const pocty = poctyFiltrov(cely.polozky, stav)
  const prirazky: Record<string, Cislo> = {}
  for (const p of cely.polozky) if (p.modulKod) prirazky[p.modulKod] ??= p.prirazka
  if (nastavenia?.ok) for (const m of nastavenia.moduly) prirazky[m.kod] = m.efektivnaPrirazka
  const kontext: KontextCennika = {
    sablony: sablony.sablony.map(({ id, modulKod, nazov, poradie, aktivna }) => ({ id, modulKod, nazov, poradie, aktivna })),
    dodavatelia: dodavatelia.dodavatelia.map((d) => ({ id: d.id, nazov: d.nazov, aktivny: d.aktivny, rabat: d.predvolenyRabat })),
    jednotky: jednotky.jednotky.map((j) => ({ znacka: j.znacka, nazov: j.nazov, aktivna: j.aktivna })),
    vazby: [...new Set(cely.polozky.flatMap((p) => (p.predvolenaVazba ? [p.predvolenaVazba] : [])))].sort(),
    prirazky,
    dnes: dnesnyDatum(),
  }
  const aktivne = cely.polozky.filter((p) => p.aktivna)
  return {
    ok: true,
    data: {
      stav,
      strana,
      pocty: { ...pocty, skupiny: poctySkupinStrany(pocty.skupiny, strana.polozky) },
      kontext,
      suhrn: { aktivne: aktivne.length, bezCeny: aktivne.filter((p) => p.rezim === 'bezCeny').length },
      upravy,
      detail: detail?.ok ? detail.polozka : null,
    },
  }
}
