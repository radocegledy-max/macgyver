/**
 * Zostavy konfigurátorov v databáze (`zostava` + `zostava_polozka`): zoznam konfigurátora s položkami a údajmi ich
 * položiek cenníka, založenie, úprava (názov, popis, aktivita a celý zoznam položiek naraz – jedna verzia riadku na
 * zostavu), zmazanie, kópia, poradie, použitie položky cenníka v zostavách a bežné výmery firmy.
 *
 * Bez kontroly oprávnení (lib/sprava/akcie.ts). AuditLog: entita `zostava` – založenie a zmazanie `pole = null`
 * s celou zostavou (aj položkami), zmena názvu / popisu / aktivity / poradia jedným záznamom na pole, zmena položiek
 * jedným záznamom `polozky` so starým a novým zoznamom.
 */
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogPolozka, verziaRozpoctu, vymera, zostava, zostavaPolozka } from '@/lib/db/schema'
import { plural } from '@/lib/kalkulacia/format'
import type { Zostava, ZostavaSPolozkou } from '@/lib/sprava/typy'
import type { NovaZostava, ZmenyZostavy } from '@/lib/sprava/vstupy'
import { popisKodu } from '@/lib/zostavy'
import type { BeznaVymera, PolozkaZostavy, PravidloMnozstva } from '@/lib/zostavy/typy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { doStlpca, kanonicke } from '../jadro/prevod'
import { ChybaDat, VZOR_ZAKAZKA_ID } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { novePoradie } from './ciselniky'
import { menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

type RiadokZostavy = typeof zostava.$inferSelect
type RiadokPolozky = typeof zostavaPolozka.$inferSelect

/** Položka zostavy na zápis (vstup po validácii). */
type PolozkaNaZapis = NovaZostava['polozky'][number]

const NEEXISTUJE = 'Zostava neexistuje – načítajte stránku znova.'

function pravidloZRiadku(r: Pick<RiadokPolozky, 'pravidlo' | 'mnozstvo' | 'vymera' | 'koeficient'>): PravidloMnozstva {
  if (r.pravidlo === 'pevne' && r.mnozstvo !== null) return { druh: 'pevne', mnozstvo: kanonicke(r.mnozstvo) }
  if (r.pravidlo === 'vymera' && r.vymera !== null && r.koeficient !== null) return { druh: 'vymera', kod: r.vymera, koeficient: kanonicke(r.koeficient) }
  return { druh: 'cennik' }
}

function stlpcePravidla(p: PravidloMnozstva): Pick<RiadokPolozky, 'pravidlo' | 'mnozstvo' | 'vymera' | 'koeficient'> {
  return {
    pravidlo: p.druh,
    mnozstvo: p.druh === 'pevne' ? doStlpca(p.mnozstvo, 'mnozstvo', 'Množstvo v zostave') : null,
    vymera: p.druh === 'vymera' ? p.kod : null,
    koeficient: p.druh === 'vymera' ? p.koeficient : null,
  }
}

/** Položky zostáv s údajmi ich položiek cenníka, v poradí zostavy. */
async function polozkyZostav(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<string, PolozkaZostavy[]>> {
  const mapa = new Map<string, PolozkaZostavy[]>()
  if (ids.length === 0) return mapa
  const riadky = await tx
    .select({ p: zostavaPolozka, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, sekcia: katalogPolozka.sekcia, modulKod: katalogPolozka.modulKod, aktivna: katalogPolozka.aktivna })
    .from(zostavaPolozka)
    .innerJoin(katalogPolozka, eq(katalogPolozka.id, zostavaPolozka.katalogPolozkaId))
    .where(inArray(zostavaPolozka.zostavaId, [...ids]))
    .orderBy(asc(zostavaPolozka.poradie), asc(zostavaPolozka.id))
  for (const r of riadky) {
    const zoznam = mapa.get(r.p.zostavaId) ?? []
    zoznam.push({
      id: r.p.id,
      katalogPolozkaId: r.p.katalogPolozkaId,
      poradie: r.p.poradie,
      pravidlo: pravidloZRiadku(r.p),
      predvolene: r.p.predvolenaVybrana,
      skupina: r.p.skupina,
      nazov: r.nazov,
      mj: r.mj,
      sekcia: r.sekcia,
      modulKod: r.modulKod,
      aktivna: r.aktivna,
    })
    mapa.set(r.p.zostavaId, zoznam)
  }
  return mapa
}

async function zostavyZRiadkov(tx: DbAleboTransakcia, riadky: readonly RiadokZostavy[]): Promise<Zostava[]> {
  const polozky = await polozkyZostav(tx, riadky.map((r) => r.id))
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))
  return riadky.map((r) => ({
    id: r.id,
    modulKod: r.modulKod,
    nazov: r.nazov,
    popis: r.popis,
    poradie: r.poradie,
    aktivna: r.aktivna,
    polozky: polozky.get(r.id) ?? [],
    verziaRiadku: r.verziaRiadku,
    zmenene: zmenene(r, mena),
  }))
}

