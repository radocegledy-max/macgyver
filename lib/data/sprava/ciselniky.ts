/**
 * Číselníky v databáze: merné jednotky, šablóny sekcií konfigurátorov (podľa modulu) a šablóny miestností – zoznam,
 * založenie, úprava (aj deaktivácia), poradie a zmazanie nepoužitého záznamu (použitý sa iba deaktivuje – existujúce
 * dáta ostávajú). Premenovanie šablóny sekcie premenuje aj sekciu položiek cenníka modulu (inak by vypadli zo sekcie).
 * Šablóna miestnosti má aj predvolené rozmery, dvere, okná, značky a „v novej zákazke“ (čipy kroku 2, kolo k7).
 * Bez kontroly oprávnení; AuditLog: entity `merna_jednotka`, `sablona_sekcie`, `sablona_miestnosti` (zmazanie =
 * pole null, stará hodnota celý záznam, nová null; polia šablóny miestností `kod`, `nazov`, `aktivna`, `dlzka`,
 * `sirka`, `dvere`, `okna`, `znacky`, `vNovejZakazke`).
 */
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { rovnakaMj } from '@/lib/cennik'
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogPolozka, mernaJednotka, polozka, sablonaMiestnosti, sablonaSekcie } from '@/lib/db/schema'
import { plural } from '@/lib/kalkulacia/format'
import type { Cislo } from '@/lib/kalkulacia'
import type { MernaJednotka, SablonaMiestnosti, SablonaSekcie } from '@/lib/sprava/typy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { aktivneDefinicieDb, nacitajDefinicie } from '../jadro/definicie'
import { kanonickeN } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { pouzitieSekcieVDefinicii, vetaPouzitiaSekcie } from './pouzitie-sekcie'
import { indexModulu, menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

/**
 * Nové poradie podľa zoznamu kľúčov: uvedené dostanú 1…n v danom poradí, ostatné idú za ne v pôvodnom poradí.
 * Vráti zmeny poradia (kľúč, staré, nové). Neznámy kľúč → `neplatne`.
 */
export function novePoradie(existujuce: readonly { kluc: string; poradie: number }[], zoznam: readonly string[]): { kluc: string; stare: number; nove: number }[] {
  const podla = new Map(existujuce.map((e) => [e.kluc, e]))
  const nezname = zoznam.filter((k) => !podla.has(k))
  if (nezname.length > 0) throw new ChybaDat('neplatne', 'Poradie obsahuje záznam, ktorý neexistuje – načítajte stránku znova.')
  const uvedene = [...new Set(zoznam)]
  const ostatne = [...existujuce].filter((e) => !uvedene.includes(e.kluc)).sort((a, b) => a.poradie - b.poradie)
  return [...uvedene, ...ostatne.map((e) => e.kluc)]
    .map((kluc, i) => ({ kluc, stare: (podla.get(kluc) as { poradie: number }).poradie, nove: i + 1 }))
    .filter((z) => z.stare !== z.nove)
}

// ---------------------------------------------------------------------------------------------------------------
// Merné jednotky
// ---------------------------------------------------------------------------------------------------------------

export async function zoznamMernychJednotiekDb(tx: DbAleboTransakcia, moznosti: { ibaAktivne?: boolean } = {}): Promise<MernaJednotka[]> {
  const riadky = await tx
    .select()
    .from(mernaJednotka)
    .where(moznosti.ibaAktivne ? eq(mernaJednotka.aktivna, true) : undefined)
    .orderBy(asc(mernaJednotka.poradie), sql`${mernaJednotka.znacka} collate "sk-x-icu"`)
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))
  return riadky.map((r) => ({ znacka: r.znacka, nazov: r.nazov, poradie: r.poradie, aktivna: r.aktivna, verziaRiadku: r.verziaRiadku, zmenene: zmenene(r, mena) }))
}

