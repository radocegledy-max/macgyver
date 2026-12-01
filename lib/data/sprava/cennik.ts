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
  poctyFiltrov,
  predajCennika,
  rezimCeny,
  zhodaHladania,
  zoskupDoSekcii,
  type FilterPoctov,
  type PolozkaFiltra,
  type ZakladCeny,
  type ZdrojCenyCennika,
} from '@/lib/cennik'
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import type { ObrazokCennika } from '@/lib/cennik/obrazok'
import { dodavatel, katalogCena, katalogPolozka, konfiguratorDefinicia, modul, nastavenia, nastavenieModulu, obrazokCennika, polozka, pouzivatel, sablonaSekcie, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import type { ZdrojZmeny } from '@/lib/db/typy'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { cenaBezDphN } from '@/lib/kalkulacia/dph-cennika'
import { eur, fcislo, NB, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { predajPriVlastnejPrirazke, prirazkaZPredaja } from '@/lib/kalkulacia/konfigurator/ceny'
import { MODULY } from '@/lib/moduly'
import type {
  CenaPolozkyCennika,
  CennikModulu,
  DetailPolozkyCennika,
  DodavatelFiltra,
  PolozkaCennika,
  PoctyCennika,
  PolozkaKonfiguratora,
  Strana,
  VysledokHromadnejAkcie,
  ZakazkaSPolozkou,
} from '@/lib/sprava/typy'
import type { FilterCennika, NovaCena, NovaPolozkaCennika, ZmenyPolozkyCennika } from '@/lib/sprava/vstupy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { doStlpca } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import { nastavObrazokPolozkyDb } from './obrazky'
import { indexModulu, kanon, menaPouzivatelov, overVerziu, prirazkyModulov, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'
import { pouzitieVZostavachDb, textPouzitiaPolozky, zostavySPolozkouDb } from './zostavy'

type RiadokKatalogu = typeof katalogPolozka.$inferSelect
type RiadokSDodavatelom = { k: RiadokKatalogu; dodavatelNazov: string | null; dodavatelAktivny: boolean | null; obrazok: ObrazokCennika | null }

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
  'vlastnaPrirazka',
] as const satisfies readonly (keyof ZmenyPolozkyCennika & keyof RiadokKatalogu)[]

const CISELNE = new Set<string>(['predvoleneMnozstvo', 'vlastnaPrirazka'])

/**
 * Konfigurátory, ktorých aktívna definícia predáva podľa cenníka (`predajZCennika` – 04 Elektroinštalácia): iba ich
 * položky berú vlastnú prirážku (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §10.1 bod 11) – inde by údaj „vlastná prirážka“
 * klamal (starý konfigurátor ju neberie).
 */
export async function modulySPredajomZCennikaDb(tx: DbAleboTransakcia): Promise<Set<string>> {
  const riadky = await tx
    .select({ kod: nastavenieModulu.modulKod })
    .from(nastavenieModulu)
    .innerJoin(konfiguratorDefinicia, eq(konfiguratorDefinicia.id, nastavenieModulu.definiciaId))
    .where(sql`(${konfiguratorDefinicia.dokument} ->> 'predajZCennika') = 'true'`)
  return new Set(riadky.map((r) => r.kod))
}

/**
 * Konfigurátory, ktorých aktívna definícia berie cenu z cenníka dodávateľa ako nákup (`cennikAkoNakup` – kolo k25 R3,
 * po doplnení 02 Stavba – materiál): predaj ich položky s cenníkovou cenou je (cenník − rabat) × (1 + prirážka), ako
 * v zákazke – nie cenníková cena (fáza C k25).
 */
export async function modulySCennikomAkoNakupDb(tx: DbAleboTransakcia): Promise<Set<string>> {
  const riadky = await tx
    .select({ kod: nastavenieModulu.modulKod })
    .from(nastavenieModulu)
    .innerJoin(konfiguratorDefinicia, eq(konfiguratorDefinicia.id, nastavenieModulu.definiciaId))
    .where(sql`(${konfiguratorDefinicia.dokument} ->> 'cennikAkoNakup') = 'true'`)
  return new Set(riadky.map((r) => r.kod))
}

// ---------------------------------------------------------------------------------------------------------------
// Načítanie
// ---------------------------------------------------------------------------------------------------------------

/** Riadky katalógu s dodávateľom a údajmi obrázka (bez jeho dát). */
async function riadkyKatalogu(tx: DbAleboTransakcia, podmienka: SQL | undefined): Promise<RiadokSDodavatelom[]> {
  const riadky = await tx
    .select({
      k: katalogPolozka,
      dodavatelNazov: dodavatel.nazov,
      dodavatelAktivny: dodavatel.aktivny,
      obrazokTyp: obrazokCennika.typ,
      obrazokSirka: obrazokCennika.sirka,
      obrazokVyska: obrazokCennika.vyska,
      obrazokVelkost: obrazokCennika.velkost,
    })
    .from(katalogPolozka)
    .leftJoin(dodavatel, eq(dodavatel.id, katalogPolozka.dodavatelId))
    .leftJoin(obrazokCennika, eq(obrazokCennika.id, katalogPolozka.obrazokId))
    .where(podmienka)
  return riadky.map((r) => ({
    k: r.k,
    dodavatelNazov: r.dodavatelNazov,
    dodavatelAktivny: r.dodavatelAktivny,
    obrazok:
      r.k.obrazokId && r.obrazokTyp !== null && r.obrazokSirka !== null && r.obrazokVyska !== null && r.obrazokVelkost !== null
        ? { id: r.k.obrazokId, typ: r.obrazokTyp, sirka: r.obrazokSirka, vyska: r.obrazokVyska, velkost: r.obrazokVelkost }
        : null,
  }))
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
  const vZostavach = moznosti.pouzitie === false ? new Map<string, number>() : await pouzitieVZostavachDb(tx, ids)
  const { globalna, moduly } = await prirazkyModulov(tx)
  const sModulom = riadky.some((r) => r.k.modulKod !== null)
  const sPredajomZCennika = sModulom ? await modulySPredajomZCennikaDb(tx) : new Set<string>()
  const sCennikomAkoNakup = sModulom ? await modulySCennikomAkoNakupDb(tx) : new Set<string>()
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.k.zmenilId))
  const polozky = riadky.map(({ k, dodavatelNazov, obrazok }): PolozkaCennika => {
    const historia = ceny.get(k.id) ?? []
    const cena = aktualnaCena(historia, datum)
    const prirazka = (k.modulKod ? moduly.get(k.modulKod) : undefined) ?? globalna
    // cena z cenníka dodávateľa ako nákup (k25 R3): predaj ako v zákazke, (cenník − rabat) × (1 + prirážka)
    const akoNakup = k.modulKod !== null && sCennikomAkoNakup.has(k.modulKod)
    const predaj = predajCennika(cena, prirazka, akoNakup)
    // konfigurátor s predajom z cenníka: položka s vlastnou prirážkou má predaj nákup × (1 + vlastná) – nie pri
    // cenníkovej cene ani bez nákupu (ako snímka cien konfigurátora, `predajPriVlastnejPrirazke`)
    const sVlastnou = k.modulKod !== null && sPredajomZCennika.has(k.modulKod)
    const vlastna = sVlastnou ? kanon(k.vlastnaPrirazka) : null
    const predajVlastny = vlastna !== null && cena ? predajPriVlastnejPrirazke(cena, vlastna) : null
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
      obrazok,
      aktivna: k.aktivna,
      cena,
      buducaCena: buducaCena(historia, datum),
      rezim: predaj.rezim,
      prirazka,
      ...(sVlastnou ? { vlastnaPrirazka: vlastna } : {}),
      ...(akoNakup ? { cennikAkoNakup: true as const } : {}),
      nakupMj: predaj.nakupMj,
      predajMj: predajVlastny ?? predaj.predajMj,
      pouzitaVZakazkach: pouzitie.get(k.id) ?? 0,
      pouzitaVZostavach: vZostavach.get(k.id) ?? 0,
      verziaRiadku: k.verziaRiadku,
      zmenene: zmenene(k, mena),
    }
  })
  return { polozky, ceny }
}