/** Zostavy konfigurátora v poradí (pri zhode podľa názvu); `ibaAktivne` = iba tie, ktoré konfigurátor ponúka. */
export async function zoznamZostavDb(tx: DbAleboTransakcia, modulKod: string, moznosti: { ibaAktivne?: boolean } = {}): Promise<Zostava[]> {
  const riadky = await tx
    .select()
    .from(zostava)
    .where(and(eq(zostava.modulKod, modulKod), moznosti.ibaAktivne ? eq(zostava.aktivna, true) : undefined))
    .orderBy(asc(zostava.poradie), sql`${zostava.nazov} collate "sk-x-icu"`, asc(zostava.id))
  return zostavyZRiadkov(tx, riadky)
}

/** Jedna zostava s položkami; neexistuje → null. */
export async function detailZostavyDb(tx: DbAleboTransakcia, id: string): Promise<Zostava | null> {
  const riadky = await tx.select().from(zostava).where(eq(zostava.id, id))
  return (await zostavyZRiadkov(tx, riadky))[0] ?? null
}

/**
 * Položky cenníka zostavy: musia existovať; nové (mimo `uzMa`) musia byť v cenníku tohto konfigurátora a aktívne.
 * Položky, ktoré zostava už má, ostanú aj archivované (zostava ich pri použití vynechá a povie to). Vráti názvy.
 */
async function overPolozky(tx: DbAleboTransakcia, modulKod: string, polozky: readonly PolozkaNaZapis[], uzMa: ReadonlySet<string> = new Set()): Promise<Map<string, string>> {
  const ids = [...new Set(polozky.map((p) => p.katalogPolozkaId))]
  if (ids.length === 0) return new Map()
  const riadky = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, modulKod: katalogPolozka.modulKod, aktivna: katalogPolozka.aktivna })
    .from(katalogPolozka)
    .where(inArray(katalogPolozka.id, ids))
  const podlaId = new Map(riadky.map((r) => [r.id, r]))
  polozky.forEach((p, i) => {
    const r = podlaId.get(p.katalogPolozkaId)
    const pole = `polozky.${i}.katalogPolozkaId`
    if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka už neexistuje – načítajte stránku znova.', { pole })
    if (uzMa.has(r.id)) return
    if (r.modulKod !== modulKod) throw new ChybaDat('neplatne', `Položka „${r.nazov}“ nie je v cenníku tohto konfigurátora.`, { pole })
    if (!r.aktivna) throw new ChybaDat('neplatne', `Položka „${r.nazov}“ je v cenníku archivovaná – do zostavy ju pridať nemôžete.`, { pole })
  })
  return new Map(riadky.map((r) => [r.id, r.nazov]))
}

async function overNazov(tx: DbAleboTransakcia, modulKod: string, nazov: string, okrem?: string): Promise<void> {
  const [x] = await tx
    .select({ nazov: zostava.nazov })
    .from(zostava)
    .where(and(eq(zostava.modulKod, modulKod), sql`lower(${zostava.nazov}) = lower(${nazov})`, okrem ? ne(zostava.id, okrem) : undefined))
  if (x) throw new ChybaDat('konflikt', `Zostava „${x.nazov}“ už v tomto konfigurátore je.`, { pole: 'nazov', konflikt: 'duplicita' })
}

/** Položky zostavy do AuditLogu (čitateľné bez ďalších dotazov). */
function suhrnPoloziek(polozky: readonly PolozkaNaZapis[], nazvy: ReadonlyMap<string, string>) {
  return polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, nazov: nazvy.get(p.katalogPolozkaId) ?? '', pravidlo: p.pravidlo, predvolene: p.predvolene, skupina: p.skupina }))
}

async function vlozPolozky(tx: DbAleboTransakcia, zostavaId: string, polozky: readonly PolozkaNaZapis[]): Promise<void> {
  if (polozky.length === 0) return
  await tx.insert(zostavaPolozka).values(
    polozky.map((p, i) => ({
      zostavaId,
      katalogPolozkaId: p.katalogPolozkaId,
      poradie: i + 1,
      ...stlpcePravidla(p.pravidlo),
      predvolenaVybrana: p.predvolene,
      skupina: p.skupina,
    })),
  )
}

