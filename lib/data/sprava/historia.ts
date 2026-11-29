/**
 * História zmien (AuditLog) pre Správu: stránkovaný zoznam s filtrami (zákazka, používateľ, obdobie v Europe/Bratislava,
 * typ operácie – presne alebo predponou „cennik.“, entita, zdroj) a hodnoty pre filtre. Bez kontroly oprávnení
 * (iba Admin – lib/sprava/akcie.ts). Osobné údaje klienta v AuditLogu nie sú (lib/data/jadro/zakazky.ts).
 */
import { and, desc, eq, inArray, isNull, notInArray, or, sql, type SQL } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, pouzivatel, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import { modulPodlaKodu } from '@/lib/moduly'
import type { FiltreHistorie, Strana, ZaznamHistorie } from '@/lib/sprava/typy'
import { ENTITY_ZAKAZIEK, type FilterHistorie } from '@/lib/sprava/vstupy'
import { jsonbAkoText } from '../jadro/audit'

/** Operácia presne, alebo s bodkou na konci predpona („cennik.“ = všetky operácie cenníka). */
function podmienkaOperacie(operacia: string): SQL {
  return operacia.endsWith('.') ? sql`${auditLog.operacia} like ${`${operacia.replace(/[\\%_]/g, '\\$&')}%`}` : eq(auditLog.operacia, operacia)
}

/**
 * Názov entity záznamu, ak ešte existuje (jeden poddotaz podľa typu entity, iba pre riadky strany). Položka a sekcia
 * zákazky podľa id riadku, výmera podľa kódu v rámci verzie záznamu, sekcia konfigurátora aj s konfigurátorom.
 */
const nazovEntitySql = sql<string | null>`case ${auditLog.entita}
  when 'polozka' then (select nullif(p.predmet, '') from polozka p where p.id::text = ${auditLog.entitaId})
  when 'sekcia' then (select s.nazov from sekcia s where s.id::text = ${auditLog.entitaId})
  when 'vymera' then (select v.nazov from vymera v where v.kod = ${auditLog.entitaId} and v.verzia_id = ${auditLog.verziaId} limit 1)
  when 'katalog_polozka' then (select k.nazov from katalog_polozka k where k.id::text = ${auditLog.entitaId})
  when 'dodavatel' then (select d.nazov from dodavatel d where d.id::text = ${auditLog.entitaId})
  when 'firma' then (select coalesce(nullif(btrim(f.nazov), ''), 'Firma bez názvu') from firma f where f.id::text = ${auditLog.entitaId})
  when 'sablona_miestnosti' then (select btrim(m.kod || ' ' || m.nazov) from sablona_miestnosti m where m.id::text = ${auditLog.entitaId})
  when 'zakazka' then (select z.nazov from zakazka z where z.id::text = ${auditLog.entitaId})
  when 'pouzivatel' then (select u.meno from pouzivatel u where u.id = ${auditLog.entitaId})
  when 'zostava' then (select z.nazov from zostava z where z.id::text = ${auditLog.entitaId})
  when 'miestnost' then (select m.nazov from miestnost m where m.kod = ${auditLog.entitaId} and m.verzia_id = ${auditLog.verziaId} limit 1)
  when 'agent_skript' then (select s.nazov from agent_skript s where s.id::text = ${auditLog.entitaId})
  when 'agent_pravidlo' then (select 'K „' || a.nazov || '“ zvyčajne aj „' || b.nazov || '“' from agent_pravidlo r
    join katalog_polozka a on a.id = r.ak_katalog_polozka_id join katalog_polozka b on b.id = r.pridat_katalog_polozka_id where r.id::text = ${auditLog.entitaId})
  else null end`

/** Revízia definície konfigurátora: „číslo␟kód konfigurátora“ (názov konfigurátora doplní stránka z lib/moduly). */
const definiciaSql = sql<string | null>`case when ${auditLog.entita} = 'konfigurator_definicia'
  then (select d.revizia || chr(31) || d.modul_kod from konfigurator_definicia d where d.id::text = ${auditLog.entitaId}) end`

/** „Stavba – práca · revízia 2“ z „2␟stavba-praca“. */
function nazovDefinicie(x: string | null): string | null {
  if (!x) return null
  const [revizia = '', kod = ''] = x.split('\u001f')
  return `${modulPodlaKodu(kod)?.nazov ?? kod} · revízia ${revizia}`
}