/**
 * Položka nemá k dátumu cenu: posledný cenový záznam s `platnost_od ≤ dátum` (pri zhode neskôr zapísaný, ako
 * `aktualnaCena`) nemá nákup ani cenníkovú cenu, alebo záznam vôbec nie je (`rezimCeny` = „bezCeny“).
 */
function bezCenySql(datum: string): SQL {
  return sql`not coalesce((
    select c.nakup_mj is not null or c.cennikova_cena is not null
    from katalog_cena c
    where c.katalog_polozka_id = ${katalogPolozka.id} and c.platnost_od <= ${datum}
    order by c.platnost_od desc, c.vytvorene desc, c.id desc
    limit 1), false)`
}

/** Podmienky filtra cenníka v SQL (konfigurátor, sekcia, dodávateľ, archív, bez ceny k dátumu); hľadanie nie. */
function podmienkyFiltra(f: Pick<FilterCennika, 'modul' | 'sekcia' | 'dodavatelId' | 'archivovane' | 'bezCeny'>, datum: string): SQL | undefined {
  const podmienky: SQL[] = []
  if (f.modul) podmienky.push(eq(katalogPolozka.modulKod, f.modul))
  if (f.sekcia !== undefined) podmienky.push(sql`lower(btrim(${katalogPolozka.sekcia})) = ${klucSekcie(f.sekcia)}`)
  if (f.dodavatelId === 'bez') podmienky.push(isNull(katalogPolozka.dodavatelId))
  else if (f.dodavatelId) podmienky.push(eq(katalogPolozka.dodavatelId, f.dodavatelId))
  if (f.archivovane !== 'vsetky') podmienky.push(eq(katalogPolozka.aktivna, f.archivovane === 'aktivne'))
  if (f.bezCeny) podmienky.push(bezCenySql(datum))
  return podmienky.length ? and(...podmienky) : undefined
}