/** Založí zostavu (na koniec poradia konfigurátora) s položkami. Vráti id. */
export async function zalozZostavuDb(tx: DbAleboTransakcia, v: NovaZostava, k: KontextZapisu, id?: string): Promise<string> {
  await overNazov(tx, v.modulKod, v.nazov)
  const nazvy = await overPolozky(tx, v.modulKod, v.polozky)
  const [m] = await tx.select({ max: sql<number>`coalesce(max(${zostava.poradie}), 0)::int` }).from(zostava).where(eq(zostava.modulKod, v.modulKod))
  const poradie = (m?.max ?? 0) + 1
  const [r] = await tx
    .insert(zostava)
    .values({ ...(id ? { id } : {}), modulKod: v.modulKod, nazov: v.nazov, popis: v.popis, poradie, zmenilId: k.ktoId })
    .returning({ id: zostava.id })
  const novaId = r!.id
  await vlozPolozky(tx, novaId, v.polozky)
  await zapisAudit(tx, [
    zaznamSpravy(k, 'zostava', novaId, null, null, { modulKod: v.modulKod, nazov: v.nazov, popis: v.popis, poradie, aktivna: true, polozky: suhrnPoloziek(v.polozky, nazvy) }),
  ])
  return novaId
}

/** Rovnaké položky zostavy (poradie, položka cenníka, pravidlo, voliteľnosť, skupina). */
function rovnakePolozky(a: readonly PolozkaNaZapis[], b: readonly PolozkaNaZapis[]): boolean {
  return a.length === b.length && a.every((x, i) => rovnakeHodnoty(x, b[i]))
}

/**
 * Úprava zostavy: názov (jedinečný v konfigurátore), popis, aktivita a celý zoznam položiek naraz (nahradí doterajší).
 * `ocakavanaVerzia` = verzia riadku zostavy, ktorú admin videl. Bez skutočnej zmeny nič nezapíše.
 */
export async function upravZostavuDb(tx: DbAleboTransakcia, id: string, zmeny: ZmenyZostavy, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(zostava).where(eq(zostava.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', NEEXISTUJE)
  await overVerziu(tx, r, ocakavanaVerzia, `Zostavu „${r.nazov}“`)
  const nove: Partial<Pick<RiadokZostavy, 'nazov' | 'popis' | 'aktivna'>> = {}
  const audit: ZaznamAuditu[] = []
  if (zmeny.nazov !== undefined && zmeny.nazov !== r.nazov) {
    if (zmeny.nazov.toLowerCase() !== r.nazov.toLowerCase()) await overNazov(tx, r.modulKod, zmeny.nazov, id)
    nove.nazov = zmeny.nazov
    audit.push(zaznamSpravy(k, 'zostava', id, 'nazov', r.nazov, zmeny.nazov))
  }
  for (const pole of ['popis', 'aktivna'] as const) {
    const h = zmeny[pole]
    if (h === undefined || h === r[pole]) continue
    ;(nove as Record<string, unknown>)[pole] = h
    audit.push(zaznamSpravy(k, 'zostava', id, pole, r[pole], h))
  }
  if (zmeny.polozky !== undefined) {
    const stare = (await polozkyZostav(tx, [id])).get(id) ?? []
    const stareNaZapis = stare.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, pravidlo: p.pravidlo, predvolene: p.predvolene, skupina: p.skupina }))
    if (!rovnakePolozky(stareNaZapis, zmeny.polozky)) {
      const nazvy = await overPolozky(tx, r.modulKod, zmeny.polozky, new Set(stare.map((p) => p.katalogPolozkaId)))
      for (const p of stare) if (!nazvy.has(p.katalogPolozkaId)) (nazvy as Map<string, string>).set(p.katalogPolozkaId, p.nazov)
      await tx.delete(zostavaPolozka).where(eq(zostavaPolozka.zostavaId, id))
      await vlozPolozky(tx, id, zmeny.polozky)
      audit.push(zaznamSpravy(k, 'zostava', id, 'polozky', suhrnPoloziek(stareNaZapis, nazvy), suhrnPoloziek(zmeny.polozky, nazvy)))
    }
  }
  if (audit.length === 0) return
  // aj samotná zmena položiek zvýši verziu riadku zostavy (trigger) – súbežná úprava sa pozná na celej zostave
  await tx.update(zostava).set({ ...nove, zmenilId: k.ktoId }).where(eq(zostava.id, id))
  await zapisAudit(tx, audit)
}