export async function zalozMernuJednotkuDb(tx: DbAleboTransakcia, v: { znacka: string; nazov: string }, k: KontextZapisu): Promise<string> {
  const [x] = await tx.select({ znacka: mernaJednotka.znacka }).from(mernaJednotka).where(sql`lower(${mernaJednotka.znacka}) = lower(${v.znacka})`)
  if (x) throw new ChybaDat('konflikt', `Merná jednotka „${x.znacka}“ už v číselníku je.`, { pole: 'znacka', konflikt: 'duplicita' })
  const [m] = await tx.select({ max: sql<number>`coalesce(max(${mernaJednotka.poradie}), 0)::int` }).from(mernaJednotka)
  const poradie = (m?.max ?? 0) + 1
  await tx.insert(mernaJednotka).values({ znacka: v.znacka, nazov: v.nazov, poradie, zmenilId: k.ktoId })
  await zapisAudit(tx, [zaznamSpravy(k, 'merna_jednotka', v.znacka, null, null, { znacka: v.znacka, nazov: v.nazov, poradie, aktivna: true })])
  return v.znacka
}

/** Úprava názvu alebo aktívnosti MJ (značka sa nemení). Vráti novú verziu riadku. */
export async function upravMernuJednotkuDb(
  tx: DbAleboTransakcia,
  znacka: string,
  zmeny: { nazov?: string; aktivna?: boolean },
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<number> {
  const [r] = await tx.select().from(mernaJednotka).where(eq(mernaJednotka.znacka, znacka)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Merná jednotka neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Mernú jednotku „${r.znacka}“`)
  const nove: { nazov?: string; aktivna?: boolean } = {}
  const audit: ZaznamAuditu[] = []
  for (const pole of ['nazov', 'aktivna'] as const) {
    const h = zmeny[pole]
    if (h === undefined || h === r[pole]) continue
    ;(nove as Record<string, unknown>)[pole] = h
    audit.push(zaznamSpravy(k, 'merna_jednotka', znacka, pole, r[pole], h))
  }
  if (audit.length === 0) return r.verziaRiadku
  const [u] = await tx.update(mernaJednotka).set({ ...nove, zmenilId: k.ktoId }).where(eq(mernaJednotka.znacka, znacka)).returning({ verziaRiadku: mernaJednotka.verziaRiadku })
  await zapisAudit(tx, audit)
  return u!.verziaRiadku
}

/**
 * Počet položiek cenníka a zákaziek s touto MJ (porovnanie ako v konfigurátore: „m²“ = „m2“, veľkosť písmen,
 * bodka). Rozlišuje iba odlišné hodnoty MJ, nie riadky – dotaz ostáva malý aj pri veľkých zákazkách.
 */
async function pouzitieMj(tx: DbAleboTransakcia, znacka: string): Promise<{ cennik: number; zakazky: number }> {
  const [vCenniku, vZakazkach] = await Promise.all([
    tx.select({ mj: katalogPolozka.mj, pocet: sql<number>`count(*)::int` }).from(katalogPolozka).groupBy(katalogPolozka.mj),
    tx.select({ mj: polozka.mj, pocet: sql<number>`count(*)::int` }).from(polozka).groupBy(polozka.mj),
  ])
  const spolu = (riadky: readonly { mj: string; pocet: number }[]) => riadky.filter((r) => rovnakaMj(r.mj, znacka)).reduce((s, r) => s + r.pocet, 0)
  return { cennik: spolu(vCenniku), zakazky: spolu(vZakazkach) }
}

/**
 * Zmaže MJ, ktorú nepoužíva žiadna položka cenníka ani zákazky. Použitá → `neplatne` (deaktivujte ju – nové položky
 * ju neponúknu, existujúce ostanú).
 */
export async function zmazMernuJednotkuDb(tx: DbAleboTransakcia, znacka: string, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(mernaJednotka).where(eq(mernaJednotka.znacka, znacka)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Merná jednotka neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Mernú jednotku „${r.znacka}“`)
  const p = await pouzitieMj(tx, r.znacka)
  if (p.cennik + p.zakazky > 0) {
    const kde = [p.cennik ? `${plural(p.cennik, 'položka', 'položky', 'položiek')} cenníka` : '', p.zakazky ? `${plural(p.zakazky, 'položka', 'položky', 'položiek')} zákaziek` : '']
    throw new ChybaDat('neplatne', `Jednotku „${r.znacka}“ používa ${kde.filter(Boolean).join(' a ')} – nedá sa zmazať, môžete ju deaktivovať.`)
  }
  await tx.delete(mernaJednotka).where(eq(mernaJednotka.znacka, znacka))
  await zapisAudit(tx, [zaznamSpravy(k, 'merna_jednotka', znacka, null, { znacka: r.znacka, nazov: r.nazov, poradie: r.poradie, aktivna: r.aktivna }, null)])
}

export async function zoradMerneJednotkyDb(tx: DbAleboTransakcia, znacky: readonly string[], k: KontextZapisu): Promise<number> {
  const riadky = await tx.select({ kluc: mernaJednotka.znacka, poradie: mernaJednotka.poradie }).from(mernaJednotka)
  const zmeny = novePoradie(riadky, znacky)
  for (const z of zmeny) await tx.update(mernaJednotka).set({ poradie: z.nove, zmenilId: k.ktoId }).where(eq(mernaJednotka.znacka, z.kluc))
  await zapisAudit(tx, zmeny.map((z) => zaznamSpravy(k, 'merna_jednotka', z.kluc, 'poradie', z.stare, z.nove)))
  return zmeny.length
}

// ---------------------------------------------------------------------------------------------------------------
// Šablóny sekcií
// ---------------------------------------------------------------------------------------------------------------

/** Aktívne definície konfigurátorov podľa kódu modulu (konfigurátor bez definície v mape nie je). */
async function aktivneDefinicieModulovDb(tx: DbAleboTransakcia, kody?: readonly string[]) {
  const aktivne = await aktivneDefinicieDb(tx, kody)
  const definicie = await nacitajDefinicie(tx, Object.values(aktivne))
  return new Map(Object.entries(aktivne).flatMap(([kod, id]) => (definicie[id] ? [[kod, definicie[id]] as const] : [])))
}

/**
 * Šablóny sekcií (všetkých modulov alebo jedného) v poradí modulov a šablóny, s počtom položiek cenníka v sekcii a tým,
 * čo do nej v aktívnej definícii konfigurátora posiela riadky (kolo k24 b-A3 – `pouzitie`).
 */
export async function zoznamSablonSekciiDb(tx: DbAleboTransakcia, modulKod?: string): Promise<SablonaSekcie[]> {
  const riadky = await tx
    .select()
    .from(sablonaSekcie)
    .where(modulKod ? eq(sablonaSekcie.modulKod, modulKod) : undefined)
    .orderBy(asc(sablonaSekcie.poradie), sql`${sablonaSekcie.nazov} collate "sk-x-icu"`)
  const pocty = await tx
    .select({ modulKod: katalogPolozka.modulKod, kluc: sql<string>`lower(btrim(${katalogPolozka.sekcia}))`, pocet: sql<number>`count(*)::int` })
    .from(katalogPolozka)
    .where(modulKod ? eq(katalogPolozka.modulKod, modulKod) : undefined)
    .groupBy(katalogPolozka.modulKod, sql`lower(btrim(${katalogPolozka.sekcia}))`)
  const pocet = new Map(pocty.map((p) => [`${p.modulKod}\u0000${p.kluc}`, p.pocet]))
  const definicie = await aktivneDefinicieModulovDb(tx, modulKod ? [modulKod] : undefined)
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))
  return riadky
    .map((r) => ({
      id: r.id,
      modulKod: r.modulKod,
      nazov: r.nazov,
      poradie: r.poradie,
      aktivna: r.aktivna,
      pocetPoloziek: pocet.get(`${r.modulKod}\u0000${klucSekcie(r.nazov)}`) ?? 0,
      pouzitie: pouzitieSekcieVDefinicii(definicie.get(r.modulKod), r.nazov),
      verziaRiadku: r.verziaRiadku,
      zmenene: zmenene(r, mena),
    }))
    .sort((a, b) => indexModulu(a.modulKod) - indexModulu(b.modulKod))
}

