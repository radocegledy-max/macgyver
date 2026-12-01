/**
 * Podklady na spustenie skriptu na serveri (docs/AGENT.md §3, §6): cenníky konfigurátorov, zostavy, archivované
 * položky, ceny definícií dynamických konfigurátorov a bežné výmery – všetko, čo potrebuje čistá funkcia
 * `spustiSkript`. Čítanie v jednej transakcii volajúceho.
 */
import { and, eq, inArray } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogPolozka } from '@/lib/db/schema'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { podobaKonfiguratora } from '@/lib/konfigurator/dynamicky/podoba'
import type { KrokSkriptu } from '@/lib/agent/kroky'
import type { CennikKonfiguratora, KontextSpustenia } from '@/lib/agent/spustenie'
import type { Zostava } from '@/lib/sprava/typy'
import { cenyKatalogovDb } from '../jadro/definicie'
import { cennikModuluDb } from '../sprava/cennik'
import { bezneVymeryDb, detailZostavyDb } from '../sprava/zostavy'

/** Cenník konfigurátora pre skript (aktívne položky v sekciách a podľa id). */
export async function cennikKonfiguratoraDb(tx: DbAleboTransakcia, modulKod: string, prirazka?: string): Promise<CennikKonfiguratora> {
  const c = await cennikModuluDb(tx, modulKod, prirazka ? { prirazka } : {})
  return { sekcie: c.sekcie, podlaId: new Map(c.sekcie.flatMap((s) => s.polozky).map((p) => [p.id, p])) }
}

/**
 * Kontext spustenia skriptu nad rozpočtom. `definicie` a `aktivneDefinicie` dodá volajúci (načítaný aktívny rozpočet
 * ich má); ceny definícií sa načítajú iba pre konfigurátory s rýchlym štartom.
 */
export async function kontextSpusteniaDb(
  tx: DbAleboTransakcia,
  r: Rozpocet,
  kroky: readonly KrokSkriptu[],
  d: { definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>>; aktivneDefinicie: Readonly<Record<string, Uuid>>; noveId: () => string },
): Promise<KontextSpustenia> {
  const sPolozkami = [...new Set(kroky.flatMap((k) => (k.druh === 'zostava' || k.druh === 'polozky' ? [k.modul] : [])))]
  const sDlazdicami = [...new Set(kroky.flatMap((k) => (k.druh === 'rychlyStart' ? [k.modul] : [])))]
  const cenniky: Record<string, CennikKonfiguratora> = {}
  for (const kod of sPolozkami) cenniky[kod] = await cennikKonfiguratoraDb(tx, kod, r.moduly.find((m) => m.kod === kod)?.prirazka)
  const zostavy: Record<string, Zostava> = {}
  for (const k of kroky) {
    if (k.druh !== 'zostava' || zostavy[k.zostavaId]) continue
    const z = await detailZostavyDb(tx, k.zostavaId)
    if (z) zostavy[k.zostavaId] = z
  }
  const idsPoloziek = [...new Set(kroky.flatMap((k) => (k.druh === 'polozky' ? k.polozky.map((p) => p.katalogPolozkaId) : [])))]
  const archivovane = new Set(
    idsPoloziek.length === 0
      ? []
      : (await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(inArray(katalogPolozka.id, idsPoloziek), eq(katalogPolozka.aktivna, false)))).map((x) => x.id),
  )
  const cenyDefinicii: Record<string, Record<Uuid, SnimkaCeny>> = {}
  for (const kod of sDlazdicami) {
    // podoba ako obrazovka a skript (prázdny konfigurátor = najnovšia aktívna – kolo k24 R8, fáza C)
    const konfig = r.moduly.find((m) => m.kod === kod)?.konfig ?? null
    const id = konfig ? podobaKonfiguratora(konfig, konfig.definiciaId, d.aktivneDefinicie[kod], true, d.definicie) : d.aktivneDefinicie[kod]
    const def = id ? d.definicie[id] : undefined
    if (def) cenyDefinicii[kod] = (await cenyKatalogovDb(tx, katalogyDefinicie(def))).ceny
  }
  return {
    cenniky,
    zostavy,
    archivovane,
    definicie: d.definicie,
    aktivneDefinicie: d.aktivneDefinicie,
    cenyDefinicii,
    bezneVymery: await bezneVymeryDb(tx),
    noveId: d.noveId,
  }
}
