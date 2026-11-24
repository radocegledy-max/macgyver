/**
 * Dodávatelia v databáze: zoznam s počtom položiek cenníka, detail s položkami, založenie, úprava (aj predvolený
 * rabat z cenníkovej ceny, DIČ, IČ DPH, adresa a výsledok VIES – kolo k9), deaktivácia a zmazanie (iba dodávateľ bez položiek cenníka). Názov je jedinečný bez
 * ohľadu na veľkosť písmen. Bez kontroly oprávnení (lib/sprava/akcie.ts); AuditLog: entita `dodavatel`.
 */
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { zhodaHladania } from '@/lib/cennik'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { dodavatel, katalogPolozka } from '@/lib/db/schema'
import type { Cislo } from '@/lib/kalkulacia'
import type { DetailDodavatela, Dodavatel } from '@/lib/sprava/typy'
import type { VstupDodavatela, VstupFiltraDodavatelov } from '@/lib/sprava/vstupy'
import type { ViesJson } from '@/lib/vies/typy'
import { viesPreIcDph } from '@/lib/vies/vstupy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { doStlpca } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { kanon, menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

type RiadokDodavatela = typeof dodavatel.$inferSelect
const POLIA = ['nazov', 'ico', 'dic', 'icDph', 'adresa', 'kontakt', 'email', 'telefon', 'web', 'poznamka', 'predvolenyRabat'] as const
const TEXTOVE = ['nazov', 'ico', 'dic', 'icDph', 'adresa', 'kontakt', 'email', 'telefon', 'web', 'poznamka'] as const

export type UdajeDodavatela = Required<{ [K in (typeof TEXTOVE)[number]]: string }> & { predvolenyRabat: Cislo | null }

/** Hodnota poľa dodávateľa (rabat kanonicky, „0.1200000000“ → „0.12“). */
const hodnota = (r: RiadokDodavatela, pole: (typeof POLIA)[number]) => (pole === 'predvolenyRabat' ? kanon(r.predvolenyRabat) : r[pole])

/** Rabat do stĺpca (presnosť podielu). */
const rabatDoStlpca = (x: Cislo | null) => (x === null ? null : doStlpca(x, 'podiel', 'Rabat'))

async function zostav(tx: DbAleboTransakcia, riadky: RiadokDodavatela[]): Promise<Dodavatel[]> {
  const pocty = await tx
    .select({
      id: katalogPolozka.dodavatelId,
      vsetky: sql<number>`count(*)::int`,
      aktivne: sql<number>`(count(*) filter (where ${katalogPolozka.aktivna}))::int`,
    })
    .from(katalogPolozka)
    .where(sql`${katalogPolozka.dodavatelId} is not null`)
    .groupBy(katalogPolozka.dodavatelId)
  const podla = new Map(pocty.map((p) => [p.id as string, p]))
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))
  return riadky.map((r) => ({
    id: r.id,
    nazov: r.nazov,
    ico: r.ico,
    dic: r.dic,
    icDph: r.icDph,
    adresa: r.adresa,
    vies: r.vies ?? null,
    kontakt: r.kontakt,
    email: r.email,
    telefon: r.telefon,
    web: r.web,
    poznamka: r.poznamka,
    predvolenyRabat: kanon(r.predvolenyRabat),
    aktivny: r.aktivny,
    pocetPoloziek: podla.get(r.id)?.vsetky ?? 0,
    pocetAktivnychPoloziek: podla.get(r.id)?.aktivne ?? 0,
    verziaRiadku: r.verziaRiadku,
    zmenene: zmenene(r, mena),
  }))
}

/** Dodávatelia podľa názvu (slovenské poradie) s počtom položiek cenníka; filter stavu a hľadanie v názve, IČO, DIČ a IČ DPH. */
export async function zoznamDodavatelovDb(tx: DbAleboTransakcia, f: { stav: 'aktivni' | 'neaktivni' | 'vsetci'; hladat?: string } = { stav: 'vsetci' }): Promise<Dodavatel[]> {
  const riadky = await tx
    .select()
    .from(dodavatel)
    .where(f.stav === 'vsetci' ? undefined : eq(dodavatel.aktivny, f.stav === 'aktivni'))
    .orderBy(sql`${dodavatel.nazov} collate "sk-x-icu"`)
  const hladat = f.hladat?.trim() ?? ''
  return zostav(tx, hladat ? riadky.filter((r) => zhodaHladania({ nazov: r.nazov, kod: [r.ico, r.dic, r.icDph].join(' '), udaje: {} }, hladat)) : riadky)
}

export type { VstupFiltraDodavatelov }

/** Detail dodávateľa so zoznamom jeho položiek cenníka (aktívne prvé, potom podľa modulu a názvu). */
export async function detailDodavatelaDb(tx: DbAleboTransakcia, id: string): Promise<DetailDodavatela | null> {
  const [r] = await tx.select().from(dodavatel).where(eq(dodavatel.id, id))
  if (!r) return null
  const [d] = await zostav(tx, [r])
  const polozky = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, modulKod: katalogPolozka.modulKod, sekcia: katalogPolozka.sekcia, aktivna: katalogPolozka.aktivna })
    .from(katalogPolozka)
    .where(eq(katalogPolozka.dodavatelId, id))
    .orderBy(sql`${katalogPolozka.aktivna} desc`, asc(katalogPolozka.modulKod), sql`${katalogPolozka.nazov} collate "sk-x-icu"`)
  return { ...(d as Dodavatel), polozky }
}