async function overNazovSekcie(tx: DbAleboTransakcia, modulKod: string, nazov: string, okrem?: string): Promise<void> {
  const podmienka = and(eq(sablonaSekcie.modulKod, modulKod), sql`lower(${sablonaSekcie.nazov}) = lower(${nazov})`, okrem ? ne(sablonaSekcie.id, okrem) : undefined)
  const [x] = await tx.select({ nazov: sablonaSekcie.nazov, aktivna: sablonaSekcie.aktivna }).from(sablonaSekcie).where(podmienka)
  if (x) throw new ChybaDat('konflikt', `Sekcia „${x.nazov}“ už v šablóne konfigurátora je${x.aktivna ? '' : ' (neaktívna – stačí ju znova zapnúť)'}.`, { pole: 'nazov', konflikt: 'duplicita' })
}

export async function zalozSablonuSekcieDb(tx: DbAleboTransakcia, v: { modulKod: string; nazov: string }, k: KontextZapisu): Promise<string> {
  await overNazovSekcie(tx, v.modulKod, v.nazov)
  const [m] = await tx.select({ max: sql<number>`coalesce(max(${sablonaSekcie.poradie}), 0)::int` }).from(sablonaSekcie).where(eq(sablonaSekcie.modulKod, v.modulKod))
  const poradie = (m?.max ?? 0) + 1
  const [r] = await tx.insert(sablonaSekcie).values({ modulKod: v.modulKod, nazov: v.nazov, poradie, zmenilId: k.ktoId }).returning({ id: sablonaSekcie.id })
  await zapisAudit(tx, [zaznamSpravy(k, 'sablona_sekcie', r!.id, null, null, { modulKod: v.modulKod, nazov: v.nazov, poradie, aktivna: true })])
  return r!.id
}

