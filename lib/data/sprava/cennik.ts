/**
 * Cenník firmy v databáze (`katalog_polozka` + história cien `katalog_cena`): zoznam s filtrami a stránkovaním,
 * detail s históriou cien, založenie, úprava, archivácia, duplikácia, nová cena, hromadná zmena cien o percento,
 * presun do sekcie, použitie v zákazkách, cenník modulu pre konfigurátor a hľadanie v celom cenníku.
 *
 * Bez kontroly oprávnení (lib/sprava/akcie.ts). Každý zápis ide do AuditLogu: entita `katalog_polozka`, jedno pole =
 * jeden záznam (nová cena = pole `cena`), založenie celej položky `pole = null`.
 */
import { and, asc, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm'
import {
  aktualnaCena,
  cenaZmenenaOPercento,
  dnesnyDatum,
  hranicaStarejCeny,
  jeStaraCena,
  predajCennika,
  rezimCeny,
  zhodaHladania,
  zoskupDoSekcii,
  type ZakladCeny,
  type ZdrojCenyCennika,
} from '@/lib/cennik'
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { dodavatel, katalogCena, katalogPolozka, modul, nastavenia, polozka, pouzivatel, sablonaSekcie, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import type { ZdrojZmeny } from '@/lib/db/typy'
import type { Cislo } from '@/lib/kalkulacia'
import type {
  CenaPolozkyCennika,
  CennikModulu,
  DetailPolozkyCennika,
  DodavatelOdkaz,
  PolozkaCennika,
  PolozkaKonfiguratora,
  Strana,
  VysledokHromadnejAkcie,
  ZakazkaSPolozkou,
} from '@/lib/sprava/typy'
import type { FilterCennika, NovaCena, NovaPolozkaCennika, ZmenyPolozkyCennika } from '@/lib/sprava/vstupy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { doStlpca } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import { indexModulu, kanon, menaPouzivatelov, overVerziu, prirazkyModulov, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

type RiadokKatalogu = typeof katalogPolozka.$inferSelect
type RiadokSDodavatelom = { k: RiadokKatalogu; dodavatelNazov: string | null }

/** Kontext zápisu: kto, zdroj a operácia do AuditLogu. */
export type KontextZapisu = { ktoId: string | null; zdroj: ZdrojZmeny; operacia: string }

/** Polia položky, ktoré sa dajú meniť (názvy = polia v AuditLogu). */
const POLIA = [
  'nazov',
  'mj',
  'modulKod',
  'sekcia',
  'kod',
  'popis',
  'udaje',
  'poradie',
  'predvoleneMnozstvo',
  'predvolenaVazba',
  'poznamka',
  'dodavatelId',
] as const satisfies readonly (keyof ZmenyPolozkyCennika & keyof RiadokKatalogu)[]

const CISELNE = new Set<string>(['predvoleneMnozstvo'])

// ---------------------------------------------------------------------------------------------------------------
// Načítanie
// ---------------------------------------------------------------------------------------------------------------

async function riadkyKatalogu(tx: DbAleboTransakcia, podmienka: SQL | undefined): Promise<RiadokSDodavatelom[]> {
  return tx
    .select({ k: katalogPolozka, dodavatelNazov: dodavatel.nazov })
    .from(katalogPolozka)
    .leftJoin(dodavatel, eq(dodavatel.id, katalogPolozka.dodavatelId))
    .where(podmienka)
}

/** História cien položiek (najnovšia prvá) s dodávateľom, zdrojovou zákazkou a menom toho, kto cenu zapísal. */
async function cenyPoloziek(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<string, CenaPolozkyCennika[]>> {
  const mapa = new Map<string, CenaPolozkyCennika[]>()
  if (ids.length === 0) return mapa
  const riadky = await tx
    .select({ c: katalogCena, dodavatelNazov: dodavatel.nazov, zakazkaNazov: zakazka.nazov, vytvoril: pouzivatel.name })
    .from(katalogCena)
    .leftJoin(dodavatel, eq(dodavatel.id, katalogCena.dodavatelId))
    .leftJoin(zakazka, eq(zakazka.id, katalogCena.zdrojZakazkaId))
    .leftJoin(pouzivatel, eq(pouzivatel.id, katalogCena.vytvorilId))
    .where(inArray(katalogCena.katalogPolozkaId, [...ids]))
    .orderBy(desc(katalogCena.platnostOd), desc(katalogCena.vytvorene), desc(katalogCena.id))
  for (const r of riadky) {
    const c = r.c
    const zoznam = mapa.get(c.katalogPolozkaId) ?? []
    zoznam.push({
      id: c.id,
      platnostOd: c.platnostOd,
      nakupMj: kanon(c.nakupMj),
      cennikovaCena: kanon(c.cennikovaCena),
      rabat: kanon(c.rabat),
      predajMj: kanon(c.predajMj),
      zdroj: c.zdroj as ZdrojCenyCennika,
      zdrojPopis: c.zdrojPopis,
      vytvorene: c.vytvorene.toISOString(),
      dodavatel: c.dodavatelId && r.dodavatelNazov !== null ? { id: c.dodavatelId, nazov: r.dodavatelNazov } : null,
      zdrojZakazka: c.zdrojZakazkaId && r.zakazkaNazov !== null ? { id: c.zdrojZakazkaId, nazov: r.zakazkaNazov } : null,
      vytvoril: r.vytvoril ?? null,
    })
    mapa.set(c.katalogPolozkaId, zoznam)
  }
  return mapa
}

/** Najbližšia cena s budúcou platnosťou (najskorší dátum > `datum`). */
function buducaCena(ceny: readonly CenaPolozkyCennika[], datum: string): CenaPolozkyCennika | null {
  const buduce = ceny.filter((c) => c.platnostOd > datum)
  if (buduce.length === 0) return null
  const najskorsi = buduce.reduce((m, c) => (c.platnostOd < m ? c.platnostOd : m), buduce[0]!.platnostOd)
  return aktualnaCena(buduce, najskorsi)
}

/** Počet zákaziek (aj archivovaných), ktorých niektorá verzia obsahuje položku cenníka. */
export async function pouzitieVZakazkachDb(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map()
  const riadky = await tx
    .select({ id: polozka.katalogPolozkaId, pocet: sql<number>`count(distinct ${verziaRozpoctu.zakazkaId})::int` })
    .from(polozka)
    .innerJoin(modul, eq(modul.id, polozka.modulId))
    .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
    .where(inArray(polozka.katalogPolozkaId, [...ids]))
    .groupBy(polozka.katalogPolozkaId)
  return new Map(riadky.map((r) => [r.id as string, r.pocet]))
}

/** Riadky katalógu → položky cenníka (ceny, režim, predaj pri predvolenej prirážke modulu, použitie, kto zmenil). */
async function zostav(
  tx: DbAleboTransakcia,
  riadky: readonly RiadokSDodavatelom[],
  datum: string,
  moznosti: { pouzitie?: boolean } = {},
): Promise<{ polozky: PolozkaCennika[]; ceny: Map<string, CenaPolozkyCennika[]> }> {
  const ids = riadky.map((r) => r.k.id)
  const ceny = await cenyPoloziek(tx, ids)
  const pouzitie = moznosti.pouzitie === false ? new Map<string, number>() : await pouzitieVZakazkachDb(tx, ids)
  const { globalna, moduly } = await prirazkyModulov(tx)
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.k.zmenilId))
  const polozky = riadky.map(({ k, dodavatelNazov }): PolozkaCennika => {
    const historia = ceny.get(k.id) ?? []
    const cena = aktualnaCena(historia, datum)
    const prirazka = (k.modulKod ? moduly.get(k.modulKod) : undefined) ?? globalna
    const predaj = predajCennika(cena, prirazka)
    return {
      id: k.id,
      kod: k.kod,
      nazov: k.nazov,
      mj: k.mj,
      popis: k.popis,
      modulKod: k.modulKod,
      sekcia: k.sekcia,
      udaje: { ...k.udaje },
      poradie: k.poradie,
      predvoleneMnozstvo: kanon(k.predvoleneMnozstvo),
      predvolenaVazba: k.predvolenaVazba,
      poznamka: k.poznamka,
      dodavatel: k.dodavatelId && dodavatelNazov !== null ? { id: k.dodavatelId, nazov: dodavatelNazov } : null,
      aktivna: k.aktivna,
      cena,
      buducaCena: buducaCena(historia, datum),
      rezim: predaj.rezim,
      prirazka,
      nakupMj: predaj.nakupMj,
      predajMj: predaj.predajMj,
      pouzitaVZakazkach: pouzitie.get(k.id) ?? 0,
      verziaRiadku: k.verziaRiadku,
      zmenene: zmenene(k, mena),
    }
  })
  return { polozky, ceny }
}

/** Poradie sekcií šablóny podľa modulu (kľúč sekcie → index) na triedenie cenníka. */
async function poradieSekcii(tx: DbAleboTransakcia): Promise<Map<string, Map<string, number>>> {
  const sablony = await tx
    .select({ modulKod: sablonaSekcie.modulKod, nazov: sablonaSekcie.nazov })
    .from(sablonaSekcie)
    .where(eq(sablonaSekcie.aktivna, true))
    .orderBy(asc(sablonaSekcie.modulKod), asc(sablonaSekcie.poradie), sql`${sablonaSekcie.nazov} collate "sk-x-icu"`)
  const mapa = new Map<string, Map<string, number>>()
  for (const s of sablony) {
    const m = mapa.get(s.modulKod) ?? new Map<string, number>()
    if (!m.has(klucSekcie(s.nazov))) m.set(klucSekcie(s.nazov), m.size)
    mapa.set(s.modulKod, m)
  }
  return mapa
}

/** Triedenie cenníka: modul (poradie lib/moduly), sekcia (šablóna, potom ostatné podľa názvu, nezaradené na konci), poradie, názov. */
function zorad(polozky: PolozkaCennika[], sekcie: Map<string, Map<string, number>>): PolozkaCennika[] {
  const indexSekcie = (p: PolozkaCennika): [number, string] => {
    const kluc = klucSekcie(p.sekcia)
    if (kluc === '') return [Number.MAX_SAFE_INTEGER, '']
    const i = sekcie.get(p.modulKod ?? '')?.get(kluc)
    return i === undefined ? [1_000_000, kluc] : [i, '']
  }
  return polozky.sort((a, b) => {
    const [sa, na] = indexSekcie(a)
    const [sb, nb] = indexSekcie(b)
    return (
      indexModulu(a.modulKod) - indexModulu(b.modulKod) ||
      sa - sb ||
      na.localeCompare(nb, 'sk') ||
      a.poradie - b.poradie ||
      a.nazov.localeCompare(b.nazov, 'sk') ||
      (a.id < b.id ? -1 : 1)
    )
  })
}

/**
 * Zoznam cenníka s filtrami (konfigurátor, sekcia – '' = nezaradené, dodávateľ – „bez“ = bez dodávateľa, bez ceny,
 * archivované, hľadanie v názve, kóde a výrobcovi bez diakritiky) a stránkovaním. Poradie: modul, sekcia podľa
 * šablóny, poradie, názov.
 */
export async function zoznamCennikaDb(tx: DbAleboTransakcia, f: FilterCennika, datum: string = dnesnyDatum()): Promise<Strana<PolozkaCennika>> {
  const podmienky: SQL[] = []
  if (f.modul) podmienky.push(eq(katalogPolozka.modulKod, f.modul))
  if (f.dodavatelId === 'bez') podmienky.push(isNull(katalogPolozka.dodavatelId))
  else if (f.dodavatelId) podmienky.push(eq(katalogPolozka.dodavatelId, f.dodavatelId))
  if (f.archivovane !== 'vsetky') podmienky.push(eq(katalogPolozka.aktivna, f.archivovane === 'aktivne'))
  let riadky = await riadkyKatalogu(tx, podmienky.length ? and(...podmienky) : undefined)
  if (f.sekcia !== undefined) {
    const kluc = klucSekcie(f.sekcia)
    riadky = riadky.filter((r) => klucSekcie(r.k.sekcia) === kluc)
  }
  if (f.hladat?.trim()) riadky = riadky.filter((r) => zhodaHladania({ nazov: r.k.nazov, kod: r.k.kod, udaje: r.k.udaje }, f.hladat ?? ''))
  // ceny pre všetky (filter „bez ceny“), použitie iba pre stránku
  let { polozky } = await zostav(tx, riadky, datum, { pouzitie: false })
  if (f.bezCeny) polozky = polozky.filter((p) => p.rezim === 'bezCeny')
  zorad(polozky, await poradieSekcii(tx))
  const spolu = polozky.length
  const pocetStran = Math.max(1, Math.ceil(spolu / f.naStranu))
  const strana = Math.min(f.strana, pocetStran)
  const stranka = polozky.slice((strana - 1) * f.naStranu, strana * f.naStranu)
  const pouzitie = await pouzitieVZakazkachDb(tx, stranka.map((p) => p.id))
  return {
    polozky: stranka.map((p) => ({ ...p, pouzitaVZakazkach: pouzitie.get(p.id) ?? 0 })),
    spolu,
    strana,
    naStranu: f.naStranu,
    pocetStran,
  }
}

/** Zákazky, ktoré položku cenníka používajú (najviac 50, najnovšie zmenené prvé). */
async function zakazkySPolozkou(tx: DbAleboTransakcia, id: string): Promise<ZakazkaSPolozkou[]> {
  const riadky = await tx.execute<{ id: string; nazov: string; archivovana: boolean; cislo: number }>(sql`
    select z.id, z.nazov, z.archivovana_kedy is not null as archivovana, max(v.cislo)::int as cislo
    from ${zakazka} z
    join ${verziaRozpoctu} v on v.zakazka_id = z.id
    join ${modul} m on m.verzia_id = v.id
    join ${polozka} p on p.modul_id = m.id
    where p.katalog_polozka_id = ${id}
    group by z.id
    order by max(z.zmenene) desc
    limit 50`)
  return riadky.rows.map((r) => ({ id: r.id, nazov: r.nazov, archivovana: r.archivovana, poslednaVerzia: r.cislo }))
}

/** Detail položky cenníka s celou históriou cien a zákazkami, ktoré ju používajú; neexistuje → null. */
export async function detailPolozkyCennikaDb(tx: DbAleboTransakcia, id: string, datum: string = dnesnyDatum()): Promise<DetailPolozkyCennika | null> {
  const riadky = await riadkyKatalogu(tx, eq(katalogPolozka.id, id))
  if (riadky.length === 0) return null
  const { polozky, ceny } = await zostav(tx, riadky, datum)
  return { ...(polozky[0] as PolozkaCennika), ceny: ceny.get(id) ?? [], zakazky: await zakazkySPolozkou(tx, id) }
}

// ---------------------------------------------------------------------------------------------------------------
// Zápis
// ---------------------------------------------------------------------------------------------------------------

async function overDodavatela(tx: DbAleboTransakcia, id: string | null | undefined): Promise<void> {
  if (!id) return
  const [d] = await tx.select({ id: dodavatel.id }).from(dodavatel).where(eq(dodavatel.id, id))
  if (!d) throw new ChybaDat('neexistuje', 'Dodávateľ neexistuje – načítajte stránku znova.')
}

async function overKod(tx: DbAleboTransakcia, kod: string | null | undefined, okrem?: string): Promise<void> {
  if (!kod) return
  const [x] = await tx
    .select({ nazov: katalogPolozka.nazov })
    .from(katalogPolozka)
    .where(okrem ? and(eq(katalogPolozka.kod, kod), ne(katalogPolozka.id, okrem)) : eq(katalogPolozka.kod, kod))
  if (x) throw new ChybaDat('konflikt', `Kód „${kod}“ už má položka cenníka „${x.nazov}“.`)
}

/** Poradie na koniec sekcie modulu. */
async function poradieNaKoniec(tx: DbAleboTransakcia, modulKod: string | null, sekcia: string): Promise<number> {
  const [r] = await tx
    .select({ max: sql<number>`coalesce(max(${katalogPolozka.poradie}), 0)::int` })
    .from(katalogPolozka)
    .where(and(modulKod === null ? isNull(katalogPolozka.modulKod) : eq(katalogPolozka.modulKod, modulKod), sql`lower(btrim(${katalogPolozka.sekcia})) = ${klucSekcie(sekcia)}`))
  return (r?.max ?? 0) + 1
}

/** Cena do záznamu: hodnoty, ktoré sa uložia (presnosť stĺpcov), a súhrn do AuditLogu. */
export type ZaznamCeny = ZakladCeny & {
  platnostOd: string
  predajMj?: Cislo | null
  zdrojPopis: string
  dodavatelId: string | null
}

const suhrnCeny = (c: (ZakladCeny & { platnostOd: string; zdroj?: string }) | null) =>
  c === null ? null : { platnostOd: c.platnostOd, nakupMj: c.nakupMj, cennikovaCena: c.cennikovaCena, rabat: c.rabat, ...(c.zdroj ? { zdroj: c.zdroj } : {}) }

/**
 * Nový záznam histórie cien (nič sa neprepisuje). Audit: `katalog_polozka`, pole `cena`, stará = cena platná k dátumu
 * novej ceny, nová = nová cena. Vráti id ceny.
 */
export async function vlozCenuDb(
  tx: DbAleboTransakcia,
  katalogPolozkaId: string,
  cena: ZaznamCeny,
  k: KontextZapisu,
  zdroj: ZdrojCenyCennika,
  zdrojZakazkaId: string | null = null,
  audit?: ZaznamAuditu[],
): Promise<string> {
  const kde = 'Cena'
  const predosle = aktualnaCena(
    (await tx
      .select({ id: katalogCena.id, platnostOd: katalogCena.platnostOd, vytvorene: katalogCena.vytvorene, nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena, rabat: katalogCena.rabat })
      .from(katalogCena)
      .where(eq(katalogCena.katalogPolozkaId, katalogPolozkaId))).map((c) => ({ ...c, vytvorene: c.vytvorene.toISOString() })),
    cena.platnostOd,
  )
  const [vlozena] = await tx
    .insert(katalogCena)
    .values({
      katalogPolozkaId,
      platnostOd: cena.platnostOd,
      nakupMj: cena.nakupMj === null ? null : doStlpca(cena.nakupMj, 'cenaMj', kde),
      cennikovaCena: cena.cennikovaCena === null ? null : doStlpca(cena.cennikovaCena, 'cenaMj', kde),
      rabat: cena.rabat === null ? null : doStlpca(cena.rabat, 'podiel', kde),
      predajMj: cena.predajMj == null ? null : doStlpca(cena.predajMj, 'cenaMj', kde),
      zdroj,
      zdrojPopis: cena.zdrojPopis.slice(0, 300),
      zdrojZakazkaId,
      dodavatelId: cena.dodavatelId,
      vytvorilId: k.ktoId,
    })
    .returning({ id: katalogCena.id })
  const zaznam = zaznamSpravy(
    k,
    'katalog_polozka',
    katalogPolozkaId,
    'cena',
    predosle ? suhrnCeny({ platnostOd: predosle.platnostOd, nakupMj: kanon(predosle.nakupMj), cennikovaCena: kanon(predosle.cennikovaCena), rabat: kanon(predosle.rabat) }) : null,
    { ...suhrnCeny({ ...cena, zdroj }), id: vlozena!.id },
  )
  if (audit) audit.push(zaznam)
  else await zapisAudit(tx, [zaznam])
  return vlozena!.id
}

/** Nová cena z formulára (platnosť prázdna = dnes, zdroj „rucne“). */
export async function novaCenaDb(tx: DbAleboTransakcia, id: string, cena: NovaCena, k: KontextZapisu): Promise<string> {
  const [r] = await tx.select({ id: katalogPolozka.id, dodavatelId: katalogPolozka.dodavatelId }).from(katalogPolozka).where(eq(katalogPolozka.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje.')
  await overDodavatela(tx, cena.dodavatelId)
  return vlozCenuDb(
    tx,
    id,
    { ...cena, platnostOd: cena.platnostOd ?? dnesnyDatum(), dodavatelId: cena.dodavatelId ?? r.dodavatelId },
    k,
    'rucne',
  )
}

/** Hodnota poľa do DB (čísla s presnosťou stĺpca). */
function hodnotaPola(pole: (typeof POLIA)[number], x: unknown): unknown {
  if (pole === 'predvoleneMnozstvo' && typeof x === 'string') return doStlpca(x, 'mnozstvo', 'Predvolené množstvo')
  return x
}

/** Založí položku cenníka (a prvú cenu). Poradie vynechané = na koniec sekcie. Vráti id. */
export async function zalozPolozkuCennikaDb(tx: DbAleboTransakcia, v: NovaPolozkaCennika, k: KontextZapisu, id?: string): Promise<string> {
  await overDodavatela(tx, v.dodavatelId)
  await overKod(tx, v.kod)
  const poradie = v.poradie ?? (await poradieNaKoniec(tx, v.modulKod, v.sekcia))
  const hodnoty = {
    nazov: v.nazov,
    mj: v.mj,
    modulKod: v.modulKod,
    sekcia: v.sekcia,
    kod: v.kod,
    popis: v.popis,
    udaje: v.udaje,
    poradie,
    predvoleneMnozstvo: v.predvoleneMnozstvo === null ? null : doStlpca(v.predvoleneMnozstvo, 'mnozstvo', 'Predvolené množstvo'),
    predvolenaVazba: v.predvolenaVazba,
    poznamka: v.poznamka,
    dodavatelId: v.dodavatelId,
  }
  const [r] = await tx
    .insert(katalogPolozka)
    .values({ ...(id ? { id } : {}), ...hodnoty, zmenilId: k.ktoId })
    .returning({ id: katalogPolozka.id })
  const novaId = r!.id
  await zapisAudit(tx, [zaznamSpravy(k, 'katalog_polozka', novaId, null, null, { ...hodnoty, predvoleneMnozstvo: v.predvoleneMnozstvo })])
  if (v.cena) {
    await vlozCenuDb(tx, novaId, { ...v.cena, platnostOd: v.cena.platnostOd ?? dnesnyDatum(), dodavatelId: v.cena.dodavatelId ?? v.dodavatelId }, k, 'rucne')
  }
  return novaId
}

/**
 * Úprava položky cenníka (iba zmenené polia; audit stará → nová). `ocakavanaVerzia` = verzia riadku, ktorú admin
 * videl (súbežná úprava). Vráti novú verziu riadku.
 */
export async function upravPolozkuCennikaDb(
  tx: DbAleboTransakcia,
  id: string,
  zmeny: ZmenyPolozkyCennika,
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<number> {
  const [r] = await tx.select().from(katalogPolozka).where(eq(katalogPolozka.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Položku „${r.nazov}“`)
  const nove: Record<string, unknown> = {}
  const audit: ZaznamAuditu[] = []
  for (const pole of POLIA) {
    const hodnota = zmeny[pole]
    if (hodnota === undefined) continue
    const stara = pole === 'predvoleneMnozstvo' ? kanon(r.predvoleneMnozstvo) : r[pole]
    if (rovnakeHodnoty(stara, hodnota, CISELNE.has(pole))) continue
    nove[pole] = hodnotaPola(pole, hodnota)
    audit.push(zaznamSpravy(k, 'katalog_polozka', id, pole, stara, hodnota))
  }
  if (audit.length === 0) return r.verziaRiadku
  if (nove.dodavatelId !== undefined) await overDodavatela(tx, nove.dodavatelId as string | null)
  if (nove.kod !== undefined) await overKod(tx, nove.kod as string | null, id)
  const [u] = await tx
    .update(katalogPolozka)
    .set({ ...(nove as Partial<RiadokKatalogu>), zmenilId: k.ktoId })
    .where(eq(katalogPolozka.id, id))
    .returning({ verziaRiadku: katalogPolozka.verziaRiadku })
  await zapisAudit(tx, audit)
  return u!.verziaRiadku
}

/** Archivuje / obnoví položky cenníka (zmenené iba tie, ktoré v cieľovom stave ešte nie sú). */
export async function archivujPolozkyCennikaDb(tx: DbAleboTransakcia, ids: readonly string[], archivovat: boolean, k: KontextZapisu): Promise<VysledokHromadnejAkcie> {
  const zmenene = await tx
    .update(katalogPolozka)
    .set({ aktivna: !archivovat, zmenilId: k.ktoId })
    .where(and(inArray(katalogPolozka.id, [...ids]), eq(katalogPolozka.aktivna, archivovat)))
    .returning({ id: katalogPolozka.id })
  await zapisAudit(
    tx,
    zmenene.map((r) => zaznamSpravy(k, 'katalog_polozka', r.id, 'aktivna', archivovat, !archivovat)),
  )
  const ine = await tx.select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov }).from(katalogPolozka).where(inArray(katalogPolozka.id, [...ids]))
  const zmeneneIds = new Set(zmenene.map((r) => r.id))
  const najdene = new Set(ine.map((r) => r.id))
  return {
    zmenene: zmenene.length,
    preskocene: [
      ...ine.filter((r) => !zmeneneIds.has(r.id)).map((r) => ({ id: r.id, nazov: r.nazov, dovod: archivovat ? 'už je archivovaná' : 'nie je archivovaná' })),
      ...ids.filter((id) => !najdene.has(id)).map((id) => ({ id, nazov: '', dovod: 'neexistuje' })),
    ],
  }
}

/** Kópia položky (názov „… (kópia)“, bez kódu, rovnaká sekcia a poradie) s aktuálnou cenou platnou od dnes. */
export async function duplikujPolozkuCennikaDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<string> {
  const [r] = await tx.select().from(katalogPolozka).where(eq(katalogPolozka.id, id))
  if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje.')
  const novaId = await zalozPolozkuCennikaDb(
    tx,
    {
      nazov: `${r.nazov.slice(0, 490)} (kópia)`,
      mj: r.mj,
      modulKod: r.modulKod ?? '',
      sekcia: r.sekcia,
      kod: null,
      popis: r.popis,
      udaje: { ...r.udaje },
      poradie: r.poradie,
      predvoleneMnozstvo: kanon(r.predvoleneMnozstvo),
      predvolenaVazba: r.predvolenaVazba,
      poznamka: r.poznamka,
      dodavatelId: r.dodavatelId,
      cena: undefined,
    },
    k,
  )
  if (r.modulKod === null) await tx.update(katalogPolozka).set({ modulKod: null }).where(eq(katalogPolozka.id, novaId))
  const ceny = (await cenyPoloziek(tx, [id])).get(id) ?? []
  const cena = aktualnaCena(ceny)
  if (cena) {
    await vlozCenuDb(
      tx,
      novaId,
      { ...cena, platnostOd: dnesnyDatum(), zdrojPopis: `kópia položky „${r.nazov}“`.slice(0, 300), dodavatelId: cena.dodavatel?.id ?? r.dodavatelId },
      k,
      'rucne',
    )
  }
  return novaId
}

/**
 * Hromadná zmena cien o percento: každej položke so zoznamu nový cenový záznam (nákup aj cenník × (1 + p / 100),
 * rabat ostáva) platný od `platnostOd` (prázdne = dnes); základ = cena platná k tomu dátumu. Bez ceny → preskočená.
 */
export async function zmenCenyOPercentoDb(
  tx: DbAleboTransakcia,
  ids: readonly string[],
  percento: Cislo,
  moznosti: { platnostOd: string | null; zdrojPopis: string },
  k: KontextZapisu,
): Promise<VysledokHromadnejAkcie> {
  const platnostOd = moznosti.platnostOd ?? dnesnyDatum()
  const polozky = await tx.select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, dodavatelId: katalogPolozka.dodavatelId }).from(katalogPolozka).where(inArray(katalogPolozka.id, [...ids]))
  const ceny = await cenyPoloziek(tx, polozky.map((p) => p.id))
  const vysledok: VysledokHromadnejAkcie = { zmenene: 0, preskocene: [] }
  const audit: ZaznamAuditu[] = []
  const zdrojPopis = moznosti.zdrojPopis.trim() || `hromadná zmena ${percento.startsWith('-') ? '' : '+'}${percento.replace('.', ',')} %`
  for (const p of polozky) {
    const zaklad = aktualnaCena(ceny.get(p.id) ?? [], platnostOd)
    const nova = cenaZmenenaOPercento(zaklad, percento)
    if (!nova || !zaklad) {
      vysledok.preskocene.push({ id: p.id, nazov: p.nazov, dovod: 'nemá cenu' })
      continue
    }
    await vlozCenuDb(tx, p.id, { ...nova, platnostOd, zdrojPopis, dodavatelId: zaklad.dodavatel?.id ?? p.dodavatelId }, k, 'rucne', null, audit)
    vysledok.zmenene += 1
  }
  const najdene = new Set(polozky.map((p) => p.id))
  for (const id of ids) if (!najdene.has(id)) vysledok.preskocene.push({ id, nazov: '', dovod: 'neexistuje' })
  await zapisAudit(tx, audit)
  return vysledok
}

/** Presun položiek do sekcie (názov; '' = nezaradené). Poradie v sekcii ostáva. */
export async function presunDoSekcieDb(tx: DbAleboTransakcia, ids: readonly string[], sekcia: string, k: KontextZapisu): Promise<VysledokHromadnejAkcie> {
  const nazov = sekcia.trim()
  const stare = await tx.select({ id: katalogPolozka.id, sekcia: katalogPolozka.sekcia }).from(katalogPolozka).where(inArray(katalogPolozka.id, [...ids]))
  const menit = stare.filter((r) => r.sekcia !== nazov)
  if (menit.length > 0) {
    await tx.update(katalogPolozka).set({ sekcia: nazov, zmenilId: k.ktoId }).where(inArray(katalogPolozka.id, menit.map((r) => r.id)))
    await zapisAudit(tx, menit.map((r) => zaznamSpravy(k, 'katalog_polozka', r.id, 'sekcia', r.sekcia, nazov)))
  }
  const najdene = new Set(stare.map((r) => r.id))
  return {
    zmenene: menit.length,
    preskocene: [
      ...stare.filter((r) => r.sekcia === nazov).map((r) => ({ id: r.id, nazov: '', dovod: 'už je v tejto sekcii' })),
      ...ids.filter((id) => !najdene.has(id)).map((id) => ({ id, nazov: '', dovod: 'neexistuje' })),
    ],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Konfigurátor
// ---------------------------------------------------------------------------------------------------------------

/** Cena na výber v konfigurátore (iba potrebné stĺpce). */
type CenaVyberu = { id: string; platnostOd: string; vytvorene: string; nakupMj: Cislo | null; cennikovaCena: Cislo | null; rabat: Cislo | null }

/** Ceny s platnosťou ≤ dátum podľa položky – z nich `aktualnaCena`. */
async function aktualneCeny(tx: DbAleboTransakcia, ids: readonly string[], datum: string): Promise<Map<string, CenaVyberu[]>> {
  const mapa = new Map<string, CenaVyberu[]>()
  if (ids.length === 0) return mapa
  const riadky = await tx
    .select({ id: katalogCena.id, kpId: katalogCena.katalogPolozkaId, platnostOd: katalogCena.platnostOd, vytvorene: katalogCena.vytvorene, nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena, rabat: katalogCena.rabat })
    .from(katalogCena)
    .where(and(inArray(katalogCena.katalogPolozkaId, [...ids]), sql`${katalogCena.platnostOd} <= ${datum}`))
  for (const r of riadky) {
    const zoznam = mapa.get(r.kpId) ?? []
    zoznam.push({ id: r.id, platnostOd: r.platnostOd, vytvorene: r.vytvorene.toISOString(), nakupMj: kanon(r.nakupMj), cennikovaCena: kanon(r.cennikovaCena), rabat: kanon(r.rabat) })
    mapa.set(r.kpId, zoznam)
  }
  return mapa
}

/**
 * Upozornenie na starú cenu (Správa → Ceny a prirážky): po koľkých mesiacoch a hranica k dátumu (cena platná od
 * skoršieho dňa je stará); vypnuté → null.
 */
export async function staraCenaDb(tx: DbAleboTransakcia, datum: string = dnesnyDatum()): Promise<{ mesiacov: number; hranica: string } | null> {
  const [n] = await tx.select({ m: nastavenia.staraCenaMesiacov }).from(nastavenia).where(eq(nastavenia.id, 1))
  const mesiacov = n?.m ?? null
  return mesiacov === null ? null : { mesiacov, hranica: hranicaStarejCeny(mesiacov, datum) }
}

function polozkaKonfiguratora(r: RiadokSDodavatelom, ceny: CenaVyberu | null, prirazka: Cislo, hranica: string | null): PolozkaKonfiguratora {
  const k = r.k
  const cena = ceny ? { nakupMj: ceny.nakupMj, cennikovaCena: ceny.cennikovaCena, rabat: ceny.rabat } : null
  const predaj = predajCennika(cena, prirazka)
  return {
    id: k.id,
    kod: k.kod,
    nazov: k.nazov,
    mj: k.mj,
    modulKod: k.modulKod ?? '',
    sekcia: k.sekcia,
    poradie: k.poradie,
    udaje: { ...k.udaje },
    dodavatel: k.dodavatelId && r.dodavatelNazov !== null ? { id: k.dodavatelId, nazov: r.dodavatelNazov } : null,
    predvoleneMnozstvo: kanon(k.predvoleneMnozstvo),
    predvolenaVazba: k.predvolenaVazba,
    cena: rezimCeny(cena) === 'bezCeny' ? null : cena,
    cenaPlatiOd: ceny?.platnostOd ?? null,
    rezim: predaj.rezim,
    nakupMj: predaj.nakupMj,
    predajMj: predaj.predajMj,
    staraCena: predaj.rezim !== 'bezCeny' && jeStaraCena(ceny?.platnostOd ?? null, hranica),
  }
}

/**
 * Cenník modulu pre konfigurátor jedným volaním (4–5 dotazov bez ohľadu na počet položiek): aktívne položky
 * s aktuálnou cenou k dátumu, dodávateľom a údajmi, zoskupené do sekcií v poradí šablóny (aj prázdne) + sekcie mimo
 * šablóny + nezaradené. `prirazka` = prirážka modulu zákazky (vynechaná = predvolená zo Správy / Nastavení).
 */
export async function cennikModuluDb(
  tx: DbAleboTransakcia,
  modulKod: string,
  moznosti: { datum?: string; prirazka?: Cislo } = {},
): Promise<CennikModulu> {
  const datum = moznosti.datum ?? dnesnyDatum()
  const riadky = await riadkyKatalogu(tx, and(eq(katalogPolozka.modulKod, modulKod), eq(katalogPolozka.aktivna, true)))
  const ceny = await aktualneCeny(tx, riadky.map((r) => r.k.id), datum)
  const prirazka = moznosti.prirazka ?? (await prirazkyModulov(tx)).moduly.get(modulKod) ?? '0.2'
  const sablona = await tx
    .select({ id: sablonaSekcie.id, nazov: sablonaSekcie.nazov, poradie: sablonaSekcie.poradie })
    .from(sablonaSekcie)
    .where(and(eq(sablonaSekcie.modulKod, modulKod), eq(sablonaSekcie.aktivna, true)))
  const staraCena = await staraCenaDb(tx, datum)
  const polozky = riadky.map((r) => polozkaKonfiguratora(r, aktualnaCena(ceny.get(r.k.id) ?? [], datum), prirazka, staraCena?.hranica ?? null))
  const dodavatelia = new Map<string, DodavatelOdkaz>()
  for (const p of polozky) if (p.dodavatel) dodavatelia.set(p.dodavatel.id, p.dodavatel)
  return {
    modulKod,
    prirazka,
    datum,
    sekcie: zoskupDoSekcii(polozky, sablona),
    dodavatelia: [...dodavatelia.values()].sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk')),
    pocetPoloziek: polozky.length,
    staraCena,
  }
}

/**
 * Našepkávanie z cenníka celej firmy (vlastná položka v konfigurátore): aktívne položky, ktoré sedia na dotaz
 * (názov, kód, výrobca bez diakritiky); položky `modulKod` prvé, potom podľa modulu a názvu. Prázdny dotaz → [].
 */
export async function hladajVCennikuDb(
  tx: DbAleboTransakcia,
  dotaz: string,
  moznosti: { modulKod?: string; limit?: number; datum?: string; prirazka?: Cislo } = {},
): Promise<PolozkaKonfiguratora[]> {
  if (dotaz.trim() === '') return []
  const datum = moznosti.datum ?? dnesnyDatum()
  const limit = Math.min(Math.max(moznosti.limit ?? 20, 1), 100)
  const riadky = (await riadkyKatalogu(tx, eq(katalogPolozka.aktivna, true)))
    .filter((r) => zhodaHladania({ nazov: r.k.nazov, kod: r.k.kod, udaje: r.k.udaje }, dotaz))
    .sort(
      (a, b) =>
        Number(b.k.modulKod === moznosti.modulKod) - Number(a.k.modulKod === moznosti.modulKod) ||
        indexModulu(a.k.modulKod) - indexModulu(b.k.modulKod) ||
        a.k.nazov.localeCompare(b.k.nazov, 'sk'),
    )
    .slice(0, limit)
  const ceny = await aktualneCeny(tx, riadky.map((r) => r.k.id), datum)
  const { moduly, globalna } = await prirazkyModulov(tx)
  const hranica = (await staraCenaDb(tx, datum))?.hranica ?? null
  return riadky.map((r) => {
    const prirazka = r.k.modulKod === moznosti.modulKod && moznosti.prirazka ? moznosti.prirazka : ((r.k.modulKod ? moduly.get(r.k.modulKod) : undefined) ?? globalna)
    return polozkaKonfiguratora(r, aktualnaCena(ceny.get(r.k.id) ?? [], datum), prirazka, hranica)
  })
}
