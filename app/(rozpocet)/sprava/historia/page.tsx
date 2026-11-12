import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { HistoriaZmien, type VybranyFilter } from '@/components/sprava/historia/HistoriaZmien'
import { druhZmeny } from '@/components/sprava/historia/popisy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { modulPodlaKodu } from '@/lib/moduly'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { filtreHistorie, historiaZmien, zoznamCennika, zoznamDodavatelov, zoznamSablonMiestnosti, zoznamSablonSekcii } from '@/lib/sprava/akcie'
import type { ZaznamHistorie } from '@/lib/sprava/typy'

const OBRAZOVKA = obrazovkaSpravy('historia')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

const NA_STRANU = 50
/** cenník sa na mená položiek načíta po 500 – najviac toľko strán */
const MAX_STRAN_CENNIKA = 10

type Parametre = Record<string, string | string[] | undefined>
const prvy = (x: string | string[] | undefined) => (Array.isArray(x) ? x[0] : x) ?? ''
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const RE_DATUM = /^\d{4}-\d{2}-\d{2}$/

/** Filter z adresy – neplatné hodnoty sa ignorujú (stránka sa nerozbije ručne upravenou adresou). */
function vybranyFilter(p: Parametre): VybranyFilter {
  const zakazka = prvy(p.zakazka)
  const od = prvy(p.od)
  const doDna = prvy(p.do)
  const druh = prvy(p.druh)
  return {
    zakazka: RE_UUID.test(zakazka) ? zakazka : '',
    kto: prvy(p.kto).slice(0, 100),
    druh: druhZmeny(druh) ? druh : '',
    od: RE_DATUM.test(od) ? od : '',
    do: RE_DATUM.test(doDna) ? doDna : '',
  }
}

/**
 * Mená entít na tejto strane, ktoré záznam AuditLogu nemá (dodávateľ, sekcia konfigurátora, miestnosť, položka
 * cenníka) – `entita:id` → názov. Načítajú sa iba zoznamy, ktoré strana potrebuje.
 */
async function menaEntit(zaznamy: readonly ZaznamHistorie[]): Promise<Record<string, string>> {
  const treba = (entita: string) => zaznamy.some((z) => z.entita === entita || (z.pole === 'dodavatelId' && entita === 'dodavatel'))
  const mena: Record<string, string> = {}
  const [dodavatelia, sekcie, miestnosti] = await Promise.all([
    treba('dodavatel') ? zoznamDodavatelov() : null,
    treba('sablona_sekcie') ? zoznamSablonSekcii() : null,
    treba('sablona_miestnosti') ? zoznamSablonMiestnosti() : null,
  ])
  if (dodavatelia?.ok) for (const d of dodavatelia.dodavatelia) mena[`dodavatel:${d.id}`] = d.nazov
  if (sekcie?.ok) for (const s of sekcie.sablony) mena[`sablona_sekcie:${s.id}`] = `${s.nazov} · ${modulPodlaKodu(s.modulKod)?.nazov ?? s.modulKod}`
  if (miestnosti?.ok) for (const m of miestnosti.miestnosti) mena[`sablona_miestnosti:${m.id}`] = m.nazov ? `${m.kod} ${m.nazov}` : m.kod
  if (zaznamy.some((z) => z.entita === 'katalog_polozka' && z.pole !== null)) {
    for (let strana = 1; strana <= MAX_STRAN_CENNIKA; strana++) {
      const c = await zoznamCennika({ archivovane: 'vsetky', naStranu: 500, strana })
      if (!c.ok) break
      for (const p of c.polozky) mena[`katalog_polozka:${p.id}`] = p.nazov
      if (strana >= c.pocetStran) break
    }
  }
  // iba mená, ktoré strana použije (do prehliadača nejde celý cenník)
  const pouzite = new Set(zaznamy.flatMap((z) => [`${z.entita}:${z.entitaId}`, ...[z.stara, z.nova].filter((x): x is string => typeof x === 'string').map((x) => `dodavatel:${x}`)]))
  return Object.fromEntries(Object.entries(mena).filter(([k]) => pouzite.has(k)))
}

/** Správa · História zmien (Koncept 2 §4, iba Admin): AuditLog s filtrami a stránkovaním v adrese. */
export default async function HistoriaStranka({ searchParams }: { searchParams: Promise<Parametre> }) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('historia', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const parametre = await searchParams
  const vybrane = vybranyFilter(parametre)
  const strana = Math.max(1, Number.parseInt(prvy(parametre.strana), 10) || 1)
  const [zaznamy, filtre] = await Promise.all([
    historiaZmien({
      zakazkaId: vybrane.zakazka || undefined,
      ktoId: vybrane.kto || undefined,
      od: vybrane.od || undefined,
      do: vybrane.do || undefined,
      operacia: druhZmeny(vybrane.druh)?.operacia,
      strana,
      naStranu: NA_STRANU,
    }),
    filtreHistorie(),
  ])
  if (!zaznamy.ok) return zaznamy.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={zaznamy.sprava} />
  if (!filtre.ok) return <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={filtre.sprava} />
  const stranka = { polozky: zaznamy.polozky, spolu: zaznamy.spolu, strana: zaznamy.strana, naStranu: zaznamy.naStranu, pocetStran: zaznamy.pocetStran }
  const hodnoty = { operacie: filtre.operacie, entity: filtre.entity, pouzivatelia: filtre.pouzivatelia, zakazky: filtre.zakazky }
  return <HistoriaZmien strana={stranka} filtre={hodnoty} mena={await menaEntit(stranka.polozky)} vybrane={vybrane} />
}
