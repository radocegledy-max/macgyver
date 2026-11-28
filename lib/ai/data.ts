/**
 * Dáta pre AI z databázy (iba čítanie, iba server): katalóg s históriou cien, nákupné ceny z iných zákaziek,
 * podobné zákazky a vzorová zákazka. Nikdy sa nečíta názov zákazky ani `zakazka_klient`.
 */
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm'

import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, modul, polozka, verziaRozpoctu, zakazka, zakazkaKlient } from '@/lib/db/schema'
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { rozpocetZRiadkov, type RiadkyVerzie } from '@/lib/data/jadro/prevod'
import { nacitajRiadkyVerzii } from '@/lib/data/jadro/riadky'
import { VZOR_ZAKAZKA_ID } from '@/lib/data/jadro/zakazky'
import { cenyKatalogovDb, sablonaMiestnostiDb } from '@/lib/data/jadro/definicie'
import { zdrojeMaterialu } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'

import type { DataAi, PodobnaZakazka } from './beh'
import type { HistorickaCena, KatalogovaPolozka, ZdrojCenyKatalogu } from './ceny'
import type { CitliveUdaje } from './kontext'
import type { DynamickyKonfigurator, PodkladyPrac } from './prace'

/**
 * Katalóg (aktívne položky) s celou históriou cien, zoradený deterministicky (modul, názov, MJ). Ceny so zdrojom
 * v aktívnej zákazke sú označené `zAktivnejZakazky` (kontrola rozsahu ich vynechá).
 */
export async function nacitajKatalog(db: DbAleboTransakcia, aktivnaZakazkaId: string | null = null): Promise<KatalogovaPolozka[]> {
  const polozky = await db
    .select({
      id: katalogPolozka.id,
      nazov: katalogPolozka.nazov,
      mj: katalogPolozka.mj,
      modulKod: katalogPolozka.modulKod,
      kod: katalogPolozka.kod,
      popis: katalogPolozka.popis,
    })
    .from(katalogPolozka)
    .where(eq(katalogPolozka.aktivna, true))
    .orderBy(asc(katalogPolozka.modulKod), asc(katalogPolozka.nazov), asc(katalogPolozka.mj), asc(katalogPolozka.id))
  if (polozky.length === 0) return []
  const ceny = await db
    .select()
    .from(katalogCena)
    .where(inArray(katalogCena.katalogPolozkaId, polozky.map((p) => p.id)))
    .orderBy(desc(katalogCena.platnostOd), desc(katalogCena.vytvorene))
  const podla = new Map<string, KatalogovaPolozka['ceny']>()
  for (const c of ceny) {
    const zoznam = podla.get(c.katalogPolozkaId) ?? []
    zoznam.push({
      id: c.id,
      platnostOd: c.platnostOd,
      nakupMj: c.nakupMj === null ? null : cislo(d(c.nakupMj)),
      cennikovaCena: c.cennikovaCena === null ? null : cislo(d(c.cennikovaCena)),
      rabat: c.rabat === null ? null : cislo(d(c.rabat)),
      zdroj: c.zdroj as ZdrojCenyKatalogu,
      zdrojPopis: c.zdrojPopis,
      ...(aktivnaZakazkaId !== null && c.zdrojZakazkaId === aktivnaZakazkaId ? { zAktivnejZakazky: true } : {}),
    })
    podla.set(c.katalogPolozkaId, zoznam)
  }
  return polozky.map((p) => ({ ...p, ceny: podla.get(p.id) ?? [] }))
}

/** Posledné verzie zákaziek okrem jednej (id zákazky → id verzie). */
async function posledneVerzie(db: DbAleboTransakcia, okrem: string | null, limit?: number): Promise<{ zakazkaId: string; verziaId: string; vytvorene: Date }[]> {
  const riadky = await db.execute<{ zakazka_id: string; id: string; vytvorene: Date }>(sql`
    select distinct on (v.zakazka_id) v.zakazka_id, v.id, v.vytvorene
    from ${verziaRozpoctu} v
    join ${zakazka} z on z.id = v.zakazka_id
    where ${okrem ? sql`v.zakazka_id <> ${okrem}::uuid` : sql`true`}
    order by v.zakazka_id, v.cislo desc`)
  const vsetky = riadky.rows.map((r) => ({ zakazkaId: r.zakazka_id, verziaId: r.id, vytvorene: new Date(r.vytvorene) }))
  vsetky.sort((a, b) => b.vytvorene.getTime() - a.vytvorene.getTime())
  return limit === undefined ? vsetky : vsetky.slice(0, limit)
}

