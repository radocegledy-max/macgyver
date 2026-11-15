/**
 * Načítanie a zápis celých verzií rozpočtu (riadky tabuliek). Bez kontroly oprávnení – volajú ich verejné funkcie
 * lib/data po stráži, seed a testy.
 */
import { asc, eq, inArray } from 'drizzle-orm'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { Databaza, DbAleboTransakcia } from '@/lib/db/klient'
import { miestnost, modul, polozka, sekcia, verziaRozpoctu, vymera } from '@/lib/db/schema'
import type { VerziaRozpoctuRiadok } from '@/lib/db/typy'
import { rozpocetZRiadkov, verzieRiadkovZRiadkov, type RiadkyNaZapis, type RiadkyVerzie } from './prevod'

/** Najviac riadkov v jednom INSERT (PostgreSQL má limit 65 535 parametrov, položka má ~27 stĺpcov). */
const DAVKA_VKLADANIA = 1_000

export async function vlozPoKusoch<T>(polozky: readonly T[], vloz: (kus: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < polozky.length; i += DAVKA_VKLADANIA) await vloz(polozky.slice(i, i + DAVKA_VKLADANIA))
}

/** Prázdne riadky verzie. */
export function prazdneRiadky(): RiadkyVerzie {
  return { moduly: [], sekcie: [], polozky: [], vymery: [], miestnosti: [] }
}

/** Riadky viacerých verzií naraz (5 dotazov bez ohľadu na počet verzií). */
export async function nacitajRiadkyVerzii(tx: DbAleboTransakcia, verziaIds: readonly string[]): Promise<Map<string, RiadkyVerzie>> {
  const mapa = new Map<string, RiadkyVerzie>(verziaIds.map((id) => [id, prazdneRiadky()]))
  if (verziaIds.length === 0) return mapa
  const ids = [...verziaIds]
  const moduly = await tx.select().from(modul).where(inArray(modul.verziaId, ids)).orderBy(asc(modul.poradie))
  const verziaModulu = new Map(moduly.map((m) => [m.id, m.verziaId]))
  const idModulov = [...verziaModulu.keys()]
  // za sebou: v transakcii je jedno spojenie (node-postgres neodporúča súbežné dotazy na jednom spojení)
  const sekcie = idModulov.length ? await tx.select().from(sekcia).where(inArray(sekcia.modulId, idModulov)) : []
  const polozky = idModulov.length ? await tx.select().from(polozka).where(inArray(polozka.modulId, idModulov)) : []
  const vymery = await tx.select().from(vymera).where(inArray(vymera.verziaId, ids))
  const miestnosti = await tx.select().from(miestnost).where(inArray(miestnost.verziaId, ids))
  for (const m of miestnosti) mapa.get(m.verziaId)?.miestnosti.push(m)
  for (const m of moduly) mapa.get(m.verziaId)?.moduly.push(m)
  for (const s of sekcie) mapa.get(verziaModulu.get(s.modulId) as string)?.sekcie.push(s)
  for (const p of polozky) mapa.get(verziaModulu.get(p.modulId) as string)?.polozky.push(p)
  for (const v of vymery) mapa.get(v.verziaId)?.vymery.push(v)
  return mapa
}

export type NacitanaVerzia = {
  verzia: VerziaRozpoctuRiadok
  riadky: RiadkyVerzie
  rozpocet: Rozpocet
  verzieRiadkov: Record<string, number>
}

/** Verzia a jej riadky v rámci existujúcej transakcie (`null` = verzia neexistuje). */
export async function nacitajVerziuVTransakcii(tx: DbAleboTransakcia, verziaId: string): Promise<NacitanaVerzia | null> {
  const [verzia] = await tx.select().from(verziaRozpoctu).where(eq(verziaRozpoctu.id, verziaId))
  if (!verzia) return null
  const riadky = (await nacitajRiadkyVerzii(tx, [verziaId])).get(verziaId) as RiadkyVerzie
  return { verzia, riadky, rozpocet: rozpocetZRiadkov(verzia, riadky), verzieRiadkov: verzieRiadkovZRiadkov(verzia, riadky) }
}

/**
 * Celá verzia rozpočtu z jedného snímku databázy (transakcia REPEATABLE READ, iba na čítanie): 6 dotazov,
 * dáta a verzie riadkov sú navzájom konzistentné, aj keď súbežne niekto ukladá.
 */
export async function nacitajVerziu(databaza: Databaza, verziaId: string): Promise<NacitanaVerzia | null> {
  return databaza.transaction((tx) => nacitajVerziuVTransakcii(tx, verziaId), {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  })
}

/** Vloží pripravené riadky verzie (miestnosti → moduly → sekcie → položky → výmery). */
export async function vlozRiadky(tx: DbAleboTransakcia, riadky: Omit<RiadkyNaZapis, 'idPoloziek' | 'idSekcii'>): Promise<void> {
  await vlozPoKusoch(riadky.miestnosti, (kus) => tx.insert(miestnost).values(kus))
  await vlozPoKusoch(riadky.moduly, (kus) => tx.insert(modul).values(kus))
  await vlozPoKusoch(riadky.sekcie, (kus) => tx.insert(sekcia).values(kus))
  await vlozPoKusoch(riadky.polozky, (kus) => tx.insert(polozka).values(kus))
  await vlozPoKusoch(riadky.vymery, (kus) => tx.insert(vymera).values(kus))
}

/**
 * Riadky s id = stabilný `kluc` (sekcie a položky) – na porovnanie verzií: kópia verzie má nové id,
 * ale rovnaký kľúč, takže `porovnajRozpocty` spáruje tú istú položku v oboch verziách.
 */
export function riadkySKlucmi(riadky: RiadkyVerzie): RiadkyVerzie {
  const klucSekcie = new Map(riadky.sekcie.map((s) => [s.id, s.kluc]))
  return {
    ...riadky,
    sekcie: riadky.sekcie.map((s) => ({ ...s, id: s.kluc })),
    polozky: riadky.polozky.map((p) => ({ ...p, id: p.kluc, sekciaId: klucSekcie.get(p.sekciaId) ?? p.sekciaId })),
  }
}
