/**
 * „Vrátiť“ zmenu cenníka a „koho sa týka“ (kolo k23 b-B4, rozhodnutie R8) – uloženie ceny, prirážky položky a import.
 *
 * **Dávka bez migrácie:** všetky zápisy jednej server action idú v jednej transakcii, takže záznamy AuditLogu majú ten
 * istý čas `kedy` (PostgreSQL `now()` = začiatok transakcie) a toho istého admina. Dávka = `kedy` ako text s presnosťou
 * na mikrosekundy (`casDavkyDb`), admin a operácie cenníka (`OPERACIE_VRATENIA`). AuditLog nesie všetko, čo treba
 * vrátiť: nová cena má v novej hodnote id záznamu ceny, zmena poľa starú aj novú hodnotu, nová položka a nový dodávateľ
 * pole `null` bez starej hodnoty. Stĺpce `katalog_cena.vytvorene` a `zdroj` by stačili iba na ceny, nie na polia
 * a nové položky importu; `ulozena_davka` patrí zákazke (dávky operácií rozpočtu), nie Správe.
 *
 * Vrátenie: ceny dávky sa zmažú (cenník má ceny ako pred ňou – história ostáva pravdivá), polia sa vrátia, kým majú
 * hodnotu z dávky (inak ich niekto medzitým upravil – ostanú), nové položky sa zmažú (použitú v zákazke iba archivuje),
 * noví dodávatelia sa zmažú, keď ich už nič nepoužíva. Zákazky majú snímku cien – nemenia sa; výsledok povie, ktoré
 * rozpracované si novú cenu medzitým načítali. Bez kontroly oprávnení (lib/sprava/akcie.ts).
 */