/**
 * Úprava šablóny sekcie (názov, aktívna). Premenovanie premenuje aj sekciu položiek cenníka modulu s pôvodným názvom
 * (bez ohľadu na veľkosť písmen). Vráti novú verziu riadku, počet premenovaných položiek cenníka a pri premenovaní
 * modul so starým a novým názvom – definíciu konfigurátora premenuje volajúci v tej istej transakcii
 * (`premenujSekciuVDefiniciiDb`, kolo k23 b-A2).
 */
export async function upravSablonuSekcieDb(
  tx: DbAleboTransakcia,
  id: string,
  zmeny: { nazov?: string; aktivna?: boolean },
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<{ verziaRiadku: number; premenovanePolozky: number; premenovanie: { modulKod: string; stara: string; nova: string } | null }> {
  const [r] = await tx.select().from(sablonaSekcie).where(eq(sablonaSekcie.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Sekcia šablóny neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Sekciu „${r.nazov}“`)
  const nove: { nazov?: string; aktivna?: boolean } = {}
  const audit: ZaznamAuditu[] = []
  if (zmeny.nazov !== undefined && zmeny.nazov !== r.nazov) {
    if (klucSekcie(zmeny.nazov) !== klucSekcie(r.nazov)) await overNazovSekcie(tx, r.modulKod, zmeny.nazov, id)
    nove.nazov = zmeny.nazov
    audit.push(zaznamSpravy(k, 'sablona_sekcie', id, 'nazov', r.nazov, zmeny.nazov))
  }
  if (zmeny.aktivna !== undefined && zmeny.aktivna !== r.aktivna) {
    nove.aktivna = zmeny.aktivna
    audit.push(zaznamSpravy(k, 'sablona_sekcie', id, 'aktivna', r.aktivna, zmeny.aktivna))
  }
  if (audit.length === 0) return { verziaRiadku: r.verziaRiadku, premenovanePolozky: 0, premenovanie: null }
  const [u] = await tx.update(sablonaSekcie).set({ ...nove, zmenilId: k.ktoId }).where(eq(sablonaSekcie.id, id)).returning({ verziaRiadku: sablonaSekcie.verziaRiadku })
  let premenovanePolozky = 0
  if (nove.nazov !== undefined) {
    const polozky = await tx
      .update(katalogPolozka)
      .set({ sekcia: nove.nazov, zmenilId: k.ktoId })
      .where(and(eq(katalogPolozka.modulKod, r.modulKod), sql`lower(btrim(${katalogPolozka.sekcia})) = ${klucSekcie(r.nazov)}`))
      .returning({ id: katalogPolozka.id, sekcia: katalogPolozka.sekcia })
    premenovanePolozky = polozky.length
    for (const p of polozky) audit.push(zaznamSpravy(k, 'katalog_polozka', p.id, 'sekcia', r.nazov, nove.nazov))
  }
  await zapisAudit(tx, audit)
  return { verziaRiadku: u!.verziaRiadku, premenovanePolozky, premenovanie: nove.nazov !== undefined ? { modulKod: r.modulKod, stara: r.nazov, nova: nove.nazov } : null }
}

/**
 * Zmaže sekciu šablóny, v ktorej nie je žiadna položka cenníka modulu a do ktorej nič v aktívnej definícii konfigurátora
 * neposiela riadky (sekcie existujúcich zákaziek sú ich kópie a ostávajú). S položkami → `neplatne` (presuňte ich alebo
 * sekciu deaktivujte); s krokom, dlaždicou alebo súčasťou, ktorá do nej posiela riadky → `neplatne` s vetou, čo to je
 * (kolo k24 b-A3 – inak by ju nová zákazka mala ďalej na konci ponuky).
 */
export async function zmazSablonuSekcieDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu, ocakavanaVerzia?: number): Promise<string> {
  const [r] = await tx.select().from(sablonaSekcie).where(eq(sablonaSekcie.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Sekcia šablóny neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Sekciu „${r.nazov}“`)
  const [p] = await tx
    .select({ pocet: sql<number>`count(*)::int` })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, r.modulKod), sql`lower(btrim(${katalogPolozka.sekcia})) = ${klucSekcie(r.nazov)}`))
  const pocet = p?.pocet ?? 0
  if (pocet > 0) {
    throw new ChybaDat(
      'neplatne',
      `V sekcii „${r.nazov}“ je ${plural(pocet, 'položka', 'položky', 'položiek')} cenníka – nedá sa zmazať. Presuňte ich do inej sekcie alebo sekciu deaktivujte.`,
    )
  }
  const pouzitie = vetaPouzitiaSekcie(pouzitieSekcieVDefinicii((await aktivneDefinicieModulovDb(tx, [r.modulKod])).get(r.modulKod), r.nazov))
  if (pouzitie) throw new ChybaDat('neplatne', `Sekciu „${r.nazov}“ nejde zmazať. ${pouzitie}`)
  await tx.delete(sablonaSekcie).where(eq(sablonaSekcie.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, 'sablona_sekcie', id, null, { modulKod: r.modulKod, nazov: r.nazov, poradie: r.poradie, aktivna: r.aktivna }, null)])
  return r.modulKod
}