/**
 * Poradie cenníka v SQL: konfigurátor (poradie lib/moduly, všeobecné na konci), sekcia (kroky šablóny – aktívne
 * sekcie v poradí šablóny, potom sekcie mimo šablóny podľa názvu, nezaradené na konci), poradie, názov, id.
 */
function poradieCennika(): SQL[] {
  const kodyModulov = sql.join(
    MODULY.map((m) => sql`${m.kod}`),
    sql`, `,
  )
  const kluc = sql`lower(btrim(${katalogPolozka.sekcia}))`
  const krokSablony = sql`(
    select t.r from (
      select lower(btrim(s.nazov)) as k, row_number() over (order by s.poradie, s.nazov collate "sk-x-icu") as r
      from sablona_sekcie s
      where s.modul_kod = ${katalogPolozka.modulKod} and s.aktivna
    ) t
    where t.k = ${kluc}
    order by t.r
    limit 1)`
  return [
    sql`coalesce(array_position(array[${kodyModulov}]::text[], ${katalogPolozka.modulKod}), ${MODULY.length + 1})`,
    sql`case when ${kluc} = '' then 2 when ${krokSablony} is null then 1 else 0 end`,
    sql`${krokSablony} nulls last`,
    sql`${kluc} collate "sk-x-icu"`,
    asc(katalogPolozka.poradie),
    sql`${katalogPolozka.nazov} collate "sk-x-icu"`,
    asc(katalogPolozka.id),
  ]
}

