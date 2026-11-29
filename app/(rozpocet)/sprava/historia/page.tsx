import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { HistoriaZmien, type VybranyFilter } from '@/components/sprava/historia/HistoriaZmien'
import { druhZmeny } from '@/components/sprava/historia/popisy'
import { veciKonfiguratorov } from '@/lib/agent/akcie-zvyklosti'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'
import { filtreHistorie, historiaZmien, zoznamDodavatelov } from '@/lib/sprava/akcie'
import type { ZaznamHistorie } from '@/lib/sprava/typy'

const OBRAZOVKA = obrazovkaSpravy('historia')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

const NA_STRANU = 50
/** hodnota filtra zákazky „mimo zákaziek“ (cenník, číselníky, nastavenia, používatelia) */
const MIMO_ZAKAZIEK = 'mimo'
/** hodnota filtra zákazky „zmazané zákazky“ (záznamy zákaziek, ktoré už neexistujú – fáza C k21) */
const ZMAZANE_ZAKAZKY = 'zmazane'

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
    zakazka: RE_UUID.test(zakazka) || zakazka === MIMO_ZAKAZIEK || zakazka === ZMAZANE_ZAKAZKY ? zakazka : '',
    kto: prvy(p.kto).slice(0, 100),
    druh: druhZmeny(druh) ? druh : '',
    od: RE_DATUM.test(od) ? od : '',
    do: RE_DATUM.test(doDna) ? doDna : '',
  }
}

/**
 * Mená dodávateľov v hodnotách poľa „Dodávateľ“ (stará → nová sú id) – `dodavatel:id` → názov. Názov entity riadku
 * (položka, sekcia, výmera, položka cenníka …) dodá server v `nazovEntity`.
 */
async function menaEntit(zaznamy: readonly ZaznamHistorie[]): Promise<Record<string, string>> {
  const [dodavatelia, veci] = await Promise.all([menaDodavatelov(zaznamy), veciSkriptov(zaznamy)])
  return { ...dodavatelia, ...veci }
}

async function menaDodavatelov(zaznamy: readonly ZaznamHistorie[]): Promise<Record<string, string>> {
  if (!zaznamy.some((z) => z.pole === 'dodavatelId')) return {}
  const dodavatelia = await zoznamDodavatelov()
  if (!dodavatelia.ok) return {}
  const pouzite = new Set(zaznamy.flatMap((z) => (z.pole === 'dodavatelId' ? [z.stara, z.nova] : [])).filter((x): x is string => typeof x === 'string'))
  return Object.fromEntries(dodavatelia.dodavatelia.filter((d) => pouzite.has(d.id)).map((d) => [`dodavatel:${d.id}`, d.nazov]))
}

/**
 * Veci a položky konfigurátorov pri krokoch skriptov (`veci:<kód>`, `polozky:<kód>` → id dlaždíc) – „1 prácu a 3 veci“,
 * „3 položky v Stavbe – materiál“ ako panel Agent (fáza C k20, k21).
 */
async function veciSkriptov(zaznamy: readonly ZaznamHistorie[]): Promise<Record<string, string>> {
  if (!zaznamy.some((z) => z.entita === 'agent_skript' && z.pole === 'kroky')) return {}
  const v = await veciKonfiguratorov()
  if (!v.ok) return {}
  return Object.fromEntries([
    ...Object.entries(v.veci).map(([kod, ids]) => [`veci:${kod}`, ids.join(' ')]),
    ...Object.entries(v.polozky).map(([kod, ids]) => [`polozky:${kod}`, ids.join(' ')]),
  ])
}

/** Filter operácie druhu zmeny: jedna operácia, alebo viac naraz (celý rozpočet zákazky). */
function operacieDruhu(kluc: string): { operacia?: string; operacie?: string[] } {
  const druh = druhZmeny(kluc)
  if (!druh) return {}
  return druh.operacie ? { operacie: [...druh.operacie] } : { operacia: druh.operacia }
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
      zakazkaId: RE_UUID.test(vybrane.zakazka) ? vybrane.zakazka : undefined,
      mimoZakaziek: vybrane.zakazka === MIMO_ZAKAZIEK || undefined,
      zmazaneZakazky: vybrane.zakazka === ZMAZANE_ZAKAZKY || undefined,
      ktoId: vybrane.kto || undefined,
      od: vybrane.od || undefined,
      do: vybrane.do || undefined,
      ...operacieDruhu(vybrane.druh),
      strana,
      naStranu: NA_STRANU,
    }),
    filtreHistorie(),
  ])
  if (!zaznamy.ok) return zaznamy.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={zaznamy.sprava} />
  if (!filtre.ok) return <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={filtre.sprava} />
  const stranka = { polozky: zaznamy.polozky, spolu: zaznamy.spolu, strana: zaznamy.strana, naStranu: zaznamy.naStranu, pocetStran: zaznamy.pocetStran }
  const hodnoty = { operacie: filtre.operacie, entity: filtre.entity, pouzivatelia: filtre.pouzivatelia, zakazky: filtre.zakazky, zmazaneZakazky: filtre.zmazaneZakazky }
  return <HistoriaZmien strana={stranka} filtre={hodnoty} mena={await menaEntit(stranka.polozky)} vybrane={vybrane} />
}