async function overNazov(tx: DbAleboTransakcia, nazov: string, okrem?: string): Promise<void> {
  const [x] = await tx
    .select({ id: dodavatel.id })
    .from(dodavatel)
    .where(okrem ? and(sql`lower(${dodavatel.nazov}) = lower(${nazov})`, ne(dodavatel.id, okrem)) : sql`lower(${dodavatel.nazov}) = lower(${nazov})`)
  if (x) throw new ChybaDat('konflikt', `Dodávateľ „${nazov}“ už existuje.`, { pole: 'nazov', konflikt: 'duplicita' })
}

export async function zalozDodavatelaDb(
  tx: DbAleboTransakcia,
  v: Omit<Required<VstupDodavatela>, 'predvolenyRabat' | 'vies' | 'dic' | 'icDph' | 'adresa'> & {
    dic?: string
    icDph?: string
    adresa?: string
    predvolenyRabat?: Cislo | null
    vies?: ViesJson | null
  },
  k: KontextZapisu,
): Promise<string> {
  await overNazov(tx, v.nazov)
  const hodnoty: UdajeDodavatela = {
    ...(Object.fromEntries(TEXTOVE.map((p) => [p, v[p] ?? ''])) as Omit<UdajeDodavatela, 'predvolenyRabat'>),
    predvolenyRabat: v.predvolenyRabat ?? null,
  }
  const vies = viesPreIcDph(v.vies ?? null, hodnoty.icDph)
  const [r] = await tx
    .insert(dodavatel)
    .values({ ...hodnoty, vies, predvolenyRabat: rabatDoStlpca(hodnoty.predvolenyRabat), zmenilId: k.ktoId })
    .returning({ id: dodavatel.id })
  await zapisAudit(tx, [zaznamSpravy(k, 'dodavatel', r!.id, null, null, { ...hodnoty, ...(vies ? { vies } : {}) })])
  return r!.id
}

/**
 * Úprava údajov dodávateľa (iba zmenené polia, audit stará → nová). Zmena IČ DPH zruší uložený výsledok VIES, ak
 * neprišiel výsledok pre nové číslo. Vráti novú verziu riadku.
 */
export async function upravDodavatelaDb(
  tx: DbAleboTransakcia,
  id: string,
  zmeny: Partial<UdajeDodavatela> & { vies?: ViesJson | null },
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<number> {
  const [r] = await tx.select().from(dodavatel).where(eq(dodavatel.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Dodávateľ neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Dodávateľa „${r.nazov}“`)
  const nove: Partial<UdajeDodavatela> = {}
  const audit: ZaznamAuditu[] = []
  for (const pole of POLIA) {
    const h = zmeny[pole]
    if (h === undefined || rovnakeHodnoty(hodnota(r, pole), h, pole === 'predvolenyRabat')) continue
    ;(nove as Record<string, unknown>)[pole] = h
    audit.push(zaznamSpravy(k, 'dodavatel', id, pole, hodnota(r, pole), h))
  }
  const icDph = nove.icDph ?? r.icDph
  const poslane = viesPreIcDph(zmeny.vies, icDph)
  const vies = poslane !== undefined ? poslane : viesPreIcDph(r.vies ?? null, icDph)
  const zmenaVies = !rovnakeHodnoty(vies, r.vies ?? null)
  if (zmenaVies) audit.push(zaznamSpravy(k, 'dodavatel', id, 'vies', r.vies ?? null, vies))
  if (audit.length === 0) return r.verziaRiadku
  if (nove.nazov !== undefined) await overNazov(tx, nove.nazov, id)
  const zapis = nove.predvolenyRabat === undefined ? nove : { ...nove, predvolenyRabat: rabatDoStlpca(nove.predvolenyRabat) }
  const [u] = await tx
    .update(dodavatel)
    .set({ ...zapis, ...(zmenaVies ? { vies } : {}), zmenilId: k.ktoId }).where(eq(dodavatel.id, id)).returning({ verziaRiadku: dodavatel.verziaRiadku })
  await zapisAudit(tx, audit)
  return u!.verziaRiadku
}

/** Deaktivuje / znova aktivuje dodávateľa (položky cenníka ho ďalej majú). */
export async function nastavAktivnehoDodavatelaDb(
  tx: DbAleboTransakcia,
  id: string,
  aktivny: boolean,
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<void> {
  const [r] = await tx.select().from(dodavatel).where(eq(dodavatel.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Dodávateľ neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Dodávateľa „${r.nazov}“`)
  if (r.aktivny === aktivny) return
  await tx.update(dodavatel).set({ aktivny, zmenilId: k.ktoId }).where(eq(dodavatel.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, 'dodavatel', id, 'aktivny', r.aktivny, aktivny)])
}

/** Zmaže dodávateľa bez položiek cenníka; s položkami → `neplatne` (treba ho deaktivovať). */
export async function zmazDodavatelaDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<void> {
  const [r] = await tx.select().from(dodavatel).where(eq(dodavatel.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Dodávateľ neexistuje.')
  const [p] = await tx.select({ pocet: sql<number>`count(*)::int` }).from(katalogPolozka).where(eq(katalogPolozka.dodavatelId, id))
  if ((p?.pocet ?? 0) > 0) {
    throw new ChybaDat('neplatne', `Dodávateľ „${r.nazov}“ má v cenníku ${p?.pocet} položiek – nedá sa zmazať, môžete ho deaktivovať.`)
  }
  await tx.delete(dodavatel).where(eq(dodavatel.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, 'dodavatel', id, null, Object.fromEntries(POLIA.map((x) => [x, hodnota(r, x)])), null)])
}