/**
 * Zoznam cenníka s filtrami (konfigurátor, sekcia – '' = nezaradené, dodávateľ – „bez“ = bez dodávateľa, bez ceny,
 * archivované, hľadanie v názve, kóde a výrobcovi bez diakritiky) a stránkovaním. Poradie: modul, sekcia podľa
 * šablóny, poradie, názov.
 *
 * Filtre, poradie aj stránkovanie robí databáza; ceny, história, prirážky a použitie v zákazkách sa skladajú iba pre
 * položky strany. Hľadanie (bez diakritiky v názve, kóde a údajoch – `zhodaHladania`, rovnako ako konfigurátor) ide
 * nad ľahkými riadkami (id, názov, kód, údaje) už zoradenými databázou.
 */
export async function zoznamCennikaDb(tx: DbAleboTransakcia, f: FilterCennika, datum: string = dnesnyDatum()): Promise<Strana<PolozkaCennika>> {
  const kde = podmienkyFiltra(f, datum)
  const poradie = poradieCennika()
  let spolu: number
  let strana: number
  let ids: string[]
  const stranaZ = (n: number) => Math.min(f.strana, Math.max(1, Math.ceil(n / f.naStranu)))
  if (f.hladat?.trim()) {
    const lahke = await tx
      .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, kod: katalogPolozka.kod, udaje: katalogPolozka.udaje })
      .from(katalogPolozka)
      .where(kde)
      .orderBy(...poradie)
    const sediace = lahke.filter((r) => zhodaHladania(r, f.hladat ?? ''))
    spolu = sediace.length
    strana = stranaZ(spolu)
    ids = sediace.slice((strana - 1) * f.naStranu, strana * f.naStranu).map((r) => r.id)
  } else {
    const [c] = await tx.select({ pocet: sql<number>`count(*)::int` }).from(katalogPolozka).where(kde)
    spolu = c?.pocet ?? 0
    strana = stranaZ(spolu)
    const riadky = await tx
      .select({ id: katalogPolozka.id })
      .from(katalogPolozka)
      .where(kde)
      .orderBy(...poradie)
      .limit(f.naStranu)
      .offset((strana - 1) * f.naStranu)
    ids = riadky.map((r) => r.id)
  }
  const riadky = ids.length > 0 ? await riadkyKatalogu(tx, inArray(katalogPolozka.id, ids)) : []
  const podlaId = new Map(riadky.map((r) => [r.k.id, r]))
  const { polozky } = await zostav(
    tx,
    ids.flatMap((id) => podlaId.get(id) ?? []),
    datum,
  )
  return { polozky, spolu, strana, naStranu: f.naStranu, pocetStran: Math.max(1, Math.ceil(spolu / f.naStranu)) }
}

/**
 * Počty pri filtroch obrazovky Cenník (`poctyFiltrov` – každý filter s ostatnými zvolenými) z ľahkých riadkov celého
 * cenníka (aj archivovaného; s `modul` iba cenníka jedného konfigurátora – cenník v nastaveniach konfigurátora):
 * jeden dotaz bez cien, histórie a použitia. Navyše súhrn (aktívne, z nich bez ceny) a kódy väzieb na výmery
 * (našepkávanie vo formulári položky).
 */
