import { inArray, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '../klient.ts'
import { nastavenieModulu } from '../schema/sprava.ts'

/**
 * Konfigurátor bez definície v testoch (docs/KOLO-K17.md K6, docs/KONFIGURATOR-REZIA.md §6.2): po k17 má definíciu
 * každý modul 01 – 18, generický (tabuľkový) konfigurátor ostáva pre modul bez nej. Test, ktorý ho skúša, modulom
 * dočasne zruší ukazovateľ aktívnej definície (`nastavenie_modulu.definicia_id = null` – revízie ostávajú) a po sebe
 * vráti pôvodný. Zákazka, ktorej modul ešte nemá voľby, je potom v Skladaní, výmerách aj v agentovi tabuľková;
 * zákazka s voľbami ostáva na svojej pripnutej revízii.
 *
 * ```ts
 * // Vitest (DB): vzor `docasnaPolozkaCennika`
 * const obnov = await bezDefinicie(db(), ['rezijne-naklady'])
 * try { … } finally { await obnov() }
 * // E2E: e2e/priprava/bez-definicie.ts (test.beforeAll / test.afterAll)
 * ```
 *
 * Bezpečné iba preto, že DB testy aj E2E bežia za sebou (`fileParallelism: false`, `workers: 1`). Modul, ktorý
 * definíciu nemá, sa nemení; obnova vráti iba ukazovatele, ktoré funkcia zrušila.
 */
export async function bezDefinicie(databaza: DbAleboTransakcia, kody: readonly string[]): Promise<() => Promise<void>> {
  const zrusene = await zrusDefinicie(databaza, kody)
  return () => vratDefinicie(databaza, zrusene)
}

/** Ukazovatele, ktoré `zrusDefinicie` zrušila (modul a jeho pôvodná aktívna revízia). */
export type ZruseneDefinicie = readonly { modulKod: string; definiciaId: string }[]

/** Zruší ukazovatele aktívnej definície modulov `kody` (modul bez definície sa nemení); vráti, čo zrušila. */
export async function zrusDefinicie(databaza: DbAleboTransakcia, kody: readonly string[]): Promise<ZruseneDefinicie> {
  if (kody.length === 0) return []
  const riadky = await databaza
    .select({ modulKod: nastavenieModulu.modulKod, definiciaId: nastavenieModulu.definiciaId })
    .from(nastavenieModulu)
    .where(inArray(nastavenieModulu.modulKod, [...kody]))
  const zrusene = riadky.flatMap((r) => (r.definiciaId === null ? [] : [{ modulKod: r.modulKod, definiciaId: r.definiciaId }]))
  if (zrusene.length > 0) {
    await databaza
      .update(nastavenieModulu)
      .set({ definiciaId: null })
      .where(inArray(nastavenieModulu.modulKod, zrusene.map((r) => r.modulKod)))
  }
  return zrusene
}

/** Vráti ukazovatele, ktoré zrušila `zrusDefinicie`. */
export async function vratDefinicie(databaza: DbAleboTransakcia, zrusene: ZruseneDefinicie): Promise<void> {
  for (const r of zrusene) await databaza.execute(sql`update nastavenie_modulu set definicia_id = ${r.definiciaId}::uuid where modul_kod = ${r.modulKod}`)
}

/**
 * Poistka globálnej prípravy E2E: modulom, ktoré majú revíziu definície, ale nie ukazovateľ (spadnutý beh bez obnovy
 * `bezDefinicie` – naplnenie ho nezaloží znova, lebo revíziu má), nastaví ukazovateľ na poslednú revíziu. Vráti kódy
 * opravených modulov.
 */
export async function obnovUkazovateleDefinicii(databaza: DbAleboTransakcia): Promise<string[]> {
  const r = await databaza.execute<{ modul_kod: string }>(sql`
    update nastavenie_modulu n set definicia_id = d.id
    from (select distinct on (modul_kod) id, modul_kod from konfigurator_definicia order by modul_kod, revizia desc) d
    where n.modul_kod = d.modul_kod and n.definicia_id is null
    returning n.modul_kod`)
  return r.rows.map((x) => x.modul_kod).sort()
}

/**
 * Id položiek cenníka, ktoré založilo naplnenie Správy (`sprava.naplnenie` – nové položky konfigurátorov 01 – 18),
 * voliteľne iba modulu `modulKod`. Testy, ktoré rátajú položky cenníka, ich odrátajú – nezávisia tak od toho, čo pridajú
 * definície konfigurátorov 06 – 18 (docs/KOLO-K17.md K4).
 */
export async function polozkyZNaplnenia(databaza: DbAleboTransakcia, modulKod?: string): Promise<Set<string>> {
  const r = await databaza.execute<{ id: string }>(sql`
    select k.id from katalog_polozka k
    where (${modulKod ?? null}::text is null or k.modul_kod = ${modulKod ?? null}::text)
      and exists (select 1 from audit_log a where a.entita = 'katalog_polozka' and a.entita_id = k.id::text and a.pole is null and a.operacia = 'sprava.naplnenie')`)
  return new Set(r.rows.map((x) => x.id))
}
