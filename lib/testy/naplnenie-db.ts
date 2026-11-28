/**
 * Pomocníci DB testov naplnenia konfigurátorov D3 (10, 12, 14, 18 – iba pre testy nad testovacou databázou): vzorová
 * zákazka s naplnenými 01 – 05, položky a ceny modulu, snímka tabuliek, ktoré naplnenie mení, aktívna definícia a voľby
 * nad ňou so snímkou cien z databázy (`cenyKatalogovDb`), rozpočet vzorovej zákazky a odhad volieb ako v zákazke.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from '@/lib/data/jadro/definicie'
import { naplnSpravu } from '@/lib/data/jadro/naplnenie-spravy'
import { nacitajVerziu, type NacitanaVerzia } from '@/lib/data/jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { poslednaVerzia, VZOR_ZAKAZKA_ID } from '@/lib/data/jadro/zakazky'
import { citajSubor } from './data'

/** Čistá databáza, vzorová zákazka a naplnenie 01 – 05 (prázdny register); vráti výsledok naplnenia. */
export async function pripravVzorDb() {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  return naplnSpravu(db(), { register: [] })
}

/** Položky cenníka modulu (poradie id). */
export const polozkyModulu = (modul: string) => db().select().from(katalogPolozka).where(eq(katalogPolozka.modulKod, modul)).orderBy(asc(katalogPolozka.id))

/** Jedna položka cenníka modulu podľa názvu (musí byť práve jedna). */
export async function polozkaDb(modul: string, nazov: string) {
  const r = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, modul), eq(katalogPolozka.nazov, nazov)))
  if (r.length !== 1) throw new Error(`${modul}: „${nazov}“ je v cenníku ${r.length}-krát.`)
  return r[0]!
}

/** Záznamy ceny položky. */
export const cenyDb = (id: string) => db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id))

/** Prirážka konfigurátora v rozpočte zákazky. */
export function prirazkaV(r: Pick<Rozpocet, 'moduly'>, kod: string): string {
  const m = r.moduly.find((x) => x.kod === kod)
  if (!m) throw new Error(`Zákazka nemá modul ${kod}.`)
  return m.prirazka
}

/** Stav tabuliek, ktoré naplnenie mení (druhé naplnenie ho nesmie zmeniť). */
export async function snimkaTabuliek() {
  return {
    katalog: await db().select().from(katalogPolozka).orderBy(asc(katalogPolozka.id)),
    ceny: await db().select().from(katalogCena).orderBy(asc(katalogCena.id)),
    definicie: await db().select().from(konfiguratorDefinicia).orderBy(asc(konfiguratorDefinicia.id)),
    moduly: await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.modulKod)),
    sablony: await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.id)),
    audit: (await db().execute<{ n: number }>(sql`select count(*)::int n from audit_log where operacia = 'sprava.naplnenie'`)).rows[0]!.n,
  }
}

/** Aktívna definícia modulu (id a dáta); chýba = výnimka. */
export async function aktivnaDefinicia(kod: string): Promise<{ id: string; def: DefiniciaKonfiguratora }> {
  const id = (await aktivneDefinicieDb(db(), [kod]))[kod]
  if (!id) throw new Error(`Modul ${kod} nemá aktívnu definíciu.`)
  return { id, def: (await nacitajDefinicie(db(), [id]))[id]! }
}

/** Aktívne definície všetkých modulov, ktoré ju majú (kód → definícia). */
export async function aktivneDefinicie(kody: readonly string[]): Promise<Record<string, DefiniciaKonfiguratora>> {
  const ids = await aktivneDefinicieDb(db(), kody)
  const defs = await nacitajDefinicie(db(), Object.values(ids))
  return Object.fromEntries(Object.entries(ids).map(([kod, id]) => [kod, defs[id]!]))
}

/** Prázdne voľby nad aktívnou definíciou so snímkou cien z databázy. */
export async function prazdnyKonfigDb(kod: string): Promise<{ def: DefiniciaKonfiguratora; konfig: KonfigModulu }> {
  const { id, def } = await aktivnaDefinicia(kod)
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def))
  return { def, konfig: { definiciaId: id, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny } }
}

/** Odhad volieb ako v zákazke (snímka cien volieb z databázy, prirážka modulu). */
export function odhadDb(def: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[], prirazka: string) {
  return odhadVolieb({ definicia: def, konfig: { ...konfig, ceny: snimkaVolieb(def, konfig, konfig.ceny) }, miestnosti: [...miestnosti], vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {}, prirazka, sadzbaDph: '0.23' })
}

/** Posledná verzia vzorovej zákazky (rozpočet s miestnosťami a modulmi). */
export async function vzorovaZakazka(): Promise<NacitanaVerzia['rozpocet'] & Rozpocet> {
  const v = await poslednaVerzia(db(), VZOR_ZAKAZKA_ID)
  return ((await nacitajVerziu(db(), v!.id)) as NacitanaVerzia).rozpocet
}