export async function zoradSablonySekciiDb(tx: DbAleboTransakcia, modulKod: string, ids: readonly string[], k: KontextZapisu): Promise<number> {
  const riadky = await tx.select({ kluc: sablonaSekcie.id, poradie: sablonaSekcie.poradie }).from(sablonaSekcie).where(eq(sablonaSekcie.modulKod, modulKod))
  const zmeny = novePoradie(riadky, ids)
  for (const z of zmeny) await tx.update(sablonaSekcie).set({ poradie: z.nove, zmenilId: k.ktoId }).where(eq(sablonaSekcie.id, z.kluc))
  await zapisAudit(tx, zmeny.map((z) => zaznamSpravy(k, 'sablona_sekcie', z.kluc, 'poradie', z.stare, z.nove)))
  return zmeny.length
}

// ---------------------------------------------------------------------------------------------------------------
// Šablóny miestností
// ---------------------------------------------------------------------------------------------------------------

export async function zoznamSablonMiestnostiDb(tx: DbAleboTransakcia, moznosti: { ibaAktivne?: boolean } = {}): Promise<SablonaMiestnosti[]> {
  const riadky = await tx
    .select()
    .from(sablonaMiestnosti)
    .where(moznosti.ibaAktivne ? eq(sablonaMiestnosti.aktivna, true) : undefined)
    .orderBy(asc(sablonaMiestnosti.poradie), asc(sablonaMiestnosti.kod))
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))
  return riadky.map((r) => ({
    id: r.id,
    kod: r.kod,
    nazov: r.nazov,
    poradie: r.poradie,
    aktivna: r.aktivna,
    dlzka: kanonickeN(r.dlzka),
    sirka: kanonickeN(r.sirka),
    dvere: r.dvere,
    okna: r.okna,
    znacky: [...r.znacky],
    vNovejZakazke: r.vNovejZakazke,
    verziaRiadku: r.verziaRiadku,
    zmenene: zmenene(r, mena),
  }))
}