/** Zmaže zostavu aj s položkami (zákazky to nezmení – položky v nich sú bežné položky). Vráti kód konfigurátora. */
export async function zmazZostavuDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu, ocakavanaVerzia?: number): Promise<string> {
  const z = await detailZostavyDb(tx, id)
  const [r] = await tx.select().from(zostava).where(eq(zostava.id, id)).for('update')
  if (!r || !z) throw new ChybaDat('neexistuje', NEEXISTUJE)
  await overVerziu(tx, r, ocakavanaVerzia, `Zostavu „${r.nazov}“`)
  await tx.delete(zostava).where(eq(zostava.id, id))
  const polozky = z.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, nazov: p.nazov, pravidlo: p.pravidlo, predvolene: p.predvolene, skupina: p.skupina }))
  await zapisAudit(tx, [zaznamSpravy(k, 'zostava', id, null, { modulKod: r.modulKod, nazov: r.nazov, popis: r.popis, poradie: r.poradie, aktivna: r.aktivna, polozky }, null)])
  return r.modulKod
}

/** Voľný názov kópie: „Názov (kópia)“, „Názov (kópia 2)“ … (najviac 200 znakov). */
async function nazovKopie(tx: DbAleboTransakcia, modulKod: string, nazov: string): Promise<string> {
  const existujuce = new Set((await tx.select({ n: zostava.nazov }).from(zostava).where(eq(zostava.modulKod, modulKod))).map((r) => r.n.toLowerCase()))
  for (let i = 1; ; i++) {
    const pripona = i === 1 ? ' (kópia)' : ` (kópia ${i})`
    const kandidat = `${nazov.slice(0, 200 - pripona.length).trimEnd()}${pripona}`
    if (!existujuce.has(kandidat.toLowerCase())) return kandidat
  }
}

/** Kópia zostavy „… (kópia)“ na koniec poradia, s rovnakými položkami a aktivitou. Vráti id kópie. */
export async function duplikujZostavuDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<string> {
  const z = await detailZostavyDb(tx, id)
  if (!z) throw new ChybaDat('neexistuje', NEEXISTUJE)
  const nazov = await nazovKopie(tx, z.modulKod, z.nazov)
  const polozky = z.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, pravidlo: p.pravidlo, predvolene: p.predvolene, skupina: p.skupina }))
  const [m] = await tx.select({ max: sql<number>`coalesce(max(${zostava.poradie}), 0)::int` }).from(zostava).where(eq(zostava.modulKod, z.modulKod))
  const poradie = (m?.max ?? 0) + 1
  const [r] = await tx.insert(zostava).values({ modulKod: z.modulKod, nazov, popis: z.popis, poradie, aktivna: z.aktivna, zmenilId: k.ktoId }).returning({ id: zostava.id })
  await vlozPolozky(tx, r!.id, polozky)
  const nazvy = new Map(z.polozky.map((p) => [p.katalogPolozkaId, p.nazov]))
  await zapisAudit(tx, [
    zaznamSpravy(k, 'zostava', r!.id, null, null, { modulKod: z.modulKod, nazov, popis: z.popis, poradie, aktivna: z.aktivna, polozky: suhrnPoloziek(polozky, nazvy), kopiaZ: id }),
  ])
  return r!.id
}

/** Nové poradie zostáv konfigurátora (zoznam id; neuvedené za nimi). Vráti počet zmenených. */
export async function zoradZostavyDb(tx: DbAleboTransakcia, modulKod: string, ids: readonly string[], k: KontextZapisu): Promise<number> {
  const riadky = await tx.select({ kluc: zostava.id, poradie: zostava.poradie }).from(zostava).where(eq(zostava.modulKod, modulKod))
  const zmeny = novePoradie(riadky, ids)
  for (const z of zmeny) await tx.update(zostava).set({ poradie: z.nove, zmenilId: k.ktoId }).where(eq(zostava.id, z.kluc))
  await zapisAudit(tx, zmeny.map((z) => zaznamSpravy(k, 'zostava', z.kluc, 'poradie', z.stare, z.nove)))
  return zmeny.length
}

// ---------------------------------------------------------------------------------------------------------------
// Použitie a bežné výmery
// ---------------------------------------------------------------------------------------------------------------

