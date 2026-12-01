/**
 * Načítanie obrazovky Cenník na serveri (stránka Správa → Cenník aj cenník vložený do nastavení konfigurátora):
 * jedna strana zoznamu podľa stavu z adresy, počty pri filtroch z celého cenníka (alebo cenníka konfigurátora) zo servera,
 * šablóny sekcií, dodávatelia s rabatom, merné jednotky, prirážky konfigurátorov a pri `?polozka=` detail položky.
 * Volajú ho iba serverové komponenty (server actions overia oprávnenie).
 */
import { dnesnyDatum } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import {
  detailPolozkyCennika,
  dphCennika,
  nastaveniaKonfiguratorov,
  poctyCennika,
  zoznamCennika,
  zoznamDodavatelov,
  zoznamMernychJednotiek,
  zoznamSablonSekcii,
} from '@/lib/sprava/akcie'
import type { KontextCennika } from './kontext'
import type { ObrazovkaCennikaProps } from './ObrazovkaCennika'
import { filterPoctovZoStavu, filterZoStavu, poctySkupinStrany, type StavCennika } from './stav'

type Chyba = { ok: false; dovod: string; sprava: string }

export type DataObrazovkyCennika = Omit<ObrazovkaCennikaProps, 'vlozeny'>

/**
 * Dáta obrazovky Cenník pre stav z adresy. `modul` = cenník jedného konfigurátora (počty iba z neho). Admin dostane
 * aj prirážky konfigurátorov zo Správy (náhľad predaja v novej položke). Počty pri filtroch, súhrn a väzby prídu
 * jedným ľahkým dotazom (`poctyCennika`), zoznam iba jednu stranu – celý cenník sa do pamäte nenačítava.
 */
export async function nacitajObrazovkuCennika(stav: StavCennika, upravy: boolean, moznosti: { modul?: string } = {}): Promise<{ ok: true; data: DataObrazovkyCennika } | Chyba> {
  const [strana, poctyOdpoved, sablony, dodavatelia, jednotky, nastavenia, detail, dph] = await Promise.all([
    zoznamCennika(filterZoStavu(stav)),
    poctyCennika(filterPoctovZoStavu(stav), moznosti.modul ? { modul: moznosti.modul } : {}),
    zoznamSablonSekcii(),
    zoznamDodavatelov(),
    zoznamMernychJednotiek(),
    upravy ? nastaveniaKonfiguratorov() : Promise.resolve(null),
    stav.polozka && stav.polozka !== 'nova' ? detailPolozkyCennika(stav.polozka) : Promise.resolve(null),
    // k25 R1: sadzba DPH a predvolené „s DPH“ pre formulár ceny a import (iba Admin ceny zadáva)
    upravy ? dphCennika() : Promise.resolve(null),
  ])
  for (const v of [strana, poctyOdpoved, sablony, dodavatelia, jednotky]) if (!v.ok) return v
  if (!strana.ok || !poctyOdpoved.ok || !sablony.ok || !dodavatelia.ok || !jednotky.ok) return { ok: false, dovod: 'chyba', sprava: 'Cenník sa nepodarilo načítať.' }

  const { suhrn, vazby, ...pocty } = poctyOdpoved.pocty
  const prirazky: Record<string, Cislo> = {}
  for (const p of strana.polozky) if (p.modulKod) prirazky[p.modulKod] ??= p.prirazka
  if (nastavenia?.ok) for (const m of nastavenia.moduly) prirazky[m.kod] = m.efektivnaPrirazka
  const kontext: KontextCennika = {
    sablony: sablony.sablony.map(({ id, modulKod, nazov, poradie, aktivna }) => ({ id, modulKod, nazov, poradie, aktivna })),
    dodavatelia: dodavatelia.dodavatelia.map((d) => ({ id: d.id, nazov: d.nazov, aktivny: d.aktivny, rabat: d.predvolenyRabat })),
    jednotky: jednotky.jednotky.map((j) => ({ znacka: j.znacka, nazov: j.nazov, aktivna: j.aktivna })),
    vazby,
    prirazky,
    dnes: dnesnyDatum(),
    sDefiniciou: nastavenia?.ok ? nastavenia.moduly.filter((m) => m.maDefiniciu).map((m) => m.kod) : [],
    dph: dph?.ok ? dph.dph : null,
    // k25 R3 (fáza C): konfigurátory s cenou z cenníka dodávateľa ako nákupom – náhľad predaja novej položky
    cennikAkoNakup: [
      ...new Set([
        ...(nastavenia?.ok ? nastavenia.moduly.filter((m) => m.cennikAkoNakup).map((m) => m.kod) : []),
        ...strana.polozky.flatMap((p) => (p.cennikAkoNakup && p.modulKod ? [p.modulKod] : [])),
      ]),
    ],
  }
  return {
    ok: true,
    data: {
      stav,
      strana,
      pocty: { ...pocty, skupiny: poctySkupinStrany(pocty.skupiny, strana.polozky) },
      kontext,
      suhrn,
      upravy,
      detail: detail?.ok ? detail.polozka : null,
    },
  }
}
