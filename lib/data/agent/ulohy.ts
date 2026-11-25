/**
 * Úlohy agenta (`agent_uloha`, docs/AGENT.md §2): zápis každého príkazu a kliku v paneli (kto, kedy, obrazovka,
 * druh skript / pravidlo / AI, výsledok), označenie prijatého či zamietnutého návrhu, štatistika mesiaca a príkazy
 * prijaté s AI (zvyklosti – opakovaný príkaz). Text príkazu ostáva iba v databáze aplikácie.
 */
import { and, count, desc, eq, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { agentUloha, aiSpotreba, zakazka } from '@/lib/db/schema'
import type { Cislo } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { citajKroky } from '@/lib/agent/kroky'
import { klucPrikazu } from '@/lib/agent/slova'
import type { PrijatyPrikaz } from '@/lib/agent/zvyklosti'

export type DruhUlohy = 'skript' | 'pravidlo' | 'ai'
export type VysledokUlohy = 'hotovo' | 'navrh' | 'prijaty' | 'zamietnuty' | 'nic' | 'chyba'

export type NovaUloha = {
  ktoId: string | null
  obrazovka: string
  druh: DruhUlohy
  vysledok: VysledokUlohy
  text?: string
  skriptId?: string | null
  zakazkaId?: string | null
  aiNavrhId?: string | null
  obsah?: Record<string, unknown>
}

/** Obrazovka úlohy – iba malé písmená a pomlčka (inak „ina“). */
const obrazovkaUlohy = (o: string) => (/^[a-z-]{1,40}$/.test(o) ? o : 'ina')

/** Zapíše úlohu; vráti jej id. */
export async function zapisUlohuDb(tx: DbAleboTransakcia, u: NovaUloha): Promise<string> {
  const text = (u.text ?? '').trim().slice(0, 2000)
  const [r] = await tx
    .insert(agentUloha)
    .values({
      ktoId: u.ktoId,
      obrazovka: obrazovkaUlohy(u.obrazovka),
      druh: u.druh,
      vysledok: u.vysledok,
      text,
      kluc: text ? klucPrikazu(text) : '',
      skriptId: u.skriptId ?? null,
      zakazkaId: u.zakazkaId ?? null,
      aiNavrhId: u.aiNavrhId ?? null,
      obsah: u.obsah ?? {},
    })
    .returning({ id: agentUloha.id })
  return r!.id
}

/**
 * Výsledok úlohy po rozhodnutí (návrh AI prijatý / zamietnutý, skript vrátený …) – iba úloha toho istého
 * používateľa; `obsah` sa zlúči (napr. kroky prijatého návrhu). Vráti, či úloha existuje.
 */
export async function oznacUlohuDb(tx: DbAleboTransakcia, id: string, ktoId: string, vysledok: VysledokUlohy, obsah?: Record<string, unknown>): Promise<boolean> {
  const r = await tx
    .update(agentUloha)
    .set({ vysledok, ...(obsah ? { obsah: sql`${agentUloha.obsah} || ${JSON.stringify(obsah)}::jsonb` } : {}) })
    .where(and(eq(agentUloha.id, id), eq(agentUloha.ktoId, ktoId)))
    .returning({ id: agentUloha.id })
  return r.length > 0
}

/** Začiatok aktuálneho mesiaca v Europe/Bratislava. */
const ZACIATOK_MESIACA = sql`(date_trunc('month', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava')`

export type StatistikaAgenta = {
  /** úlohy tento mesiac bez AI (skripty a pravidlá) a s AI */
  bezAi: number
  sAi: number
  skripty: number
  pravidla: number
  /** čo AI tento mesiac stála v USD – všetky použitia (agent, poradca, sprievodca, texty, návrhy cien), `ai_spotreba` */
  nakladUsd: Cislo
}

/** Úlohy tohto mesiaca podľa druhu (nerozpoznané príkazy bez AI sa nerátajú) a čo AI tento mesiac stála. */
export async function statistikaAgentaDb(tx: DbAleboTransakcia): Promise<StatistikaAgenta> {
  const riadky = await tx
    .select({ druh: agentUloha.druh, pocet: count() })
    .from(agentUloha)
    .where(and(sql`${agentUloha.kedy} >= ${ZACIATOK_MESIACA}`, sql`not (${agentUloha.druh} <> 'ai' and ${agentUloha.vysledok} = 'nic')`))
    .groupBy(agentUloha.druh)
  const p = (druh: DruhUlohy) => Number(riadky.find((r) => r.druh === druh)?.pocet ?? 0)
  // kalendárny mesiac podľa času v Bratislave (ako počty úloh); súčet nákladu všetkých volaní AI
  const [naklad] = await tx
    .select({ spolu: sql<string>`coalesce(sum(${aiSpotreba.nakladUsd}), 0)::text` })
    .from(aiSpotreba)
    .where(sql`${aiSpotreba.kedy} >= ${ZACIATOK_MESIACA}`)
  return { bezAi: p('skript') + p('pravidlo'), sAi: p('ai'), skripty: p('skript'), pravidla: p('pravidlo'), nakladUsd: cislo(d(naklad?.spolu ?? '0')) }
}

/**
 * Príkazy prijaté s AI, ktoré sa dali vyjadriť krokmi skriptu (`obsah.kroky`), od najstarších – podklad pre návrh
 * „opakovaný príkaz“ (lib/agent/zvyklosti.ts).
 */
export async function prijatePrikazyDb(tx: DbAleboTransakcia): Promise<PrijatyPrikaz[]> {
  const riadky = await tx
    .select({ kluc: agentUloha.kluc, text: agentUloha.text, obsah: agentUloha.obsah, zakazkaId: agentUloha.zakazkaId, cislo: zakazka.cislo, nazov: zakazka.nazov })
    .from(agentUloha)
    .leftJoin(zakazka, eq(zakazka.id, agentUloha.zakazkaId))
    .where(and(eq(agentUloha.druh, 'ai'), eq(agentUloha.vysledok, 'prijaty'), sql`${agentUloha.kluc} <> ''`, sql`${agentUloha.obsah} ? 'kroky'`))
    .orderBy(agentUloha.kedy)
    .limit(2000)
  return riadky.flatMap((r) => {
    const kroky = citajKroky((r.obsah as { kroky?: unknown }).kroky)
    if (!kroky) return []
    return [{ kluc: r.kluc, text: r.text, kroky, zakazka: r.zakazkaId && r.cislo !== null ? { id: r.zakazkaId, cislo: r.cislo, nazov: r.nazov ?? '' } : null }]
  })
}

/** Posledné úlohy (Správa → AI a kredit – voliteľný prehľad). */
export async function posledneUlohyDb(tx: DbAleboTransakcia, limit = 20) {
  return tx.select().from(agentUloha).orderBy(desc(agentUloha.kedy)).limit(limit)
}