export async function poctyCennikaDb(
  tx: DbAleboTransakcia,
  filter: FilterPoctov,
  moznosti: { modul?: string } = {},
  datum: string = dnesnyDatum(),
): Promise<PoctyCennika> {
  const riadky = await tx
    .select({
      nazov: katalogPolozka.nazov,
      kod: katalogPolozka.kod,
      udaje: katalogPolozka.udaje,
      modulKod: katalogPolozka.modulKod,
      sekcia: katalogPolozka.sekcia,
      dodavatelId: katalogPolozka.dodavatelId,
      dodavatelNazov: dodavatel.nazov,
      aktivna: katalogPolozka.aktivna,
      predvolenaVazba: katalogPolozka.predvolenaVazba,
      bezCeny: sql<boolean>`${bezCenySql(datum)}`,
    })
    .from(katalogPolozka)
    .leftJoin(dodavatel, eq(dodavatel.id, katalogPolozka.dodavatelId))
    .where(moznosti.modul ? eq(katalogPolozka.modulKod, moznosti.modul) : undefined)
  const polozky: PolozkaFiltra[] = riadky.map((r) => ({
    nazov: r.nazov,
    kod: r.kod,
    udaje: r.udaje,
    modulKod: r.modulKod,
    sekcia: r.sekcia,
    dodavatel: r.dodavatelId && r.dodavatelNazov !== null ? { id: r.dodavatelId, nazov: r.dodavatelNazov } : null,
    aktivna: r.aktivna,
    rezim: r.bezCeny ? 'bezCeny' : 'inherit',
  }))
  const aktivne = polozky.filter((p) => p.aktivna)
  return {
    ...poctyFiltrov(polozky, filter),
    suhrn: { aktivne: aktivne.length, bezCeny: aktivne.filter((p) => p.rezim === 'bezCeny').length },
    vazby: [...new Set(riadky.flatMap((r) => (r.predvolenaVazba ? [r.predvolenaVazba] : [])))].sort(),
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
  return { ...(polozky[0] as PolozkaCennika), ceny: ceny.get(id) ?? [], zakazky: await zakazkySPolozkou(tx, id), zostavy: await zostavySPolozkouDb(tx, id) }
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
  if (x) throw new ChybaDat('konflikt', `Kód „${kod}“ už má položka cenníka „${x.nazov}“.`, { pole: 'kod', konflikt: 'duplicita' })
}

/** Poradie na koniec sekcie modulu. */
async function poradieNaKoniec(tx: DbAleboTransakcia, modulKod: string | null, sekcia: string): Promise<number> {
  const [r] = await tx
    .select({ max: sql<number>`coalesce(max(${katalogPolozka.poradie}), 0)::int` })
    .from(katalogPolozka)
    .where(and(modulKod === null ? isNull(katalogPolozka.modulKod) : eq(katalogPolozka.modulKod, modulKod), sql`lower(btrim(${katalogPolozka.sekcia})) = ${klucSekcie(sekcia)}`))
  return (r?.max ?? 0) + 1
}

/**
 * Cena zadaná s DPH (kolo k25 R1): sadzba z Nastavení a ceny tak, ako ich admin napísal – do záznamu ide cena bez DPH,
 * toto iba do AuditLogu (História zmien ukáže „zadané 4,10 € s DPH“).
 */
export type ZadanaSDph = { sadzba: Cislo; nakupMj: Cislo | null; cennikovaCena: Cislo | null }

/** Cena do záznamu: hodnoty, ktoré sa uložia (presnosť stĺpcov), a súhrn do AuditLogu. */
export type ZaznamCeny = ZakladCeny & {
  platnostOd: string
  predajMj?: Cislo | null
  zdrojPopis: string
  dodavatelId: string | null
  /** cena bola zadaná s DPH – ceny vyššie sú už bez DPH (kolo k25 R1) */
  sDph?: ZadanaSDph
}

const suhrnCeny = (c: (ZakladCeny & { platnostOd: string; zdroj?: string; sDph?: ZadanaSDph }) | null) =>
  c === null
    ? null
    : { platnostOd: c.platnostOd, nakupMj: c.nakupMj, cennikovaCena: c.cennikovaCena, rabat: c.rabat, ...(c.zdroj ? { zdroj: c.zdroj } : {}), ...(c.sDph ? { sDph: c.sDph } : {}) }

/**
 * Cena z formulára (kolo k25 R1): zadaná s DPH sa prepočíta sadzbou DPH z Nastavení na cenu bez DPH (nákup aj cenníková
 * cena, `cenaBezDph` na presnosť cenníka – cenník je bez DPH); zadané ceny a sadzba idú iba do auditu. Bez DPH ostane,
 * ako je.
 */
async function cenaZFormularaDb(tx: DbAleboTransakcia, cena: NovaCena): Promise<Omit<NovaCena, 'sDph'> & { sDph?: ZadanaSDph }> {
  const { sDph, ...zvysok } = cena
  if (!sDph) return zvysok
  const [n] = await tx.select({ sadzba: nastavenia.predvolenaSadzbaDph }).from(nastavenia).where(eq(nastavenia.id, 1))
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  const sadzba = kanon(n.sadzba) as Cislo
  return {
    ...zvysok,
    nakupMj: cenaBezDphN(cena.nakupMj, sadzba),
    cennikovaCena: cenaBezDphN(cena.cennikovaCena, sadzba),
    sDph: { sadzba, nakupMj: cena.nakupMj, cennikovaCena: cena.cennikovaCena },
  }
}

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

/** Cena / MJ s 2 – 4 desatinnými miestami („0,8777 €“ – ako cenník). */
const eurMj = (x: Cislo) => `${fcislo(x, 2, 4)}${NB}€`

/** Výsledok uloženia predaja zo zákazky pri položke s vlastnou prirážkou. */
export type PredajSVlastnouPrirazkou = {
  /** nový záznam ceny (iba keď sa zmenil nákup) */
  cenaId: string | null
  nakupMj: Cislo
  /** nová vlastná prirážka položky (podiel) */
  prirazka: Cislo
  sprava: string
}

/**
 * Predaj zo zákazky („Uložiť do Správy“ / „Uložiť do cenníka“) pri položke s vlastnou prirážkou v konfigurátore
 * s predajom z cenníka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §10.1 bod 11, rozhodnutie koordinátora (d)): nákup
 * ostane (zo zákazky iný nákup = nový záznam ceny), vlastná prirážka položky sa zmení tak, aby predaj bol zadaná cena –
 * round10(predaj ÷ nákup − 1). Položka bez vlastnej prirážky, s cenníkovou cenou alebo bez nákupu → null (cena sa
 * uloží ako doteraz). Záporná alebo nezmyselná prirážka = `ChybaDat` s vetou.
 */
export async function predajSVlastnouPrirazkouDb(
  tx: DbAleboTransakcia,
  katalogPolozkaId: string,
  c: { nakupMj: Cislo | null; predajMj: Cislo },
  moznosti: { platnostOd: string; zdrojPopis: string; zdrojZakazkaId: string | null },
  k: KontextZapisu,
): Promise<PredajSVlastnouPrirazkou | null> {
  const [p] = await tx.select({ modulKod: katalogPolozka.modulKod, vlastna: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(eq(katalogPolozka.id, katalogPolozkaId)).for('update')
  if (!p || p.vlastna === null || p.modulKod === null || !(await modulySPredajomZCennikaDb(tx)).has(p.modulKod)) return null
  const [aktualna] = await tx
    .select({ nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena })
    .from(katalogCena)
    .where(and(eq(katalogCena.katalogPolozkaId, katalogPolozkaId), sql`${katalogCena.platnostOd} <= ${moznosti.platnostOd}`))
    .orderBy(sql`${katalogCena.platnostOd} desc, ${katalogCena.vytvorene} desc, ${katalogCena.id} desc`)
    .limit(1)
  const nakupCennika = kanon(aktualna?.nakupMj ?? null)
  if (!aktualna || aktualna.cennikovaCena !== null || nakupCennika === null || !d(nakupCennika).gt(0)) return null
  const nakup = c.nakupMj !== null && d(c.nakupMj).gt(0) ? c.nakupMj : nakupCennika
  const vlastna = kanon(p.vlastna) as Cislo
  // predaj, ktorý vlastná prirážka už dáva (na 4 desatinné miesta ako cenník), prirážku nemení (38 % ostane 38 %)
  const terajsi = predajPriVlastnejPrirazke({ nakupMj: nakup, cennikovaCena: null }, vlastna)
  const prirazka = terajsi !== null && d(terajsi).eq(d(c.predajMj)) ? vlastna : prirazkaZPredaja(c.predajMj, nakup)
  if (d(prirazka).isNeg()) {
    throw new ChybaDat('neplatne', `Predaj ${eur(c.predajMj)} je nižší ako nákup ${eurMj(nakup)} – položka s vlastnou prirážkou by predávala so stratou. Cenu zmeňte v Správe › Cenník.`)
  }
  if (d(prirazka).gt(10)) throw new ChybaDat('neplatne', `Predaj ${eur(c.predajMj)} je viac ako 11-násobok nákupu ${eurMj(nakup)} – skontrolujte cenu, alebo ju zmeňte v Správe › Cenník.`)
  const novyNakup = !d(nakup).eq(d(nakupCennika))
  const cenaId = novyNakup
    ? await vlozCenuDb(tx, katalogPolozkaId, { nakupMj: nakup, cennikovaCena: null, rabat: null, predajMj: c.predajMj, platnostOd: moznosti.platnostOd, zdrojPopis: moznosti.zdrojPopis, dodavatelId: null }, k, 'zakazka', moznosti.zdrojZakazkaId)
    : null
  const rovnaka = d(prirazka).eq(d(vlastna))
  if (!rovnaka) await upravPolozkuCennikaDb(tx, katalogPolozkaId, { vlastnaPrirazka: prirazka }, k)
  const text = `vlastná prirážka položky ${rovnaka ? 'ostáva' : 'je teraz'} ${prirazkaVPoli(prirazka)} %`
  return {
    cenaId,
    nakupMj: nakup,
    prirazka,
    sprava:
      rovnaka && !novyNakup
        ? `Správa už má túto cenu – nákup ${eurMj(nakup)}, ${text}.`
        : `Uložené do Správy – nákup ${novyNakup ? 'je teraz' : 'ostáva'} ${eurMj(nakup)}, ${text}; ďalšie zákazky dostanú predaj ${eurMj(c.predajMj)}.`,
  }
}

/** Nová cena z formulára (platnosť prázdna = dnes, zdroj „rucne“; zadaná s DPH sa uloží bez DPH – kolo k25 R1). */
export async function novaCenaDb(tx: DbAleboTransakcia, id: string, cena: NovaCena, k: KontextZapisu): Promise<string> {
  const [r] = await tx.select({ id: katalogPolozka.id, dodavatelId: katalogPolozka.dodavatelId }).from(katalogPolozka).where(eq(katalogPolozka.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje.')
  await overDodavatela(tx, cena.dodavatelId)
  const c = await cenaZFormularaDb(tx, cena)
  return vlozCenuDb(
    tx,
    id,
    { ...c, platnostOd: c.platnostOd ?? dnesnyDatum(), dodavatelId: c.dodavatelId ?? r.dodavatelId },
    k,
    'rucne',
  )
}

/** Hodnota poľa do DB (čísla s presnosťou stĺpca). */
function hodnotaPola(pole: (typeof POLIA)[number], x: unknown): unknown {
  if (pole === 'predvoleneMnozstvo' && typeof x === 'string') return doStlpca(x, 'mnozstvo', 'Predvolené množstvo')
  if (pole === 'vlastnaPrirazka' && typeof x === 'string') return doStlpca(x, 'podiel', 'Vlastná prirážka')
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
    const c = await cenaZFormularaDb(tx, v.cena)
    await vlozCenuDb(tx, novaId, { ...c, platnostOd: c.platnostOd ?? dnesnyDatum(), dodavatelId: c.dodavatelId ?? v.dodavatelId }, k, 'rucne')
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
    const stara = pole === 'predvoleneMnozstvo' ? kanon(r.predvoleneMnozstvo) : pole === 'vlastnaPrirazka' ? kanon(r.vlastnaPrirazka) : r[pole]
    if (rovnakeHodnoty(stara, hodnota, CISELNE.has(pole))) continue
    nove[pole] = hodnotaPola(pole, hodnota)
    audit.push(zaznamSpravy(k, 'katalog_polozka', id, pole, stara, hodnota))
  }
  if (audit.length === 0) return r.verziaRiadku
  if (nove.dodavatelId !== undefined) await overDodavatela(tx, nove.dodavatelId as string | null)
  // vlastnú prirážku berie iba konfigurátor s predajom z cenníka (zrušiť ju – null – sa dá vždy)
  if (nove.vlastnaPrirazka !== undefined && nove.vlastnaPrirazka !== null) {
    const kod = (nove.modulKod as string | null | undefined) ?? r.modulKod
    if (kod === null || !(await modulySPredajomZCennikaDb(tx)).has(kod)) {
      throw new ChybaDat('neplatne', 'Vlastnú prirážku berie iba konfigurátor, ktorý predáva podľa cenníka – tento ju nepoužije.', { pole: 'vlastnaPrirazka' })
    }
  }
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

/**
 * Zmaže položku cenníka, ktorú nepoužíva žiadna zákazka (ani archivovaná, ani vzor) ani zostava konfigurátora – s ňou
 * aj jej históriu cien. Použitá → `neplatne` (archivujte ju: konfigurátor ju neponúkne, zákazky ju majú ďalej
 * a zostava ju pri použití vynechá). Audit: pole null, stará hodnota = údaje položky.
 */
export async function zmazPolozkuCennikaDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(katalogPolozka).where(eq(katalogPolozka.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Položku „${r.nazov}“`)
  const pocet = (await pouzitieVZakazkachDb(tx, [id])).get(id) ?? 0
  const zostavy = (await pouzitieVZostavachDb(tx, [id])).get(id) ?? 0
  if (pocet + zostavy > 0) {
    throw new ChybaDat('neplatne', `Položku „${r.nazov}“ používa ${textPouzitiaPolozky(pocet, zostavy).replace(/\u00a0/g, ' ')} – nedá sa zmazať, môžete ju archivovať.`)
  }
  await tx.delete(katalogPolozka).where(eq(katalogPolozka.id, id))
  const stara = { nazov: r.nazov, modulKod: r.modulKod, sekcia: r.sekcia, kod: r.kod, mj: r.mj, aktivna: r.aktivna }
  await zapisAudit(tx, [zaznamSpravy(k, 'katalog_polozka', id, null, stara, null)])
}

/**
 * Kópia položky (názov „… (kópia)“, bez kódu, rovnaká sekcia a poradie) s aktuálnou cenou platnou od dnes. Obrázok
 * kópia zdieľa (ten istý riadok `obrazok_cennika` podľa obsahu – nič sa nekopíruje).
 */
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
  if (r.obrazokId) await nastavObrazokPolozkyDb(tx, novaId, r.obrazokId, k)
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
    obrazok: r.obrazok ? { id: r.obrazok.id, sirka: r.obrazok.sirka, vyska: r.obrazok.vyska } : null,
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
  // filter dodávateľov: aktívni podľa názvu, deaktivovaní v Správe (položky v cenníku ostali) na konci
  const dodavatelia = new Map<string, DodavatelFiltra>()
  for (const r of riadky) {
    const id = r.k.dodavatelId
    if (id && r.dodavatelNazov !== null) dodavatelia.set(id, { id, nazov: r.dodavatelNazov, aktivny: r.dodavatelAktivny !== false })
  }
  return {
    modulKod,
    prirazka,
    datum,
    sekcie: zoskupDoSekcii(polozky, sablona),
    dodavatelia: [...dodavatelia.values()].sort((a, b) => Number(!a.aktivny) - Number(!b.aktivny) || a.nazov.localeCompare(b.nazov, 'sk')),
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
