/**
 * História zmien (AuditLog) pre Správu: stránkovaný zoznam s filtrami (zákazka, používateľ, obdobie v Europe/Bratislava,
 * typ operácie – presne alebo predponou „cennik.“, entita, zdroj) a hodnoty pre filtre. Bez kontroly oprávnení
 * (iba Admin – lib/sprava/akcie.ts). Osobné údaje klienta v AuditLogu nie sú (lib/data/jadro/zakazky.ts).
 */
import { and, desc, eq, sql, type SQL } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, pouzivatel, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import type { FiltreHistorie, Strana, ZaznamHistorie } from '@/lib/sprava/typy'
import type { FilterHistorie } from '@/lib/sprava/vstupy'
import { jsonbAkoText } from '../jadro/audit'

function podmienky(f: FilterHistorie): SQL | undefined {
  const p: SQL[] = []
  if (f.zakazkaId) p.push(eq(auditLog.zakazkaId, f.zakazkaId))
  if (f.ktoId) p.push(eq(auditLog.ktoId, f.ktoId))
  if (f.od) p.push(sql`${auditLog.kedy} >= (${f.od}::date::timestamp at time zone 'Europe/Bratislava')`)
  if (f.do) p.push(sql`${auditLog.kedy} < ((${f.do}::date + 1)::timestamp at time zone 'Europe/Bratislava')`)
  if (f.operacia) {
    p.push(f.operacia.endsWith('.') ? sql`${auditLog.operacia} like ${`${f.operacia.replace(/[\\%_]/g, '\\$&')}%`}` : eq(auditLog.operacia, f.operacia))
  }
  if (f.entita) p.push(eq(auditLog.entita, f.entita))
  if (f.zdroj) p.push(eq(auditLog.zdroj, f.zdroj))
  return p.length ? and(...p) : undefined
}

const zJsonu = (text: string | null): unknown => (text === null ? null : JSON.parse(text))

/** Záznamy AuditLogu (najnovšie prvé) s menom, zákazkou a číslom verzie; stránkovanie. */
export async function historiaZmienDb(tx: DbAleboTransakcia, f: FilterHistorie): Promise<Strana<ZaznamHistorie>> {
  const kde = podmienky(f)
  const [pocet] = await tx.select({ n: sql<number>`count(*)::int` }).from(auditLog).where(kde)
  const spolu = pocet?.n ?? 0
  const pocetStran = Math.max(1, Math.ceil(spolu / f.naStranu))
  const strana = Math.min(f.strana, pocetStran)
  const riadky = await tx
    .select({
      a: auditLog,
      stara: jsonbAkoText(auditLog.staraHodnota),
      nova: jsonbAkoText(auditLog.novaHodnota),
      ktoMeno: pouzivatel.name,
      zakazkaNazov: zakazka.nazov,
      cisloVerzie: verziaRozpoctu.cislo,
    })
    .from(auditLog)
    .leftJoin(pouzivatel, eq(pouzivatel.id, auditLog.ktoId))
    .leftJoin(zakazka, eq(zakazka.id, auditLog.zakazkaId))
    .leftJoin(verziaRozpoctu, eq(verziaRozpoctu.id, auditLog.verziaId))
    .where(kde)
    .orderBy(desc(auditLog.kedy), desc(auditLog.id))
    .limit(f.naStranu)
    .offset((strana - 1) * f.naStranu)
  return {
    polozky: riadky.map(
      (r): ZaznamHistorie => ({
        id: r.a.id,
        kedy: r.a.kedy.toISOString(),
        kto: r.a.ktoId ? { id: r.a.ktoId, meno: r.ktoMeno ?? 'Neznámy používateľ' } : null,
        zdroj: r.a.zdroj,
        zakazka: r.a.zakazkaId ? { id: r.a.zakazkaId, nazov: r.zakazkaNazov ?? '' } : null,
        verziaCislo: r.cisloVerzie ?? null,
        entita: r.a.entita,
        entitaId: r.a.entitaId,
        pole: r.a.pole,
        stara: zJsonu(r.stara),
        nova: zJsonu(r.nova),
        operacia: r.a.operacia,
        davkaId: r.a.davkaId,
        aiNavrhId: r.a.aiNavrhId,
        spatZnova: r.a.spatZnova as ZaznamHistorie['spatZnova'],
      }),
    ),
    spolu,
    strana,
    naStranu: f.naStranu,
    pocetStran,
  }
}

/** Hodnoty pre filtre histórie: operácie, entity, používatelia a zákazky, ktoré v AuditLogu sú. */
export async function filtreHistorieDb(tx: DbAleboTransakcia): Promise<FiltreHistorie> {
  const operacie = await tx.selectDistinct({ x: auditLog.operacia }).from(auditLog).where(sql`${auditLog.operacia} is not null`)
  const entity = await tx.selectDistinct({ x: auditLog.entita }).from(auditLog)
  const pouzivatelia = await tx
    .selectDistinct({ id: pouzivatel.id, meno: pouzivatel.name })
    .from(auditLog)
    .innerJoin(pouzivatel, eq(pouzivatel.id, auditLog.ktoId))
  const zakazky = await tx.selectDistinct({ id: zakazka.id, nazov: zakazka.nazov }).from(auditLog).innerJoin(zakazka, eq(zakazka.id, auditLog.zakazkaId))
  const sk = (a: string, b: string) => a.localeCompare(b, 'sk')
  return {
    operacie: operacie.map((r) => r.x as string).sort(sk),
    entity: entity.map((r) => r.x).sort(sk),
    pouzivatelia: pouzivatelia.sort((a, b) => sk(a.meno, b.meno)),
    zakazky: zakazky.sort((a, b) => sk(a.nazov, b.nazov)),
  }
}
