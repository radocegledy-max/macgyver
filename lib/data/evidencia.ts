'use server'

/**
 * Evidencia zákaziek (Koncept 2 §5): detail jednej zákazky – údaje a klient, verzie so súčtami a posledné zmeny
 * z AuditLogu zoskupené po dávkach. Smie každý prihlásený (aj Len na čítanie); nič nezapisuje.
 * Osobné údaje klienta sú iba v `zakazka.klient` (do AuditLogu sa nezapisujú, AI ich nedostane).
 */
import { eq, sql } from 'drizzle-orm'
import { pouzivatelAleboNic } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { auditLog, firma, pouzivatel, zakazka, zakazkaKlient } from '@/lib/db/schema'
import { nazovFirmy } from '@/lib/firmy/vstupy'
import type { ZdrojZmeny } from '@/lib/db/typy'
import { jeUuid } from './jadro/prevod'
import { posledneZmeny } from './jadro/zakazky'
import type { PrehladVerzie, PrehladZakazky } from './typy'
import { zoznamVerzii } from './verzie'

/** Jedna zmena v zákazke = jedna dávka (jedna transakcia, jedno Späť) alebo jedna jednotlivá úprava. */
export type ZmenaZakazky = {
  /** ISO 8601 */
  kedy: string
  /** meno; null = systém (import, seed) alebo zmazaný používateľ */
  kto: string | null
  zdroj: ZdrojZmeny
  /** operácia (`polozka.uprav`, `zakazka.uprav`, `verzia.odosli` …); null = neznáma */
  operacia: string | null
  /** typ entity (pri dávke prvý podľa abecedy) */
  entita: string
  /** pole pri jednotlivej úprave (napr. `stav`), inak null */
  pole: string | null
  /** nová hodnota iba pri zmene stavu alebo názvu zákazky (nič iné – žiadne ceny ani osobné údaje) */
  nova: string | null
  /** počet záznamov AuditLogu v zmene */
  pocet: number
  /**
   * čoho sa zmena týka: názov položky alebo miestnosti v čase zmeny (pridanie, odstránenie, premenovanie), inak
   * dnešný názov prvej položky, sekcie, výmery alebo miestnosti dávky (ak ešte existuje), inak null – „Pridané
   * položky · „Dlažba““, „Pridaná miestnosť · „Kuchyňa““
   */
  predmet?: string | null
  /** počet rôznych položiek, sekcií a výmer v dávke (pri miestnostiach počet miestností; pri viacerých „a ďalšie“) */
  entit?: number
  /** kód konfigurátora, ktorého voľby sa zmenili (`konfig.nastav`), inak null */
  modul?: string | null
}

export type DetailZakazky = {
  zakazka: PrehladZakazky
  /** verzie, najnovšia prvá */
  verzie: PrehladVerzie[]
  /** posledné zmeny, najnovšia prvá */
  zmeny: ZmenaZakazky[]
}

const MAX_ZMIEN = 50

/**
 * Posledné zmeny zákazky z AuditLogu zoskupené po dávkach: záznamy s rovnakým `davka_id`, inak s rovnakým časom
 * a operáciou (jedna transakcia – napr. úprava viacerých polí klienta). Hodnota sa vracia iba pri zmene stavu
 * a názvu zákazky.
 */
