/**
 * Prevádzka AI (iba server): dostupnosť (kľúč, vypínač v Nastaveniach a v zákazke), denné limity tokenov a nákladov
 * na používateľa, záznam spotreby do `ai_spotreba` a stav pre UI. Deň = kalendárny deň v Europe/Bratislava.
 */
import { and, eq, gte, inArray, sql } from 'drizzle-orm'

import type { DbAleboTransakcia } from '@/lib/db/klient'
import { aiSpotreba, nastavenia, zakazka } from '@/lib/db/schema'
import { d } from '@/lib/kalkulacia/desatinne'

import { HLASKY } from './hlasky'
import { ziskajTransport } from './klient'
import { modelZProstredia } from './konfiguracia'
import type { ZaznamSpotreby } from './slucka'
import type { BezAi, StavAi } from './typy'

export type NastaveniaAi = { zapnute: boolean; limitTokenov: number | null; limitNakladovUsd: string | null }

export async function nastaveniaAi(db: DbAleboTransakcia): Promise<NastaveniaAi> {
  const [n] = await db
    .select({ zapnute: nastavenia.aiZapnute, limitTokenov: nastavenia.aiDennyLimitTokenov, limitNakladovUsd: nastavenia.aiDennyLimitNakladovUsd })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  return n ?? { zapnute: true, limitTokenov: 1_000_000, limitNakladovUsd: '5' }
}

/** Začiatok dnešného dňa v Europe/Bratislava (SQL výraz). */
const ZACIATOK_DNA = sql`(date_trunc('day', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava')`

export type SpotrebaDnes = { tokeny: number; nakladUsd: string; volania: number }

export async function spotrebaDnes(db: DbAleboTransakcia, pouzivatelId: string): Promise<SpotrebaDnes> {
  const [r] = await db
    .select({
      // rovnaký súčet ako tokenyDoLimitu (naklad.ts): vstup + výstup + čítanie a zápis cache
      tokeny: sql<string>`coalesce(sum(${aiSpotreba.tokenyVstup} + ${aiSpotreba.tokenyVystup} + ${aiSpotreba.tokenyCacheCitanie} + ${aiSpotreba.tokenyCacheZapis}), 0)::text`,
      naklad: sql<string>`coalesce(sum(${aiSpotreba.nakladUsd}), 0)::text`,
      volania: sql<number>`count(*)::int`,
    })
    .from(aiSpotreba)
    .where(and(eq(aiSpotreba.pouzivatelId, pouzivatelId), gte(aiSpotreba.kedy, ZACIATOK_DNA)))
  return { tokeny: Number(r?.tokeny ?? 0), nakladUsd: d(r?.naklad ?? '0').toFixed(), volania: r?.volania ?? 0 }
}

/** Prekročený denný limit → pokojná hláška; inak null. */
export function prekrocenyLimit(n: NastaveniaAi, s: SpotrebaDnes): BezAi | null {
  if (n.limitTokenov !== null && s.tokeny >= n.limitTokenov) return { stav: 'limit', sprava: HLASKY.limitTokenov }
  if (n.limitNakladovUsd !== null && d(s.nakladUsd).gte(n.limitNakladovUsd)) return { stav: 'limit', sprava: HLASKY.limitNakladov }
  return null
}

export async function skontrolujLimit(db: DbAleboTransakcia, pouzivatelId: string): Promise<BezAi | null> {
  const [n, s] = await Promise.all([nastaveniaAi(db), spotrebaDnes(db, pouzivatelId)])
  return prekrocenyLimit(n, s)
}

/**
 * Môže AI bežať pre používateľa a zákazku? Poradie: kľúč → Nastavenia → zákazka → limit.
 * `zakazkaId = null` = mimo zákazky (sprievodca nového rozpočtu).
 */
export async function dostupnostAi(db: DbAleboTransakcia, pouzivatelId: string, zakazkaId: string | null): Promise<BezAi | null> {
  if (!ziskajTransport()) return { stav: 'nedostupne', sprava: HLASKY.bezKluca }
  const n = await nastaveniaAi(db)
  if (!n.zapnute) return { stav: 'vypnute', sprava: HLASKY.vypnuteAplikacia }
  if (zakazkaId) {
    const [z] = await db.select({ ai: zakazka.aiPovolene }).from(zakazka).where(eq(zakazka.id, zakazkaId))
    if (z && !z.ai) return { stav: 'vypnute', sprava: HLASKY.vypnuteZakazka }
  }
  return prekrocenyLimit(n, await spotrebaDnes(db, pouzivatelId))
}

export type KontextSpotreby = { pouzivatelId: string | null; zakazkaId: string | null }

/** Zapíše spotrebu jedného volania; vráti id riadku. */
export async function zapisSpotrebu(db: DbAleboTransakcia, k: KontextSpotreby, z: ZaznamSpotreby): Promise<number | null> {
  const [r] = await db
    .insert(aiSpotreba)
    .values({
      pouzivatelId: k.pouzivatelId,
      zakazkaId: k.zakazkaId,
      model: z.model,
      ucel: z.ucel,
      tokenyVstup: z.tokeny.vstup,
      tokenyVystup: z.tokeny.vystup,
      tokenyCacheCitanie: z.tokeny.cacheCitanie,
      tokenyCacheZapis: z.tokeny.cacheZapis,
      nakladUsd: z.nakladUsd,
    })
    .returning({ id: aiSpotreba.id })
  return r?.id ?? null
}

/** Doplní id návrhu k záznamom spotreby (návrh vzniká až po behu). */
export async function priradNavrhSpotrebe(db: DbAleboTransakcia, ids: readonly number[], navrhId: string): Promise<void> {
  if (ids.length === 0) return
  await db.update(aiSpotreba).set({ aiNavrhId: navrhId }).where(inArray(aiSpotreba.id, [...ids]))
}

/** Stav AI pre UI (odznak, hláška, spotreba dnes). */
export async function stavAiPre(db: DbAleboTransakcia, pouzivatelId: string, zakazkaId: string | null): Promise<StavAi> {
  const [n, s] = await Promise.all([nastaveniaAi(db), spotrebaDnes(db, pouzivatelId)])
  let povolene: boolean | null = null
  if (zakazkaId) {
    const [z] = await db.select({ ai: zakazka.aiPovolene }).from(zakazka).where(eq(zakazka.id, zakazkaId))
    povolene = z?.ai ?? null
  }
  const kluc = ziskajTransport() !== null
  const dovod: BezAi | null = !kluc
    ? { stav: 'nedostupne', sprava: HLASKY.bezKluca }
    : !n.zapnute
      ? { stav: 'vypnute', sprava: HLASKY.vypnuteAplikacia }
      : povolene === false
        ? { stav: 'vypnute', sprava: HLASKY.vypnuteZakazka }
        : prekrocenyLimit(n, s)
  return {
    stav: dovod?.stav ?? 'ok',
    sprava: dovod?.sprava ?? null,
    zapnuteVNastaveniach: n.zapnute,
    povoleneVZakazke: povolene,
    kluc,
    model: modelZProstredia(),
    limity: { tokeny: n.limitTokenov, nakladUsd: n.limitNakladovUsd === null ? null : d(n.limitNakladovUsd).toFixed() },
    dnes: s,
  }
}