/** Predvolené údaje šablóny miestnosti (čip kroku 2): rozmery v m, dvere, okná, značky, „v novej zákazke“. */
export type UdajeSablonyMiestnosti = {
  dlzka: Cislo | null
  sirka: Cislo | null
  dvere: number
  okna: number
  znacky: string[]
  vNovejZakazke: boolean
}

/** Polia šablóny miestnosti, ktoré sa dajú meniť (poradie zvlášť), v poradí auditu. */
const POLIA_SABLONY_MIESTNOSTI = ['kod', 'nazov', 'aktivna', 'dlzka', 'sirka', 'dvere', 'okna', 'znacky', 'vNovejZakazke'] as const
type PoleSablonyMiestnosti = (typeof POLIA_SABLONY_MIESTNOSTI)[number]

async function overKodMiestnosti(tx: DbAleboTransakcia, kod: string, okrem?: string): Promise<void> {
  const [x] = await tx
    .select({ kod: sablonaMiestnosti.kod })
    .from(sablonaMiestnosti)
    .where(and(sql`lower(${sablonaMiestnosti.kod}) = lower(${kod})`, okrem ? ne(sablonaMiestnosti.id, okrem) : undefined))
  if (x) throw new ChybaDat('konflikt', `Miestnosť s kódom „${x.kod}“ už v číselníku je.`, { pole: 'kod', konflikt: 'duplicita' })
}

/**
 * Založí miestnosť šablóny na koniec poradia. Bez predvolených údajov ako doteraz (bez rozmerov, 1 dvere, 0 okien,
 * bez značiek, nie v novej zákazke – predvolené hodnoty stĺpcov).
 */
export async function zalozSablonuMiestnostiDb(
  tx: DbAleboTransakcia,
  v: { kod: string; nazov: string } & Partial<UdajeSablonyMiestnosti>,
  k: KontextZapisu,
): Promise<string> {
  await overKodMiestnosti(tx, v.kod)
  const [m] = await tx.select({ max: sql<number>`coalesce(max(${sablonaMiestnosti.poradie}), 0)::int` }).from(sablonaMiestnosti)
  const poradie = (m?.max ?? 0) + 1
  const udaje = {
    dlzka: v.dlzka ?? null,
    sirka: v.sirka ?? null,
    dvere: v.dvere ?? 1,
    okna: v.okna ?? 0,
    znacky: [...new Set(v.znacky ?? [])],
    vNovejZakazke: v.vNovejZakazke ?? false,
  }
  const [r] = await tx
    .insert(sablonaMiestnosti)
    .values({ kod: v.kod, nazov: v.nazov, poradie, ...udaje, zmenilId: k.ktoId })
    .returning({ id: sablonaMiestnosti.id })
  await zapisAudit(tx, [zaznamSpravy(k, 'sablona_miestnosti', r!.id, null, null, { kod: v.kod, nazov: v.nazov, poradie, aktivna: true, ...udaje })])
  return r!.id
}

/**
 * Úprava miestnosti šablóny (kód, názov, aktívna, predvolené rozmery, dvere, okná, značky, „v novej zákazke“) so
 * súbežnou úpravou a auditom po poliach; nezmenené polia sa nezapisujú. Vráti novú verziu riadku.
 */
