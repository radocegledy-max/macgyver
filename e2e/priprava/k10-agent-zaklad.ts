/**
 * Pomocníci E2E kola k10 / agent (vedúci): skripty firmy priamo v testovacej DB a ich upratanie, pravidlá „zvyčajne
 * aj“. Testy po sebe upracú skripty s predponou svojho testu.
 */
import { sql } from 'drizzle-orm'
import type { KrokSkriptu } from '../../lib/agent/kroky'
import { sDatabazou } from './k4-sprava'

/** Skript priamo v DB (aktívny, pôvod „rucne“); vráti id. */
export async function zalozSkript(nazov: string, kroky: KrokSkriptu[], moznosti: { frazy?: string[]; popis?: string; aktivny?: boolean } = {}): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into agent_skript (nazov, popis, frazy, kroky, aktivny)
      values (${nazov}, ${moznosti.popis ?? ''}, array(select jsonb_array_elements_text(${JSON.stringify(moznosti.frazy ?? [])}::jsonb)), ${JSON.stringify(kroky)}::jsonb, ${moznosti.aktivny ?? true})
      returning id`)
    return r.rows[0]!.id
  })
}

/** Zmaže skripty, ktorých názov začína `predpona` (úlohy si nechajú záznam bez odkazu). */
export async function upracSkripty(predpona: string): Promise<void> {
  await sDatabazou((db) => db.execute(sql`delete from agent_skript where nazov like ${`${predpona.replace(/[\\%_]/g, (z) => `\\${z}`)}%`}`))
}

/** Pravidlo „zvyčajne aj“ priamo v DB (k položke A pridať B s pevným množstvom); vráti id. */
export async function zalozPravidloZvycajne(modul: string, akId: string, pridatId: string, mnozstvo = '1'): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into agent_pravidlo (modul_kod, ak_katalog_polozka_id, pridat_katalog_polozka_id, pravidlo, pocet, z)
      values (${modul}, ${akId}, ${pridatId}, ${JSON.stringify({ druh: 'pevne', mnozstvo })}::jsonb, 5, 6)
      returning id`)
    return r.rows[0]!.id
  })
}

/** Počet položiek konfigurátora v poslednej verzii zákazky s týmto názvom. */
export async function pocetPoloziekModulu(nazovZakazky: string, modul: string): Promise<number> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ n: number }>(sql`
      select count(p.id)::int as n from zakazka z
      join verzia_rozpoctu v on v.zakazka_id = z.id
      join modul m on m.verzia_id = v.id and m.kod = ${modul}
      left join polozka p on p.modul_id = m.id
      where z.nazov = ${nazovZakazky} and v.cislo = (select max(cislo) from verzia_rozpoctu where zakazka_id = z.id)`)
    return r.rows[0]?.n ?? 0
  })
}