/** Nákupné ceny započítaných položiek z posledných verzií iných zákaziek (s kódom produktu z údajov položky). */
export async function nacitajHistoriuCien(db: DbAleboTransakcia, okremZakazky: string | null): Promise<HistorickaCena[]> {
  const verzie = await posledneVerzie(db, okremZakazky)
  if (verzie.length === 0) return []
  const zakazkaVerzie = new Map(verzie.map((v) => [v.verziaId, v.zakazkaId]))
  const riadky = await db
    .select({
      verziaId: modul.verziaId,
      predmet: polozka.predmet,
      mj: polozka.mj,
      nakupMj: polozka.nakupMj,
      zmenene: polozka.zmenene,
      kodProduktu: sql<string | null>`${polozka.udaje}->>'kodProduktu'`,
    })
    .from(polozka)
    .innerJoin(modul, eq(modul.id, polozka.modulId))
    .where(and(inArray(modul.verziaId, [...zakazkaVerzie.keys()]), sql`${polozka.nakupMj} is not null`, eq(polozka.zapocitana, true), ne(polozka.predmet, '')))
  return riadky.map((r) => ({
    zakazka: zakazkaVerzie.get(r.verziaId) as string,
    predmet: r.predmet,
    mj: r.mj,
    nakupMj: cislo(d(r.nakupMj as string)),
    kedy: r.zmenene.toISOString().slice(0, 10),
    ...(r.kodProduktu ? { kodProduktu: r.kodProduktu } : {}),
  }))
}

function plochaZVymer(hodnoty: Record<string, string | null>): string | null {
  const spolu = hodnoty.podlahy_spolu ?? null
  if (spolu !== null) return spolu
  const l = hodnoty.podlaha_laminat ?? null
  const dl = hodnoty.dlazba ?? null
  if (l === null && dl === null) return null
  return cislo(d(l ?? '0').plus(d(dl ?? '0')))
}

/** Podobné zákazky (posledných 30 zmenených, bez názvov): plocha, zapnuté moduly, sumy z enginu. */
export async function nacitajPodobneZakazky(db: DbAleboTransakcia, okremZakazky: string | null): Promise<PodobnaZakazka[]> {
  const verzie = await posledneVerzie(db, okremZakazky, 30)
  if (verzie.length === 0) return []
  const hlavicky = await db.select().from(verziaRozpoctu).where(inArray(verziaRozpoctu.id, verzie.map((v) => v.verziaId)))
  const riadky = await nacitajRiadkyVerzii(db, verzie.map((v) => v.verziaId))
  return verzie.flatMap((v, i) => {
    const h = hlavicky.find((x) => x.id === v.verziaId)
    const rv = riadky.get(v.verziaId) as RiadkyVerzie
    if (!h) return []
    const r = rozpocetZRiadkov(h, rv)
    const vys = vypocitajZakazku(r)
    const plocha = plochaZVymer(vys.vymery.hodnoty)
    return [
      {
        oznacenie: `Zákazka ${i + 1}`,
        vytvorena: v.vytvorene.toISOString().slice(0, 10),
        plocha,
        zapnuteModuly: r.moduly.filter((m) => m.zapnuty && m.polozky.length > 0).map((m) => m.kod),
        bezDph: vys.dph.zaklad,
        naM2: plocha !== null && d(plocha).gt(0) ? d(vys.dph.zaklad).div(plocha).toDecimalPlaces(2).toFixed(2) : null,
        moduly: r.moduly.filter((m) => m.zapnuty).map((m) => ({ kod: m.kod, predaj: vys.moduly[m.kod]?.predaj.zaokruhlene ?? '0.00' })),
      },
    ]
  })
}

/** Posledná verzia vzorovej zákazky ako `Rozpocet` (null = vzor v DB nie je). */
export async function nacitajVzor(db: DbAleboTransakcia): Promise<Rozpocet | null> {
  const [v] = await db.select().from(verziaRozpoctu).where(eq(verziaRozpoctu.zakazkaId, VZOR_ZAKAZKA_ID)).orderBy(desc(verziaRozpoctu.cislo)).limit(1)
  if (!v) return null
  const riadky = (await nacitajRiadkyVerzii(db, [v.id])).get(v.id) as RiadkyVerzie
  return rozpocetZRiadkov(v, riadky)
}