async function zmenyZakazkyDb(zakazkaId: string, limit: number): Promise<ZmenaZakazky[]> {
  const riadky = await db().execute<{
    kedy: Date | string
    kto: string | null
    zdroj: ZdrojZmeny
    operacia: string | null
    entita: string
    pole: string | null
    nova: string | null
    pocet: number
    predmet: string | null
    entit: number
    modul: string | null
  }>(sql`
    select g.kedy, g.kto, g.zdroj, g.operacia, g.entita, g.pole, g.nova, g.pocet, g.modul, g.posledne_id,
      case when g.operacia like 'miestnost.%'
        then coalesce(g.miestnost_zaznamu, (select m.nazov from miestnost m where m.kod = g.miestnost_kod and m.verzia_id::text = g.verzia_id limit 1))
        else coalesce(
          g.predmet_zaznamu,
          (select nullif(p.predmet, '') from polozka p where p.id::text = g.prvy_id),
          (select s.nazov from sekcia s where s.id::text = g.prvy_id),
          (select v.nazov from vymera v where v.kod = g.vymera_kod and v.verzia_id::text = g.verzia_id limit 1)
        )
      end as predmet,
      case when g.operacia like 'miestnost.%' then g.miestnosti else g.entit end as entit
    from (
      select max(a.kedy) as kedy, u.meno as kto, a.zdroj,
        -- hlavná operácia dávky: miestnosť (s prepočtom konfigurátorov), potom voľby konfigurátora (s generovanými
        -- riadkami), inak prvá podľa abecedy (kolo k20 C6)
        coalesce(
          min(a.operacia) filter (where a.operacia like 'miestnost.%'),
          min(a.operacia) filter (where a.operacia = 'konfig.nastav'),
          min(a.operacia)
        ) as operacia,
        min(a.entita) as entita,
        case when count(*) = 1 then min(a.pole) end as pole,
        case when count(*) = 1 and min(a.entita) = 'zakazka' and min(a.pole) in ('stav', 'nazov')
          then min(a.nova_hodnota #>> '{}') end as nova,
        count(*)::int as pocet,
        min(a.entita_id) filter (where a.entita in ('polozka', 'sekcia')) as prvy_id,
        min(a.entita_id) filter (where a.entita = 'vymera') as vymera_kod,
        min(a.verzia_id::text) as verzia_id,
        count(distinct a.entita_id) filter (where a.entita in ('polozka', 'sekcia', 'vymera'))::int as entit,
        -- názov v čase zmeny (pridanie, odstránenie, premenovanie) – dnešný názov môže byť iný; prvý v poradí zápisu
        -- dávky (hlavný riadok dlaždice pred súčasťami) (kolo k20 C6)
        nullif((array_agg(case when a.pole is null then coalesce(a.nova_hodnota ->> 'predmet', a.stara_hodnota ->> 'predmet')
          else a.nova_hodnota #>> '{}' end order by a.id) filter (where a.entita = 'polozka' and (a.pole is null or a.pole = 'predmet')))[1], '') as predmet_zaznamu,
        nullif((array_agg(case when a.pole is null then coalesce(a.nova_hodnota ->> 'nazov', a.stara_hodnota ->> 'nazov')
          else a.nova_hodnota #>> '{}' end order by a.id) filter (where a.entita = 'miestnost' and (a.pole is null or a.pole = 'nazov')))[1], '') as miestnost_zaznamu,
        min(a.entita_id) filter (where a.entita = 'miestnost') as miestnost_kod,
        count(distinct a.entita_id) filter (where a.entita = 'miestnost')::int as miestnosti,
        min(split_part(a.entita_id, '/', 1)) filter (where a.entita = 'konfig') as modul,
        max(a.id) as posledne_id
      from ${auditLog} a left join ${pouzivatel} u on u.id = a.kto_id
      where a.zakazka_id = ${zakazkaId}::uuid
      group by coalesce(a.davka_id::text, a.kedy::text || '|' || coalesce(a.operacia, '')), u.meno, a.zdroj
      order by max(a.kedy) desc, max(a.id) desc
      limit ${limit}
    ) g
    order by g.kedy desc, g.posledne_id desc`)
  return riadky.rows.map((r) => ({
    kedy: new Date(r.kedy).toISOString(),
    kto: r.kto,
    zdroj: r.zdroj,
    operacia: r.operacia,
    entita: r.entita,
    pole: r.pole,
    nova: r.nova,
    pocet: r.pocet,
    predmet: r.predmet,
    entit: r.entit,
    modul: r.modul,
  }))
}

/** Detail zákazky (aj archivovanej); null = neexistuje. */
export async function detailZakazky(zakazkaId: string, moznosti: { zmien?: number } = {}): Promise<DetailZakazky | null> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  if (!(await pouzivatelAleboNic())) return null
  if (!jeUuid(zakazkaId)) return null
  const [riadok] = await db()
    .select({ zakazka, klient: zakazkaKlient, zmenilMeno: pouzivatel.name, firmaNazov: firma.nazov })
    .from(zakazka)
    .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazka.id))
    .leftJoin(firma, eq(firma.id, zakazka.firmaId))
    .leftJoin(pouzivatel, eq(pouzivatel.id, zakazka.zmenilId))
    .where(eq(zakazka.id, zakazkaId))
  if (!riadok) return null
  const limit = Math.max(1, Math.min(Math.trunc(moznosti.zmien ?? 12), MAX_ZMIEN))
  const [verzie, zmeny, audit] = await Promise.all([
    zoznamVerzii(zakazkaId),
    zmenyZakazkyDb(zakazkaId, limit),
    posledneZmeny(db(), [zakazkaId]).then((m) => m.get(zakazkaId)),
  ])
  const { zakazka: z, klient } = riadok
  // posledná zmena ako v Prehľade zákaziek: novší z AuditLogu a zmeny riadku zákazky
  const zmena = audit && audit.kedy >= z.zmenene ? audit : { kedy: z.zmenene, ktoMeno: riadok.zmenilMeno }
  const posledna = verzie[0] ?? null
  return {
    zakazka: {
      id: z.id,
      cislo: z.cislo,
      nazov: z.nazov,
      stav: z.stav,
      klient: {
        meno: klient?.meno || null,
        adresa: klient?.adresa || null,
        email: klient?.email || null,
        telefon: klient?.telefon || null,
        ico: klient?.ico || null,
        dic: klient?.dic || null,
        icDph: klient?.icDph || null,
        vies: klient?.vies ?? null,
      },
      firma: { id: z.firmaId, nazov: nazovFirmy({ nazov: riadok.firmaNazov ?? '' }) },
      verzia: posledna ? { id: posledna.id, cislo: posledna.cislo, stav: posledna.stav, uzamknuta: posledna.uzamknuta !== null } : null,
      pocetVerzii: verzie.length,
      sumy: posledna?.sumy ?? null,
      zmenene: { kedy: zmena.kedy.toISOString(), kto: zmena.ktoMeno },
      archivovana: z.archivovanaKedy?.toISOString() ?? null,
      verziaRiadku: z.verziaRiadku,
      aiPovolene: z.aiPovolene,
    },
    verzie,
    zmeny,
  }
}