import { and, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, dodavatel, katalogCena, katalogPolozka, modul, polozka, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import { d } from '@/lib/kalkulacia/desatinne'
import type { RozpracovanaZakazka, VysledokVrateniaCennika } from '@/lib/sprava/typy'
import type { ZmenyPolozkyCennika } from '@/lib/sprava/vstupy'
import { jsonbAkoText, zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { VZOR_ZAKAZKA_ID } from '../jadro/zakazky'
import { archivujPolozkyCennikaDb, pouzitieVZakazkachDb, upravPolozkuCennikaDb, zmazPolozkuCennikaDb, type KontextZapisu } from './cennik'
import { zmazDodavatelaDb } from './dodavatelia'
import { kanon, rovnakeHodnoty, zaznamSpravy } from './spolocne'
import { pouzitieVZostavachDb } from './zostavy'

/** Operácie cenníka, ktoré „Vrátiť“ vráti (uloženie ceny, úprava položky – prirážka, import). */
export const OPERACIE_VRATENIA = ['cennik.cena', 'cennik.uprav', 'cennik.import'] as const

/** Polia položky, ktoré vrátenie vráti (ako `upravPolozkuCennikaDb`); `aktivna` cez archiváciu. */
const POLIA_VRATENIA = new Set(['nazov', 'mj', 'modulKod', 'sekcia', 'kod', 'popis', 'udaje', 'poradie', 'predvoleneMnozstvo', 'predvolenaVazba', 'poznamka', 'dodavatelId', 'vlastnaPrirazka'])
const CISELNE = new Set(['predvoleneMnozstvo', 'vlastnaPrirazka'])

/** Tvar dávky: `now()::text` („2026-11-30 20:31:12.345678+00“). */
export const TVAR_DAVKY = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/

/** Čas transakcie volajúceho ako dávka na „Vrátiť“. */
export async function casDavkyDb(tx: DbAleboTransakcia): Promise<string> {
  const r = await tx.execute<{ kedy: string }>(sql`select now()::text as kedy`)
  return r.rows[0]!.kedy
}

/**
 * Rozpracované zákazky (nearchivované, verzia v stave rozpracovaná, bez vzorovej), v ktorých sú položky cenníka –
 * najnovšie zmenené prvé; číslo rozpracovanej verzie („P5b O v2“).
 */
export async function rozpracovaneZakazkyDb(tx: DbAleboTransakcia, katalogIds: readonly string[]): Promise<RozpracovanaZakazka[]> {
  if (katalogIds.length === 0) return []
  const riadky = await tx
    .select({ id: zakazka.id, nazov: zakazka.nazov, verzia: sql<number>`max(${verziaRozpoctu.cislo})::int` })
    .from(polozka)
    .innerJoin(modul, eq(modul.id, polozka.modulId))
    .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
    .innerJoin(zakazka, eq(zakazka.id, verziaRozpoctu.zakazkaId))
    .where(and(inArray(polozka.katalogPolozkaId, [...new Set(katalogIds)]), eq(verziaRozpoctu.stav, 'rozpracovana'), isNull(zakazka.archivovanaKedy), ne(zakazka.id, VZOR_ZAKAZKA_ID)))
    .groupBy(zakazka.id, zakazka.nazov)
    .orderBy(sql`max(${zakazka.zmenene}) desc`, zakazka.nazov)
  return riadky.map((r) => ({ id: r.id, nazov: r.nazov, verzia: r.verzia }))
}

/**
 * Rozpracované zákazky firmy (kolo k24 b-C8): ponuku vystavuje firma, verzia v stave rozpracovaná, nearchivované, bez
 * vzorovej – zmena údajov firmy a platiteľa DPH v nich platí hneď (odoslané verzie majú snímku). Poradie a tvar ako
 * `rozpracovaneZakazkyDb`.
 */
export async function rozpracovaneZakazkyFirmyDb(tx: DbAleboTransakcia, firmaId: string): Promise<RozpracovanaZakazka[]> {
  const riadky = await tx
    .select({ id: zakazka.id, nazov: zakazka.nazov, verzia: sql<number>`max(${verziaRozpoctu.cislo})::int` })
    .from(verziaRozpoctu)
    .innerJoin(zakazka, eq(zakazka.id, verziaRozpoctu.zakazkaId))
    .where(and(eq(zakazka.firmaId, firmaId), eq(verziaRozpoctu.stav, 'rozpracovana'), isNull(zakazka.archivovanaKedy), ne(zakazka.id, VZOR_ZAKAZKA_ID)))
    .groupBy(zakazka.id, zakazka.nazov)
    .orderBy(sql`max(${zakazka.zmenene}) desc`, zakazka.nazov)
  return riadky.map((r) => ({ id: r.id, nazov: r.nazov, verzia: r.verzia }))
}

type ZaznamDavky = { entita: string; entitaId: string; pole: string | null; stara: unknown; nova: unknown }

const zJsonu = (t: string | null): unknown => (t === null ? null : JSON.parse(t))

/** Zhoda ceny riadku zákazky s cenou cenníka (pri cenníkovej cene cenník a rabat, inak nákup). */
function rovnakaAkoCena(r: { nakupMj: string | null; cennikovaCena: string | null; rabat: string | null }, c: { nakupMj: string | null; cennikovaCena: string | null; rabat: string | null }): boolean {
  const rovne = (a: string | null, b: string | null) => (a === null || b === null ? a === b : d(a).eq(d(b)))
  if (c.cennikovaCena !== null) return rovne(r.cennikovaCena, c.cennikovaCena) && d(r.rabat ?? '0').eq(d(c.rabat ?? '0'))
  return rovne(r.nakupMj, c.nakupMj)
}

/** Súhrn ceny do AuditLogu (ako `vlozCenuDb`). */
const suhrn = (c: { id?: string; platnostOd: string; nakupMj: string | null; cennikovaCena: string | null; rabat: string | null }) => ({
  platnostOd: c.platnostOd,
  nakupMj: kanon(c.nakupMj),
  cennikovaCena: kanon(c.cennikovaCena),
  rabat: kanon(c.rabat),
})

/**
 * Vráti dávku zmien cenníka admina (`k.ktoId`) z času `davka` (v transakcii volajúceho). Nič na vrátenie (už vrátená,
 * cudzia, neznáma) = samé nuly.
 */
export async function vratDavkuCennikaDb(tx: DbAleboTransakcia, davka: string, k: KontextZapisu & { ktoId: string }): Promise<VysledokVrateniaCennika> {
  const riadky = await tx
    .select({ entita: auditLog.entita, entitaId: auditLog.entitaId, pole: auditLog.pole, stara: jsonbAkoText(auditLog.staraHodnota), nova: jsonbAkoText(auditLog.novaHodnota) })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.ktoId, k.ktoId),
        sql`${auditLog.kedy} = ${davka}::timestamptz`,
        inArray(auditLog.operacia, [...OPERACIE_VRATENIA]),
        inArray(auditLog.entita, ['katalog_polozka', 'dodavatel']),
      ),
    )
    .orderBy(auditLog.id)
  const zaznamy: ZaznamDavky[] = riadky.map((r) => ({ entita: r.entita, entitaId: r.entitaId, pole: r.pole, stara: zJsonu(r.stara), nova: zJsonu(r.nova) }))
  const v: VysledokVrateniaCennika = { ceny: 0, polozky: 0, nove: 0, archivovane: 0, dodavatelia: 0, ostali: 0, nacitali: [] }

  // nové položky dávky (import) – zákazka, ktorá ju medzitým použila, cenu „nenačítala“: povie to veta o archivácii
  const idNovych = new Set(zaznamy.filter((z) => z.entita === 'katalog_polozka' && z.pole === null && z.stara === null).map((z) => z.entitaId))

  // 1. ceny dávky – kto si ich medzitým načítal (rozpracované zákazky s tou istou cenou), potom preč
  const idCien = zaznamy.flatMap((z) => (z.entita === 'katalog_polozka' && z.pole === 'cena' && z.nova && typeof (z.nova as { id?: unknown }).id === 'string' ? [(z.nova as { id: string }).id] : []))
  const ceny = idCien.length > 0 ? await tx.select().from(katalogCena).where(inArray(katalogCena.id, idCien)) : []
  if (ceny.length > 0) {
    const polozkyCien = [...new Set(ceny.map((c) => c.katalogPolozkaId))]
    const vZakazkach = await tx
      .select({ id: zakazka.id, nazov: zakazka.nazov, verzia: verziaRozpoctu.cislo, kp: polozka.katalogPolozkaId, nakupMj: polozka.nakupMj, cennikovaCena: polozka.cennikovaCena, rabat: polozka.rabat, zmenene: polozka.zmenene })
      .from(polozka)
      .innerJoin(modul, eq(modul.id, polozka.modulId))
      .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
      .innerJoin(zakazka, eq(zakazka.id, verziaRozpoctu.zakazkaId))
      .where(and(inArray(polozka.katalogPolozkaId, polozkyCien), eq(verziaRozpoctu.stav, 'rozpracovana'), isNull(zakazka.archivovanaKedy), ne(zakazka.id, VZOR_ZAKAZKA_ID)))
      .orderBy(desc(zakazka.zmenene), zakazka.nazov)
    const nacitali = new Map<string, RozpracovanaZakazka>()
    // „medzitým“ = riadok má cenu z dávky a zmenil sa po jej zápise (snímka spred dávky s tou istou sumou nie)
    for (const r of vZakazkach) {
      if (r.kp !== null && idNovych.has(r.kp)) continue
      if (ceny.some((c) => c.katalogPolozkaId === r.kp && r.zmenene >= c.vytvorene && rovnakaAkoCena(r, c))) nacitali.set(r.id, { id: r.id, nazov: r.nazov, verzia: r.verzia })
    }
    v.nacitali = [...nacitali.values()]
    await tx.delete(katalogCena).where(inArray(katalogCena.id, ceny.map((c) => c.id)))
    const zostatok = await tx
      .select({ id: katalogCena.id, kp: katalogCena.katalogPolozkaId, platnostOd: katalogCena.platnostOd, vytvorene: katalogCena.vytvorene, nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena, rabat: katalogCena.rabat })
      .from(katalogCena)
      .where(inArray(katalogCena.katalogPolozkaId, polozkyCien))
    const audit: ZaznamAuditu[] = []
    for (const c of ceny) {
      const platna = aktualnaCena(
        zostatok.filter((x) => x.kp === c.katalogPolozkaId).map((x) => ({ ...x, vytvorene: x.vytvorene.toISOString() })),
        dnesnyDatum(),
      )
      audit.push(zaznamSpravy(k, 'katalog_polozka', c.katalogPolozkaId, 'cena', suhrn(c), platna ? suhrn(platna) : null))
    }
    await zapisAudit(tx, audit)
    v.ceny = ceny.length
  }

  // 2. polia položiek – iba kým majú hodnotu z dávky
  const zmenyPoli = zaznamy.filter((z) => z.entita === 'katalog_polozka' && z.pole !== null && (POLIA_VRATENIA.has(z.pole) || z.pole === 'aktivna'))
  const idPoli = [...new Set(zmenyPoli.map((z) => z.entitaId))]
  const teraz = new Map((idPoli.length > 0 ? await tx.select().from(katalogPolozka).where(inArray(katalogPolozka.id, idPoli)) : []).map((r) => [r.id, r]))
  for (const id of idPoli) {
    const r = teraz.get(id)
    const zmeny = zmenyPoli.filter((z) => z.entitaId === id)
    if (!r) {
      v.ostali += zmeny.length
      continue
    }
    const naspat: Record<string, unknown> = {}
    let aktivna: boolean | null = null
    for (const z of zmeny) {
      const pole = z.pole as string
      if (pole === 'aktivna') {
        if (r.aktivna === z.nova) aktivna = z.stara as boolean
        else v.ostali += 1
        continue
      }
      const hodnota = CISELNE.has(pole) ? kanon((r as Record<string, unknown>)[pole] as string | null) : (r as Record<string, unknown>)[pole]
      if (rovnakeHodnoty(hodnota, z.nova, CISELNE.has(pole))) naspat[pole] = z.stara
      else v.ostali += 1
    }
    if (Object.keys(naspat).length > 0) await upravPolozkuCennikaDb(tx, id, naspat as ZmenyPolozkyCennika, k)
    if (aktivna !== null) await archivujPolozkyCennikaDb(tx, [id], !aktivna, k)
    if (Object.keys(naspat).length > 0 || aktivna !== null) v.polozky += 1
  }

  // 3. nové položky dávky – zmazať; použitú v zákazke alebo zostave iba archivovať
  const nove = [...idNovych]
  const existujuce = nove.length > 0 ? await tx.select({ id: katalogPolozka.id, aktivna: katalogPolozka.aktivna }).from(katalogPolozka).where(inArray(katalogPolozka.id, nove)) : []
  if (existujuce.length > 0) {
    const ids = existujuce.map((x) => x.id)
    const vZakazkach = await pouzitieVZakazkachDb(tx, ids)
    const vZostavach = await pouzitieVZostavachDb(tx, ids)
    for (const x of existujuce) {
      if ((vZakazkach.get(x.id) ?? 0) + (vZostavach.get(x.id) ?? 0) > 0) {
        if (x.aktivna) await archivujPolozkyCennikaDb(tx, [x.id], true, k)
        v.archivovane += 1
      } else {
        await zmazPolozkuCennikaDb(tx, x.id, k)
        v.nove += 1
      }
    }
  }

  // 4. noví dodávatelia dávky – zmazať, keď ich už žiadna položka nepoužíva
  const noviDodavatelia = [...new Set(zaznamy.filter((z) => z.entita === 'dodavatel' && z.pole === null && z.stara === null).map((z) => z.entitaId))]
  for (const id of noviDodavatelia) {
    const [x] = await tx.select({ id: dodavatel.id }).from(dodavatel).where(eq(dodavatel.id, id))
    if (!x) continue
    const [p] = await tx.select({ pocet: sql<number>`count(*)::int` }).from(katalogPolozka).where(eq(katalogPolozka.dodavatelId, id))
    if ((p?.pocet ?? 0) > 0) continue
    await zmazDodavatelaDb(tx, id, k)
    v.dodavatelia += 1
  }
  return v
}