/** DataAi nad databázou (bez aktívnej zákazky v histórii). */
export function dataZDatabazy(db: DbAleboTransakcia, zakazkaId: string | null): DataAi {
  return {
    katalog: () => nacitajKatalog(db, zakazkaId),
    historiaCien: () => nacitajHistoriuCien(db, zakazkaId),
    podobneZakazky: () => nacitajPodobneZakazky(db, zakazkaId),
    vzor: () => nacitajVzor(db),
  }
}

/** Citlivé údaje zákazky na maskovanie (iba na serveri, nikdy do kontextu). */
export async function citliveUdajeZakazky(db: DbAleboTransakcia, zakazkaId: string): Promise<CitliveUdaje> {
  const [r] = await db
    .select({
      nazov: zakazka.nazov,
      meno: zakazkaKlient.meno,
      adresa: zakazkaKlient.adresa,
      email: zakazkaKlient.email,
      telefon: zakazkaKlient.telefon,
      poznamka: zakazkaKlient.poznamka,
      ico: zakazkaKlient.ico,
      dic: zakazkaKlient.dic,
      icDph: zakazkaKlient.icDph,
      vies: zakazkaKlient.vies,
    })
    .from(zakazka)
    .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazka.id))
    .where(eq(zakazka.id, zakazkaId))
  return r
    ? {
        nazovZakazky: r.nazov,
        meno: r.meno,
        adresa: r.adresa,
        email: r.email,
        telefon: r.telefon,
        poznamkaKlienta: r.poznamka,
        ico: r.ico,
        dic: r.dic,
        icDph: r.icDph,
        viesNazov: r.vies?.nazov ?? null,
        viesAdresa: r.vies?.adresa ?? null,
      }
    : {}
}

/** Text katalógu do systémového bloku (cachovaný): názov | MJ | modul, bez cien (ceny iba cez nástroje so zdrojom). */
export function textKatalogu(katalog: readonly KatalogovaPolozka[]): string | null {
  if (katalog.length === 0) return null
  const riadky = katalog.map((p) => `${p.modulKod ?? '-'} | ${p.nazov.replace(/\s+/g, ' ').trim()} | ${p.mj || '-'}`)
  return `## Katalóg položiek (modul | predmet | MJ) – ceny a zdroje vracia nástroj hladaj_v_katalogu\n${riadky.join('\n')}`
}

/**
 * Podklady prác a miestností pre AI (kolo k11) zo stavu aktívnej zákazky: dynamické konfigurátory z `kody` (Skladanie
 * – otvorený konfigurátor, agent – zapnuté), ktoré majú definíciu (pripnutú revíziu, inak aktívnu zo Správy), s cenami
 * položiek cenníka definície (snímka nových volieb – ako `cenyDefinicie` obrazovky) a šablóny miestností zo Správy.
 *
 * Závislá definícia (materiál z prác – 02 Stavba – materiál, docs/KONFIGURATOR-MATERIAL.md §9) do `dynamicke` nepatrí:
 * AI pre materiál nové schopnosti nemá (R9), nástroje a cachovaná predpona poradcu ostanú ako pri klasickom module
 * a položky z AI sú v ňom „Pôvodné položky“. `definicie` ostávajú všetky – zosúladenie zmeny 01 prepočíta aj 02.
 */
export async function podkladyPracDb(
  db: DbAleboTransakcia,
  a: { rozpocet: Rozpocet; definicie: Readonly<Record<string, DefiniciaKonfiguratora>>; aktivneDefinicie: Readonly<Record<string, string>> },
  kody: readonly string[],
): Promise<PodkladyPrac> {
  const dynamicke: Record<string, DynamickyKonfigurator> = {}
  for (const kod of kody) {
    const m = a.rozpocet.moduly.find((x) => x.kod === kod)
    const id = m?.konfig?.definiciaId ?? a.aktivneDefinicie[kod]
    const definicia = id ? a.definicie[id] : undefined
    if (!m || !id || !definicia || definicia.modulKod !== kod || zdrojeMaterialu(definicia).length > 0) continue
    dynamicke[kod] = { kod, nazov: m.nazov, definiciaId: id, definicia, ceny: (await cenyKatalogovDb(db, katalogyDefinicie(definicia))).ceny }
  }
  return { definicie: a.definicie, dynamicke, sablonyMiestnosti: await sablonaMiestnostiDb(db) }
}
