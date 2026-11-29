/**
 * Aktívna zákazka a verzia (R12: trasy nemajú id zákazky). Výber je v cookie {@link COOKIE_AKTIVNEJ}
 * v tvare `<zakazkaId>` alebo `<zakazkaId>.<verziaId>`; cookie sa pri každom načítaní overí:
 *
 * 1. zákazka z cookie existuje a nie je archivovaná → tá; verzia z cookie, ak patrí tejto zákazke, inak posledná,
 * 2. inak naposledy zmenená nearchivovaná zákazka (AuditLog alebo riadok zákazky) a jej posledná verzia,
 * 3. inak žiadna (volajúci presmeruje na /zakazky).
 *
 * Cookie je iba voľba prehliadača (nie oprávnenie): každý prihlásený vidí všetky zákazky, právo meniť určuje rola.
 */
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, verziaRozpoctu, zakazka, zakazkaKlient } from '@/lib/db/schema'
import type { StavVerzie, VerziaRozpoctuRiadok, ZakazkaKlientRiadok, ZakazkaRiadok } from '@/lib/db/typy'
import { jeUuid } from './prevod'

export const COOKIE_AKTIVNEJ = 'rozpocet.zakazka'
/** Platnosť cookie: rok (voľba sa obnoví pri každom aktivovaní). */
export const PLATNOST_COOKIE_S = 365 * 24 * 60 * 60

export type VolbaZakazky = { zakazkaId: string; verziaId: string | null }

/** Rozoberie hodnotu cookie; neplatná hodnota = žiadna voľba. */
export function citajVolbu(hodnota: string | null | undefined): VolbaZakazky | null {
  if (!hodnota || hodnota.length > 100) return null
  const [zakazkaId, verziaId, ...zvysok] = hodnota.split('.')
  if (!zakazkaId || !jeUuid(zakazkaId) || zvysok.length > 0) return null
  if (verziaId !== undefined && !jeUuid(verziaId)) return { zakazkaId: zakazkaId.toLowerCase(), verziaId: null }
  return { zakazkaId: zakazkaId.toLowerCase(), verziaId: verziaId?.toLowerCase() ?? null }
}

export function hodnotaVolby(volba: VolbaZakazky): string {
  return volba.verziaId ? `${volba.zakazkaId}.${volba.verziaId}` : volba.zakazkaId
}

export type AktivnaZakazka = {
  zakazka: ZakazkaRiadok
  klient: ZakazkaKlientRiadok | null
  verzia: VerziaRozpoctuRiadok
  /** číslo poslednej (najnovšej) verzie zákazky */
  cisloPoslednej: number
  /** stav poslednej verzie – odkaz „Otvoriť verziu 2 (rozpracovaná)“ v staršej verzii (kolo k22 A2) */
  stavPoslednej: StavVerzie
  /** výber pochádza z cookie (inak náhradná – naposledy zmenená zákazka) */
  zCookie: boolean
}

async function nearchivovana(tx: DbAleboTransakcia, id: string): Promise<ZakazkaRiadok | null> {
  const [z] = await tx
    .select()
    .from(zakazka)
    .where(and(eq(zakazka.id, id), isNull(zakazka.archivovanaKedy)))
  return z ?? null
}

/** Naposledy zmenená nearchivovaná zákazka, ktorá má aspoň jednu verziu. */
async function naposledyZmenena(tx: DbAleboTransakcia): Promise<ZakazkaRiadok | null> {
  const poslednyAudit = sql`(select max(${auditLog.kedy}) from ${auditLog} where ${auditLog.zakazkaId} = ${zakazka.id})`
  const [z] = await tx
    .select()
    .from(zakazka)
    .where(
      and(
        isNull(zakazka.archivovanaKedy),
        sql`exists (select 1 from ${verziaRozpoctu} where ${verziaRozpoctu.zakazkaId} = ${zakazka.id})`,
      ),
    )
    .orderBy(sql`greatest(${zakazka.zmenene}, coalesce(${poslednyAudit}, ${zakazka.zmenene})) desc`, desc(zakazka.id))
    .limit(1)
  return z ?? null
}

async function verziaPreZakazku(tx: DbAleboTransakcia, zakazkaId: string, verziaId: string | null): Promise<VerziaRozpoctuRiadok | null> {
  if (verziaId) {
    const [v] = await tx
      .select()
      .from(verziaRozpoctu)
      .where(and(eq(verziaRozpoctu.id, verziaId), eq(verziaRozpoctu.zakazkaId, zakazkaId)))
    if (v) return v
  }
  const [posledna] = await tx
    .select()
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.zakazkaId, zakazkaId))
    .orderBy(desc(verziaRozpoctu.cislo))
    .limit(1)
  return posledna ?? null
}

/** Overí voľbu z cookie a vráti aktívnu zákazku s verziou a klientom (`null` = v databáze nie je žiadna zákazka). */
export async function zistiAktivnu(tx: DbAleboTransakcia, volba: VolbaZakazky | null): Promise<AktivnaZakazka | null> {
  let z = volba ? await nearchivovana(tx, volba.zakazkaId) : null
  let verzia = z ? await verziaPreZakazku(tx, z.id, volba?.verziaId ?? null) : null
  const zCookie = Boolean(z && verzia)
  if (!z || !verzia) {
    z = await naposledyZmenena(tx)
    verzia = z ? await verziaPreZakazku(tx, z.id, null) : null
  }
  if (!z || !verzia) return null
  const [klient] = await tx.select().from(zakazkaKlient).where(eq(zakazkaKlient.zakazkaId, z.id))
  const [posledna] = await tx
    .select({ cislo: verziaRozpoctu.cislo, stav: verziaRozpoctu.stav })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.zakazkaId, z.id))
    .orderBy(desc(verziaRozpoctu.cislo))
    .limit(1)
  return { zakazka: z, klient: klient ?? null, verzia, cisloPoslednej: posledna?.cislo ?? verzia.cislo, stavPoslednej: posledna?.stav ?? verzia.stav, zCookie }
}

/**
 * Overí, že zákazku (a verziu) možno aktivovať; vráti platnú voľbu alebo `null`.
 * Bez verzie (alebo s verziou, ktorá zákazke nepatrí) je voľba „posledná verzia“ – cookie nesie iba zákazku
 * a po vzniku novej verzie ukáže tú.
 */
export async function overVolbu(tx: DbAleboTransakcia, zakazkaId: string, verziaId: string | null): Promise<VolbaZakazky | null> {
  if (!jeUuid(zakazkaId)) return null
  const z = await nearchivovana(tx, zakazkaId.toLowerCase())
  if (!z) return null
  const v = verziaId !== null && jeUuid(verziaId) ? await verziaPreZakazku(tx, z.id, verziaId.toLowerCase()) : null
  if (verziaId === null || !v || v.id !== verziaId.toLowerCase()) {
    return (await verziaPreZakazku(tx, z.id, null)) ? { zakazkaId: z.id, verziaId: null } : null
  }
  return { zakazkaId: z.id, verziaId: v.id }
}
