/**
 * AuditLog: zápis (v transakcii zmeny) a čítanie histórie. Jeden riadok = jedno pole jednej entity;
 * založenie / zmazanie celej entity má `pole = null` a hodnotou je celý objekt (čísla ako desatinné reťazce).
 * `entita_id`: položka a sekcia = UUID riadku, modul a výmera = kód (s `verzia_id` jednoznačné), verzia = UUID verzie.
 *
 * Osobné údaje klienta sa do AuditLogu nezapisujú: pri zmene klienta ostane iba záznam, ktoré pole sa zmenilo.
 */
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, modul, polozka, pouzivatel, verziaRozpoctu } from '@/lib/db/schema'
import type { NovyAuditLogRiadok, ZdrojZmeny } from '@/lib/db/typy'
import { vlozPoKusoch } from './riadky'

export type ZaznamAuditu = Omit<NovyAuditLogRiadok, 'id' | 'kedy'>

/** Typ entity v AuditLogu. */
export type EntitaAuditu =
  | 'zakazka'
  | 'zakazka_klient'
  | 'verzia'
  | 'modul'
  | 'sekcia'
  | 'polozka'
  | 'vymera'
  | 'katalog_polozka'
  | 'dodavatel'
  | 'vykres'

export async function zapisAudit(tx: DbAleboTransakcia, zaznamy: readonly ZaznamAuditu[]): Promise<void> {
  await vlozPoKusoch(zaznamy, (kus) => tx.insert(auditLog).values(kus))
}

/** Hodnota do jsonb: `undefined` → null (jsonb nepozná undefined). */
export function hodnotaAuditu(x: unknown): unknown {
  return x === undefined ? null : x
}

export type ZmenaVHistorii = {
  id: number
  /** ISO 8601 */
  kedy: string
  kto: { id: string; meno: string } | null
  zdroj: ZdrojZmeny
  entita: string
  entitaId: string
  /** null = založenie alebo zmazanie celej entity */
  pole: string | null
  stara: unknown
  nova: unknown
  operacia: string | null
  davkaId: string | null
  aiNavrhId: string | null
  spatZnova: 'spat' | 'znova' | null
  verziaId: string | null
  /** číslo verzie rozpočtu, v ktorej zmena nastala */
  cisloVerzie: number | null
}

/**
 * Hodnota jsonb ako text → JS. Drizzle pri čítaní jsonb reťazec ešte raz parsuje (`"40"` by sa zmenilo na číslo 40),
 * preto sa stará a nová hodnota čítajú ako text a parsujú tu – čísla ostanú desatinnými reťazcami.
 */
export const jsonbAkoText = (stlpec: typeof auditLog.staraHodnota | typeof auditLog.novaHodnota) => sql<string | null>`${stlpec}::text`

function zJsonu(text: string | null): unknown {
  return text === null ? null : JSON.parse(text)
}

/** Záznamy auditu podľa podmienky, najnovšie prvé. */
export async function citajAudit(
  tx: DbAleboTransakcia,
  podmienka: ReturnType<typeof and>,
  limit = 200,
): Promise<ZmenaVHistorii[]> {
  const riadky = await tx
    .select({
      a: auditLog,
      stara: jsonbAkoText(auditLog.staraHodnota),
      nova: jsonbAkoText(auditLog.novaHodnota),
      ktoMeno: pouzivatel.name,
      cisloVerzie: verziaRozpoctu.cislo,
    })
    .from(auditLog)
    .leftJoin(pouzivatel, eq(pouzivatel.id, auditLog.ktoId))
    .leftJoin(verziaRozpoctu, eq(verziaRozpoctu.id, auditLog.verziaId))
    .where(podmienka)
    .orderBy(desc(auditLog.kedy), desc(auditLog.id))
    .limit(limit)
  return riadky.map(({ a, stara, nova, ktoMeno, cisloVerzie }) => ({
    id: a.id,
    kedy: a.kedy.toISOString(),
    kto: a.ktoId ? { id: a.ktoId, meno: ktoMeno ?? '' } : null,
    zdroj: a.zdroj,
    entita: a.entita,
    entitaId: a.entitaId,
    pole: a.pole,
    stara: zJsonu(stara),
    nova: zJsonu(nova),
    operacia: a.operacia,
    davkaId: a.davkaId,
    aiNavrhId: a.aiNavrhId,
    spatZnova: a.spatZnova === 'spat' || a.spatZnova === 'znova' ? a.spatZnova : null,
    verziaId: a.verziaId,
    cisloVerzie: cisloVerzie ?? null,
  }))
}

/**
 * História položky. S `vsetkyVerzie` aj zmeny tej istej položky v ostatných verziách zákazky
 * (kópia verzie zachová `kluc`).
 */
export async function historiaPolozkyDb(
  tx: DbAleboTransakcia,
  polozkaId: string,
  moznosti: { vsetkyVerzie?: boolean; limit?: number } = {},
): Promise<ZmenaVHistorii[]> {
  let ids = [polozkaId]
  if (moznosti.vsetkyVerzie) {
    const [p] = await tx
      .select({ kluc: polozka.kluc, zakazkaId: verziaRozpoctu.zakazkaId })
      .from(polozka)
      .innerJoin(modul, eq(modul.id, polozka.modulId))
      .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
      .where(eq(polozka.id, polozkaId))
    if (p) {
      const rovnake = await tx
        .select({ id: polozka.id })
        .from(polozka)
        .innerJoin(modul, eq(modul.id, polozka.modulId))
        .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
        .where(and(eq(polozka.kluc, p.kluc), eq(verziaRozpoctu.zakazkaId, p.zakazkaId)))
      ids = [...new Set([polozkaId, ...rovnake.map((r) => r.id)])]
    }
  }
  return citajAudit(tx, and(eq(auditLog.entita, 'polozka'), inArray(auditLog.entitaId, ids)), moznosti.limit)
}

/**
 * História modulu vo verzii: zmeny polí modulu (prirážka, zapnutie, poznámky, termín, platby) a s `aj polozky`
 * aj zmeny jeho položiek a sekcií.
 */
export async function historiaModuluDb(
  tx: DbAleboTransakcia,
  verziaId: string,
  kod: string,
  moznosti: { ajPolozky?: boolean; limit?: number } = {},
): Promise<ZmenaVHistorii[]> {
  const [m] = await tx
    .select({ id: modul.id })
    .from(modul)
    .where(and(eq(modul.verziaId, verziaId), eq(modul.kod, kod)))
  if (!m) return []
  const podmienkaModulu = and(eq(auditLog.verziaId, verziaId), eq(auditLog.entita, 'modul'), eq(auditLog.entitaId, kod))
  if (!moznosti.ajPolozky) return citajAudit(tx, podmienkaModulu, moznosti.limit)
  // položky a sekcie modulu (aj zmazané – tie majú v novej hodnote / starej hodnote kód modulu)
  return citajAudit(
    tx,
    and(
      eq(auditLog.verziaId, verziaId),
      sql`(${podmienkaModulu} or (${auditLog.entita} in ('polozka', 'sekcia') and (
        ${auditLog.entitaId} in (select id::text from polozka where modul_id = ${m.id})
        or ${auditLog.entitaId} in (select id::text from sekcia where modul_id = ${m.id})
        or ${auditLog.novaHodnota} ->> 'modul' = ${kod}
        or ${auditLog.staraHodnota} ->> 'modul' = ${kod})))`,
    ),
    moznosti.limit,
  )
}
