/**
 * Kto na zákazke pred chvíľou robil a stav otvorenej verzie (kolo k23 a-A3, a-B6) – bez migrácie a bez zámku, iba
 * čítanie histórie zmien (`audit_log`) a riadkov verzie. Bez kontroly oprávnení – volá ich server action
 * `lib/data/pritomnost.ts` po stráži a testy.
 */
import { and, desc, eq, gt, inArray, isNotNull, ne, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, modul, polozka, pouzivatel, sekcia } from '@/lib/db/schema'
import { modulPodlaKodu } from '@/lib/moduly'
import type { OsobaNaZakazke } from '@/lib/store/texty'
import { jeUuid } from './prevod'

/** Ako dlho dozadu sa ráta „pred chvíľou“ (zadanie: posledných ~15 minút). */
export const PRITOMNOST_MINUT = 15

/** Najviac záznamov histórie, z ktorých sa ľudia zisťujú (stačia posledné zmeny). */
const NAJVIAC_ZAZNAMOV = 300

/** Najviac ľudí v riadku „upravoval aj“. */
const NAJVIAC_LUDI = 3

type Zaznam = { ktoId: string; meno: string; entita: string; entitaId: string; pole: string | null }

/** Názov konfigurátora podľa kódu modulu (katalóg modulov), neznámy kód = bez miesta. */
const nazovModulu = (kod: string | undefined): string | null => (kod ? (modulPodlaKodu(kod)?.nazov ?? null) : null)

/**
 * Kde zmena bola, slovom: konfigurátor (modul, jeho voľby, položka, sekcia), „Výmery“ (miestnosti a výmery), „Ponuka“
 * (DPH verzie), „údaje zákazky“; iné (napr. nová verzia) bez miesta.
 */
export function kdeZmena(z: Pick<Zaznam, 'entita' | 'entitaId' | 'pole'>, modulRiadku: ReadonlyMap<string, string>): string | null {
  switch (z.entita) {
    case 'modul':
    case 'konfig':
      return nazovModulu(z.entitaId.split('/')[0])
    case 'polozka':
    case 'sekcia':
      return nazovModulu(modulRiadku.get(z.entitaId))
    case 'miestnost':
    case 'vymera':
      return 'Výmery'
    case 'verzia':
      return z.pole === 'sadzbaDph' || z.pole === 'prenesenieDanovejPovinnosti' ? 'Ponuka' : null
    case 'zakazka':
      return 'údaje zákazky'
    default:
      return null
  }
}

/** Ľudia z histórie zmien (najnovší prvý): meno a miesto ich poslednej zmeny. */
export function osobyZoZaznamov(zaznamy: readonly Zaznam[], modulRiadku: ReadonlyMap<string, string>): OsobaNaZakazke[] {
  const osoby = new Map<string, OsobaNaZakazke>()
  for (const z of zaznamy) {
    if (osoby.has(z.ktoId)) continue
    osoby.set(z.ktoId, { meno: z.meno, kde: kdeZmena(z, modulRiadku) })
  }
  return [...osoby.values()].slice(0, NAJVIAC_LUDI)
}

/**
 * Kto iný než `ktoId` menil zákazku za posledných {@link PRITOMNOST_MINUT} minút (`audit_log` – iný `kto_id`, tá istá
 * zákazka; systémové zmeny bez človeka nie): najnovší prvý, najviac traja, s miestom ich poslednej zmeny.
 */
export async function upravovaliDb(tx: DbAleboTransakcia, zakazkaId: string, ktoId: string): Promise<OsobaNaZakazke[]> {
  const riadky = await tx
    .select({ ktoId: sql<string>`${auditLog.ktoId}`, meno: pouzivatel.name, entita: auditLog.entita, entitaId: auditLog.entitaId, pole: auditLog.pole })
    .from(auditLog)
    .innerJoin(pouzivatel, eq(pouzivatel.id, auditLog.ktoId))
    .where(
      and(
        eq(auditLog.zakazkaId, zakazkaId),
        isNotNull(auditLog.ktoId),
        ne(auditLog.ktoId, ktoId),
        gt(auditLog.kedy, sql`now() - ${sql.raw(`interval '${PRITOMNOST_MINUT} minutes'`)}`),
      ),
    )
    .orderBy(desc(auditLog.kedy), desc(auditLog.id))
    .limit(NAJVIAC_ZAZNAMOV)
  if (riadky.length === 0) return []
  // položky a sekcie: kód modulu z riadku (zmazaný riadok ostane bez miesta)
  const ids = (entita: string) => [...new Set(riadky.filter((r) => r.entita === entita && jeUuid(r.entitaId)).map((r) => r.entitaId))]
  const idPoloziek = ids('polozka')
  const idSekcii = ids('sekcia')
  const modulRiadku = new Map<string, string>()
  if (idPoloziek.length) {
    const p = await tx.select({ id: polozka.id, kod: modul.kod }).from(polozka).innerJoin(modul, eq(modul.id, polozka.modulId)).where(inArray(polozka.id, idPoloziek))
    for (const r of p) modulRiadku.set(r.id, r.kod)
  }
  if (idSekcii.length) {
    const s = await tx.select({ id: sekcia.id, kod: modul.kod }).from(sekcia).innerJoin(modul, eq(modul.id, sekcia.modulId)).where(inArray(sekcia.id, idSekcii))
    for (const r of s) modulRiadku.set(r.id, r.kod)
  }
  return osobyZoZaznamov(riadky, modulRiadku)
}