/** Sekcia konfigurátora: názov a kód konfigurátora (názov konfigurátora doplní stránka z lib/moduly). */
const sekciaSablonySql = sql<string | null>`case when ${auditLog.entita} = 'sablona_sekcie'
  then (select s.nazov || chr(31) || s.modul_kod from sablona_sekcie s where s.id::text = ${auditLog.entitaId}) end`

function podmienky(f: FilterHistorie): SQL | undefined {
  const p: SQL[] = []
  if (f.zakazkaId) p.push(eq(auditLog.zakazkaId, f.zakazkaId))
  if (f.ktoId) p.push(eq(auditLog.ktoId, f.ktoId))
  if (f.od) p.push(sql`${auditLog.kedy} >= (${f.od}::date::timestamp at time zone 'Europe/Bratislava')`)
  if (f.do) p.push(sql`${auditLog.kedy} < ((${f.do}::date + 1)::timestamp at time zone 'Europe/Bratislava')`)
  if (f.operacia) p.push(podmienkaOperacie(f.operacia))
  if (f.operacie) p.push(or(...f.operacie.map(podmienkaOperacie)) as SQL)
  // mimo zákaziek = zmeny Správy; záznamy zmazanej zákazky (entita zákazky bez zákazky) majú vlastný filter (fáza C k21)
  if (f.mimoZakaziek) p.push(isNull(auditLog.zakazkaId), notInArray(auditLog.entita, [...ENTITY_ZAKAZIEK]))
  if (f.zmazaneZakazky) p.push(isNull(auditLog.zakazkaId), inArray(auditLog.entita, [...ENTITY_ZAKAZIEK]))
  if (f.entita) p.push(eq(auditLog.entita, f.entita))
  if (f.zdroj) p.push(eq(auditLog.zdroj, f.zdroj))
  return p.length ? and(...p) : undefined
}

const zJsonu = (text: string | null): unknown => (text === null ? null : JSON.parse(text))

/** „Práce búracie · Stavba – práca“ zo „názov␟kód“ (oddeľovač U+001F; null = nie je sekcia konfigurátora alebo už neexistuje). */
function nazovSekcieSablony(x: string | null): string | null {
  if (!x) return null
  const [nazov = '', kod = ''] = x.split('\u001f')
  return `${nazov} · ${modulPodlaKodu(kod)?.nazov ?? kod}`
}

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
      zakazkaCislo: zakazka.cislo,
      cisloVerzie: verziaRozpoctu.cislo,
      nazovEntity: nazovEntitySql,
      sekciaSablony: sekciaSablonySql,
      definicia: definiciaSql,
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
        zakazka: r.a.zakazkaId ? { id: r.a.zakazkaId, nazov: r.zakazkaNazov ?? '', cislo: r.zakazkaCislo ?? '' } : null,
        verziaCislo: r.cisloVerzie ?? null,
        entita: r.a.entita,
        entitaId: r.a.entitaId,
        nazovEntity: nazovSekcieSablony(r.sekciaSablony) ?? nazovDefinicie(r.definicia) ?? r.nazovEntity ?? null,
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
  const zakazky = await tx
    .selectDistinct({ id: zakazka.id, nazov: zakazka.nazov, cislo: zakazka.cislo })
    .from(auditLog)
    .innerJoin(zakazka, eq(zakazka.id, auditLog.zakazkaId))
  // záznamy zmazaných zákaziek (entita zákazky bez zákazky) – filter „Zmazané zákazky“ iba keď nejaké sú (fáza C k21)
  const zmazane = await tx.select({ id: auditLog.id }).from(auditLog).where(and(isNull(auditLog.zakazkaId), inArray(auditLog.entita, [...ENTITY_ZAKAZIEK]))).limit(1)
  const sk = (a: string, b: string) => a.localeCompare(b, 'sk')
  return {
    operacie: operacie.map((r) => r.x as string).sort(sk),
    entity: entity.map((r) => r.x).sort(sk),
    pouzivatelia: pouzivatelia.sort((a, b) => sk(a.meno, b.meno)),
    zakazky: zakazky.sort((a, b) => sk(a.nazov, b.nazov)),
    zmazaneZakazky: zmazane.length > 0,
  }
}