/** Počet zostáv, v ktorých je položka cenníka. */
export async function pouzitieVZostavachDb(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map()
  const riadky = await tx
    .select({ id: zostavaPolozka.katalogPolozkaId, pocet: sql<number>`count(distinct ${zostavaPolozka.zostavaId})::int` })
    .from(zostavaPolozka)
    .where(inArray(zostavaPolozka.katalogPolozkaId, [...ids]))
    .groupBy(zostavaPolozka.katalogPolozkaId)
  return new Map(riadky.map((r) => [r.id, r.pocet]))
}

/** Zostavy s položkou cenníka (podľa konfigurátora a názvu). */
export async function zostavySPolozkouDb(tx: DbAleboTransakcia, katalogPolozkaId: string): Promise<ZostavaSPolozkou[]> {
  const riadky = await tx
    .select({ id: zostava.id, nazov: zostava.nazov, modulKod: zostava.modulKod })
    .from(zostavaPolozka)
    .innerJoin(zostava, eq(zostava.id, zostavaPolozka.zostavaId))
    .where(eq(zostavaPolozka.katalogPolozkaId, katalogPolozkaId))
    .orderBy(asc(zostava.modulKod), sql`${zostava.nazov} collate "sk-x-icu"`)
  return riadky
}

/** „1 zákazka a 2 zostavy“ – čo položku cenníka používa (prázdne = nič). */
export function textPouzitiaPolozky(zakazky: number, zostavy: number): string {
  return [zakazky > 0 ? plural(zakazky, 'zákazka', 'zákazky', 'zákaziek') : '', zostavy > 0 ? plural(zostavy, 'zostava', 'zostavy', 'zostáv') : '']
    .filter(Boolean)
    .join(' a ')
}

/**
 * Bežné výmery firmy: výmery vzorovej zákazky (posledná verzia, v jej poradí; odvodené s výrazom) a za nimi kódy, ktoré používa cenník
 * (predvolená väzba) alebo zostavy, s názvom z kódu. Výber kódu výmery v Správe a názov výmery, ktorú zákazka nemá.
 * Každá nesie `moduly` – konfigurátory, ktoré ju potrebujú: predvolená väzba **aktívnej** položky ich cenníka, alebo
 * výmera položky ich **aktívnej** zostavy, ktorej položka cenníka je aktívna a v cenníku toho istého konfigurátora (inak
 * ju zostava pri použití vynechá). Krok 2 podľa nich ponúka polia iba zapnutým konfigurátorom bez definície.
 */
export async function bezneVymeryDb(tx: DbAleboTransakcia): Promise<BeznaVymera[]> {
  const zoVzoru = await tx
    .select({ kod: vymera.kod, nazov: vymera.nazov, mj: vymera.mj, vyraz: vymera.vyraz })
    .from(vymera)
    .where(
      sql`${vymera.verziaId} = (select ${verziaRozpoctu.id} from ${verziaRozpoctu} where ${verziaRozpoctu.zakazkaId} = ${VZOR_ZAKAZKA_ID} order by ${verziaRozpoctu.cislo} desc limit 1)`,
    )
    .orderBy(asc(vymera.poradie), asc(vymera.kod))
  // všetky kódy cenníka a zostáv (aj archivovaných – výber kódu v Správe); `modul` iba tam, kde kód konfigurátor potrebuje
  const kody = await tx.execute<{ kod: string; modul: string | null }>(sql`
    select k.predvolena_vazba as kod, case when k.aktivna then k.modul_kod end as modul
      from ${katalogPolozka} k where k.predvolena_vazba is not null
    union
    select zp.vymera as kod, case when z.aktivna and k.aktivna and k.modul_kod = z.modul_kod then z.modul_kod end as modul
      from ${zostavaPolozka} zp
      join ${zostava} z on z.id = zp.zostava_id
      join ${katalogPolozka} k on k.id = zp.katalog_polozka_id
      where zp.vymera is not null
    order by 1, 2`)
  const moduly = new Map<string, string[]>()
  for (const { kod, modul } of kody.rows) {
    const zoznam = moduly.get(kod) ?? []
    if (modul !== null && !zoznam.includes(modul)) zoznam.push(modul)
    moduly.set(kod, zoznam)
  }
  const out: BeznaVymera[] = zoVzoru.map((v) => ({ kod: v.kod, nazov: v.nazov, mj: v.mj.trim() || 'm2', vyraz: v.vyraz, moduly: moduly.get(v.kod) ?? [] }))
  const videne = new Set(out.map((v) => v.kod))
  for (const [kod, m] of moduly) if (!videne.has(kod)) out.push({ kod, nazov: popisKodu(kod), mj: 'm2', moduly: m })
  return out
}