export async function upravSablonuMiestnostiDb(
  tx: DbAleboTransakcia,
  id: string,
  zmeny: { kod?: string; nazov?: string; aktivna?: boolean } & Partial<UdajeSablonyMiestnosti>,
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<number> {
  const [r] = await tx.select().from(sablonaMiestnosti).where(eq(sablonaMiestnosti.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Miestnosť neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Miestnosť „${r.kod}“`)
  const stare: Record<PoleSablonyMiestnosti, unknown> = {
    kod: r.kod,
    nazov: r.nazov,
    aktivna: r.aktivna,
    dlzka: kanonickeN(r.dlzka),
    sirka: kanonickeN(r.sirka),
    dvere: r.dvere,
    okna: r.okna,
    znacky: [...r.znacky],
    vNovejZakazke: r.vNovejZakazke,
  }
  const nove: Partial<typeof sablonaMiestnosti.$inferInsert> = {}
  const audit: ZaznamAuditu[] = []
  for (const pole of POLIA_SABLONY_MIESTNOSTI) {
    const h = pole === 'znacky' && zmeny.znacky ? [...new Set(zmeny.znacky)] : zmeny[pole]
    if (h === undefined) continue
    const stara = stare[pole]
    const rovnake = pole === 'dlzka' || pole === 'sirka' ? stara === h || (stara !== null && h !== null && rovnakeHodnoty(stara, h, true)) : rovnakeHodnoty(stara, h)
    if (rovnake) continue
    ;(nove as Record<string, unknown>)[pole] = h
    audit.push(zaznamSpravy(k, 'sablona_miestnosti', id, pole, stara, h))
  }
  if (audit.length === 0) return r.verziaRiadku
  if (nove.kod !== undefined) await overKodMiestnosti(tx, nove.kod, id)
  const [u] = await tx.update(sablonaMiestnosti).set({ ...nove, zmenilId: k.ktoId }).where(eq(sablonaMiestnosti.id, id)).returning({ verziaRiadku: sablonaMiestnosti.verziaRiadku })
  await zapisAudit(tx, audit)
  return u!.verziaRiadku
}

export async function zoradSablonyMiestnostiDb(tx: DbAleboTransakcia, ids: readonly string[], k: KontextZapisu): Promise<number> {
  const riadky = await tx.select({ kluc: sablonaMiestnosti.id, poradie: sablonaMiestnosti.poradie }).from(sablonaMiestnosti)
  const zmeny = novePoradie(riadky, ids)
  for (const z of zmeny) await tx.update(sablonaMiestnosti).set({ poradie: z.nove, zmenilId: k.ktoId }).where(eq(sablonaMiestnosti.id, z.kluc))
  await zapisAudit(tx, zmeny.map((z) => zaznamSpravy(k, 'sablona_miestnosti', z.kluc, 'poradie', z.stare, z.nove)))
  return zmeny.length
}

/**
 * Zmaže miestnosť šablóny, ktorú nemá žiadna položka zákazky v údaji „Miestnosť“ (kód sám alebo „kód názov“).
 * Použitá → `neplatne` (deaktivujte ju – v konfigurátore sa už neponúkne, existujúce položky ju majú ďalej).
 */
export async function zmazSablonuMiestnostiDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(sablonaMiestnosti).where(eq(sablonaMiestnosti.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Miestnosť neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Miestnosť „${r.kod}“`)
  const kod = r.kod.trim().toLowerCase()
  // „1.01“ aj „1.01 Chodba“; znaky % a _ v kóde LIKE nesmie brať ako zástupné
  const sNazvom = `${kod.replace(/[\\%_]/g, (z) => `\\${z}`)} %`
  const miestnost = sql`lower(btrim(${polozka.udaje}->>'miestnost'))`
  const [p] = await tx
    .select({ pocet: sql<number>`count(*)::int` })
    .from(polozka)
    .where(sql`${miestnost} = ${kod} or ${miestnost} like ${sNazvom}`)
  const pocet = p?.pocet ?? 0
  if (pocet > 0) {
    throw new ChybaDat('neplatne', `Miestnosť „${r.kod}“ má ${plural(pocet, 'položka', 'položky', 'položiek')} zákaziek – nedá sa zmazať, môžete ju deaktivovať.`)
  }
  await tx.delete(sablonaMiestnosti).where(eq(sablonaMiestnosti.id, id))
  const stara = {
    kod: r.kod,
    nazov: r.nazov,
    poradie: r.poradie,
    aktivna: r.aktivna,
    dlzka: kanonickeN(r.dlzka),
    sirka: kanonickeN(r.sirka),
    dvere: r.dvere,
    okna: r.okna,
    znacky: [...r.znacky],
    vNovejZakazke: r.vNovejZakazke,
  }
  await zapisAudit(tx, [zaznamSpravy(k, 'sablona_miestnosti', id, null, stara, null)])
}
