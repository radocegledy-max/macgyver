/**
 * Revízie definícií dynamických konfigurátorov z databázy (`konfigurator_definicia`) a aktívne revízie modulov
 * (`nastavenie_modulu.definicia_id`). Bez kontroly oprávnení – volá ich strážca v `ulozDavkuDb`, čítanie pre stránky
 * (lib/data/konfigurator.ts, lib/data/rozpocet.ts), seed a testy.
 */
import { inArray, isNotNull } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { konfiguratorDefinicia, nastavenieModulu } from '@/lib/db/schema'
import type { DefiniciaKonfiguratora, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaSchema } from '@/lib/konfigurator/dynamicky/definicia'

/** Načítaná revízia: dokument (prešiel schémou) a údaje riadku. */
export type ReviziaDefinicie = {
  id: Uuid
  modulKod: string
  revizia: number
  definicia: DefiniciaKonfiguratora
  verziaRiadku: number
  zmenene: Date
}

/**
 * Revízie podľa id. Dokument, ktorý neprejde schémou alebo nepatrí kódu svojho modulu, sa vynechá (strážca ho potom
 * berie ako neexistujúci a dávku odmietne) – dáta v DB zapisuje iba Správa po `overDefiniciu`.
 */
export async function nacitajRevizie(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<Uuid, ReviziaDefinicie>> {
  const mapa = new Map<Uuid, ReviziaDefinicie>()
  if (ids.length === 0) return mapa
  const riadky = await tx.select().from(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.id, [...new Set(ids)]))
  for (const r of riadky) {
    const v = definiciaSchema.safeParse(r.dokument)
    if (!v.success || v.data.modulKod !== r.modulKod) continue
    mapa.set(r.id, { id: r.id, modulKod: r.modulKod, revizia: r.revizia, definicia: v.data, verziaRiadku: r.verziaRiadku, zmenene: r.zmenene })
  }
  return mapa
}

/** Definície podľa id (pre generátor, zosúladenie a strážcu). */
export async function nacitajDefinicie(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Record<Uuid, DefiniciaKonfiguratora>> {
  return Object.fromEntries([...(await nacitajRevizie(tx, ids))].map(([id, r]) => [id, r.definicia]))
}

/**
 * Aktívne revízie konfigurátorov podľa kódu modulu (`nastavenie_modulu.definicia_id`); modul bez riadku nastavenia
 * alebo bez definície v zozname nie je. `kody` = iba tieto moduly.
 */
export async function aktivneDefinicieDb(tx: DbAleboTransakcia, kody?: readonly string[]): Promise<Record<string, Uuid>> {
  if (kody && kody.length === 0) return {}
  const riadky = await tx
    .select({ modulKod: nastavenieModulu.modulKod, definiciaId: nastavenieModulu.definiciaId })
    .from(nastavenieModulu)
    .where(kody ? inArray(nastavenieModulu.modulKod, [...kody]) : isNotNull(nastavenieModulu.definiciaId))
  return Object.fromEntries(riadky.filter((r) => r.definiciaId !== null).map((r) => [r.modulKod, r.definiciaId as Uuid]))
}
