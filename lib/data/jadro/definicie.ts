/**
 * Revízie definícií dynamických konfigurátorov z databázy (`konfigurator_definicia`) a aktívne revízie modulov
 * (`nastavenie_modulu.definicia_id`). Bez kontroly oprávnení – volá ich strážca v `ulozDavkuDb`, čítanie pre stránky
 * (lib/data/konfigurator.ts, lib/data/rozpocet.ts), seed a testy.
 */
import { asc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik/cena'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { vlastnyPredaj } from '@/lib/kalkulacia/konfigurator/ceny'
import type { DefiniciaKonfiguratora, PolozkaDefinicie, SablonaMiestnosti, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaSchema } from '@/lib/konfigurator/dynamicky/definicia'
import { kanonickeN } from './prevod'

/** Popis ceny „príklad“ zo seedu (`definicie-seed.ts`) – podľa neho rozhranie ukáže štítok „príklad – overte“. */
export const POPIS_PRIKLADU_CENY = 'Príklad z ukážky konfigurátora – overte'

/** Načítaná revízia: dokument (prešiel schémou) a údaje riadku. */
export type ReviziaDefinicie = {
  id: Uuid
  modulKod: string
  revizia: number
  definicia: DefiniciaKonfiguratora
  verziaRiadku: number
  zmenene: Date
}

/**
 * Revízie podľa id. Dokument, ktorý neprejde schémou alebo nepatrí kódu svojho modulu, sa vynechá (strážca ho potom
 * berie ako neexistujúci a dávku odmietne) – dáta v DB zapisuje iba Správa po `overDefiniciu`.
 */
export async function nacitajRevizie(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<Uuid, ReviziaDefinicie>> {
  const mapa = new Map<Uuid, ReviziaDefinicie>()
  if (ids.length === 0) return mapa
  const riadky = await tx.select().from(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.id, [...new Set(ids)]))
  for (const r of riadky) {
    const v = definiciaSchema.safeParse(r.dokument)
    if (!v.success || v.data.modulKod !== r.modulKod) continue
    mapa.set(r.id, { id: r.id, modulKod: r.modulKod, revizia: r.revizia, definicia: v.data, verziaRiadku: r.verziaRiadku, zmenene: r.zmenene })
  }
  return mapa
}

/** Definície podľa id (pre generátor, zosúladenie a strážcu). */
export async function nacitajDefinicie(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Record<Uuid, DefiniciaKonfiguratora>> {
  return Object.fromEntries([...(await nacitajRevizie(tx, ids))].map(([id, r]) => [id, r.definicia]))
}

/**
 * Aktívne revízie konfigurátorov podľa kódu modulu (`nastavenie_modulu.definicia_id`); modul bez riadku nastavenia
 * alebo bez definície v zozname nie je. `kody` = iba tieto moduly.
 */
export async function aktivneDefinicieDb(tx: DbAleboTransakcia, kody?: readonly string[]): Promise<Record<string, Uuid>> {
  if (kody && kody.length === 0) return {}
  const riadky = await tx
    .select({ modulKod: nastavenieModulu.modulKod, definiciaId: nastavenieModulu.definiciaId })
    .from(nastavenieModulu)
    .where(kody ? inArray(nastavenieModulu.modulKod, [...kody]) : isNotNull(nastavenieModulu.definiciaId))
  return Object.fromEntries(riadky.filter((r) => r.definiciaId !== null).map((r) => [r.modulKod, r.definiciaId as Uuid]))
}

/**
 * Predvolené prirážky modulov (Správa → Konfigurátory, inak z Nastavení; bez nich 0,2) podľa kódu modulu – položka
 * s vlastnou cenou sa porovnáva s nimi (`vlastnyPredaj`).
 */
async function prirazkyModulovDb(tx: DbAleboTransakcia, kody: readonly (string | null)[]): Promise<{ modul: (kod: string | null) => Cislo }> {
  const [z] = await tx.select({ p: nastavenia.predvolenaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  const zaklad = z ? d(z.p).toFixed() : '0.2'
  const zname = kody.filter((k): k is string => k !== null)
  const riadky = zname.length === 0 ? [] : await tx.select({ kod: nastavenieModulu.modulKod, p: nastavenieModulu.predvolenaPrirazka }).from(nastavenieModulu).where(inArray(nastavenieModulu.modulKod, zname))
  const mapa = new Map(riadky.filter((r) => r.p !== null).map((r) => [r.kod, d(r.p as string).toFixed()]))
  return { modul: (kod) => (kod === null ? zaklad : (mapa.get(kod) ?? zaklad)) }
}

/**
 * Aktuálne ceny položiek cenníka ako snímka pre voľby (`SnimkaCeny`): posledná platná cena k dátumu; „príklad“ = cena
 * zo seedu (zdroj `rucne` s popisom príkladu), kým Admin nezadá novú; názov položky (riadok materiálu). Položka bez
 * ceny má ceny null.
 *
 * `predaj` (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.3) = `predaj_mj` platného záznamu, iba keď položka má vlastnú
 * cenu: záznam bez cenníkovej ceny, s nákupom > 0 a predajom iným než round4(nákup × (1 + predvolená prirážka modulu
 * položky)) – prirážka podľa `moznosti.prirazka`, inak z nastavení modulu položky. Snímka volieb ho nechá iba pri
 * definícii s `predajZCennika` (`snimkaVolieb`), preto voľby 01 – 03 ostávajú bez zmeny.
 */
export async function cenyKatalogovDb(
  tx: DbAleboTransakcia,
  ids: readonly string[],
  datum: string = dnesnyDatum(),
  moznosti: { prirazka?: Cislo } = {},
): Promise<{ ceny: Record<Uuid, SnimkaCeny>; polozky: Record<Uuid, PolozkaDefinicie> }> {
  if (ids.length === 0) return { ceny: {}, polozky: {} }
  const polozky = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, aktivna: katalogPolozka.aktivna, modulKod: katalogPolozka.modulKod })
    .from(katalogPolozka)
    .where(inArray(katalogPolozka.id, [...ids]))
  const prirazky = moznosti.prirazka === undefined ? await prirazkyModulovDb(tx, [...new Set(polozky.map((p) => p.modulKod))]) : null
  const ceny = await tx
    .select()
    .from(katalogCena)
    .where(inArray(katalogCena.katalogPolozkaId, [...ids]))
  const podla = new Map<string, typeof ceny>()
  for (const c of ceny) podla.set(c.katalogPolozkaId, [...(podla.get(c.katalogPolozkaId) ?? []), c])
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const p of polozky) {
    const c = aktualnaCena((podla.get(p.id) ?? []).map((x) => ({ ...x, vytvorene: x.vytvorene.toISOString() })), datum)
    const nakupMj = kanonickeN(c?.nakupMj ?? null)
    const cennikovaCena = kanonickeN(c?.cennikovaCena ?? null)
    const prirazka = moznosti.prirazka ?? (prirazky as { modul: (kod: string | null) => Cislo }).modul(p.modulKod)
    const predaj = vlastnyPredaj({ nakupMj, cennikovaCena, predajMj: kanonickeN(c?.predajMj ?? null) }, prirazka)
    out[p.id] = {
      nakupMj,
      cennikovaCena,
      rabat: kanonickeN(c?.rabat ?? null),
      platnostOd: c?.platnostOd ?? null,
      priklad: c?.zdroj === 'rucne' && c.zdrojPopis === POPIS_PRIKLADU_CENY,
      // predaj položky s vlastnou cenou (riadok `own` pri `predajZCennika`)
      ...(predaj !== null ? { predaj } : {}),
      // názov do riadku materiálu (`{ material: true }`); snímka volieb si ho nechá iba tam (`snimkaVolieb`)
      nazov: p.nazov,
    }
  }
  return { ceny: out, polozky: Object.fromEntries(polozky.map((p) => [p.id, { nazov: p.nazov, mj: p.mj, aktivna: p.aktivna }])) }
}

/** Aktívne šablóny miestností v poradí (čipy v kroku 2 a v konfigurátore). */
export async function sablonaMiestnostiDb(tx: DbAleboTransakcia): Promise<SablonaMiestnosti[]> {
  const riadky = await tx
    .select()
    .from(sablonaMiestnosti)
    .where(eq(sablonaMiestnosti.aktivna, true))
    .orderBy(asc(sablonaMiestnosti.poradie), sql`${sablonaMiestnosti.nazov} collate "sk-x-icu"`, asc(sablonaMiestnosti.kod))
  return riadky.map((r) => ({
    id: r.id,
    kod: r.kod,
    nazov: r.nazov,
    poradie: r.poradie,
    dlzka: kanonickeN(r.dlzka),
    sirka: kanonickeN(r.sirka),
    dvere: r.dvere,
    okna: r.okna,
    znacky: [...r.znacky],
    vNovejZakazke: r.vNovejZakazke,
  }))
}
