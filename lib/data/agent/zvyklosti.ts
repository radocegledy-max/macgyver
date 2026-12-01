/**
 * Zvyklosti v databáze (docs/AGENT.md §5, Správa → Agent → Zvyklosti): podklady rozboru (posledná **odoslaná** verzia
 * každej nearchivovanej zákazky okrem vzorovej), prepočet návrhov (`agent_navrh` – nový odtlačok čaká, čakajúci bez
 * zhody je neplatný, neplatný nájdený znova čaká; prijatý a zamietnutý sa nemenia), prijatie (skript, pravidlo
 * „zvyčajne aj“, predvolená prirážka alebo texty konfigurátora), úprava a prijatie, zamietnutie, vrátenie rozhodnutia
 * a prepínač prijatých pravidiel. Bez kontroly oprávnení (lib/agent/akcie-zvyklosti.ts). Rozbor je čistá funkcia
 * `rozborZvyklosti` (lib/agent/zvyklosti.ts) – bez AI, nulový kredit.
 *
 * AuditLog: skript ako v Skriptoch (entita `agent_skript`), pravidlo entita `agent_pravidlo` (založenie a zmazanie
 * `pole = null`, prepínač pole `aktivne`), predvolené hodnoty konfigurátora doterajšou dátovou vrstvou Správy
 * (`upravNastavenieKonfiguratoraDb`, entita `nastavenie_modulu`).
 */
import { and, asc, count, eq, inArray, isNotNull, isNull, max, ne, sql } from 'drizzle-orm'
import { db, type DbAleboTransakcia } from '@/lib/db/klient'
import { agentNavrh, agentPravidlo, agentSkript, katalogPolozka, modul, nastavenieModulu, polozka, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import type { Cislo, Platba, Termin } from '@/lib/kalkulacia'
import { jeParameterSVolbami, predvolenaHodnota, type DefiniciaKonfiguratora, type Dlazdica, type PodmienkaVyskytu, type VolbaInfo } from '@/lib/kalkulacia/konfigurator'
import { MODULY } from '@/lib/moduly'
import { platbaSchema, terminSchema } from '@/lib/operacie'
import { z } from '@/lib/zod'
import type { Zmenene } from '@/lib/sprava/typy'
import type { BeznaVymera, PravidloMnozstva } from '@/lib/zostavy/typy'
import { krokySkriptuSchema, novySkriptSchema, pravidloKrokuSchema, type KrokSkriptu, type VstupSkriptu } from '@/lib/agent/kroky'
import { druhDlazdice } from '@/lib/agent/texty'
import { katalogyDlazdicDefinicie, rozborZvyklosti, textDokazu, vetaMalaPonuk, type Dokaz, type DruhNavrhu, type KontextRozboru, type ModulPonuky, type ObsahNavrhu, type PonukaNaRozbor } from '@/lib/agent/zvyklosti'
import { zapisAudit } from '../jadro/audit'
import { aktivneDefinicieDb, nacitajDefinicie, sablonaMiestnostiDb } from '../jadro/definicie'
import { kanonicke, kanonickeN } from '../jadro/prevod'
import { ChybaDat, VZOR_ZAKAZKA_ID } from '../jadro/zakazky'
import type { KontextZapisu } from '../sprava/cennik'
import { upravNastavenieKonfiguratoraDb } from '../sprava/konfiguratory'
import { menaPouzivatelov, overVerziu, zaznamSpravy, zmenene } from '../sprava/spolocne'
import { bezneVymeryDb } from '../sprava/zostavy'
import { predvoleneKonfiguratorovDb } from './predvolene'
import { volnyNazovSkriptuDb, zalozSkriptDb, zmazSkriptDb } from './skripty'
import { prijatePrikazyDb } from './ulohy'

const ENTITA_PRAVIDLA = 'agent_pravidlo'
const NAVRH_NEEXISTUJE = 'Návrh už neexistuje – načítajte stránku znova.'
const NAVRH_ROZHODNUTY = 'O návrhu už bolo rozhodnuté – načítajte stránku znova.'
const PRAVIDLO_NEEXISTUJE = 'Pravidlo už neexistuje – načítajte stránku znova.'
/** kľúč zámku prepočtu (pg_advisory_xact_lock) – dva prepočty naraz sa nepobijú o ten istý odtlačok */
const ZAMOK_PREPOCTU = 710_016

// ---------------------------------------------------------------------------------------------------------------
// Podklady rozboru
// ---------------------------------------------------------------------------------------------------------------

/** Posledná odoslaná verzia každej nearchivovanej zákazky okrem vzorovej (najnovšie odoslané prvé). */
async function posledneOdoslaneDb(tx: DbAleboTransakcia): Promise<{ verziaId: string; zakazkaId: string; cislo: string; nazov: string }[]> {
  const riadky = await tx.execute<{ verzia_id: string; zakazka_id: string; cislo: string; nazov: string }>(sql`
    select * from (
      select distinct on (v.zakazka_id) v.id as verzia_id, v.zakazka_id, z.cislo, z.nazov, v.uzamknuta_kedy
        from ${verziaRozpoctu} v
        join ${zakazka} z on z.id = v.zakazka_id
       where v.uzamknuta_kedy is not null and z.archivovana_kedy is null and z.id <> ${VZOR_ZAKAZKA_ID}
       order by v.zakazka_id, v.cislo desc
    ) x order by x.uzamknuta_kedy desc, x.zakazka_id`)
  return riadky.rows.map((r) => ({ verziaId: r.verzia_id, zakazkaId: r.zakazka_id, cislo: r.cislo, nazov: r.nazov }))
}

/** Počet zákaziek s odoslanou verziou, z ktorých sa agent učí (veta pri malom počte). */
export async function pocetPonukNaRozborDb(tx: DbAleboTransakcia): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(distinct ${verziaRozpoctu.zakazkaId})::int` })
    .from(verziaRozpoctu)
    .innerJoin(zakazka, eq(zakazka.id, verziaRozpoctu.zakazkaId))
    .where(and(isNotNull(verziaRozpoctu.uzamknutaKedy), isNull(zakazka.archivovanaKedy), ne(zakazka.id, VZOR_ZAKAZKA_ID)))
  return Number(r?.n ?? 0)
}

const PRAZDNY_TERMIN: Termin = { rezim: 'dohoda', od: null, do: null, text: '' }

/**
 * Podklady rozboru: posledná odoslaná verzia každej zákazky → `PonukaNaRozbor` (konfigurátory s prirážkou a textami,
 * položky s odkazom na cenník, množstvom a väzbou; generované riadky dynamického konfigurátora označené).
 */
export async function ponukyNaRozborDb(tx: DbAleboTransakcia): Promise<PonukaNaRozbor[]> {
  const verzie = await posledneOdoslaneDb(tx)
  if (verzie.length === 0) return []
  const ids = verzie.map((v) => v.verziaId)
  const moduly = await tx.select().from(modul).where(inArray(modul.verziaId, ids)).orderBy(asc(modul.poradie))
  const polozky =
    moduly.length === 0
      ? []
      : await tx
          .select({
            modulId: polozka.modulId,
            katalogPolozkaId: polozka.katalogPolozkaId,
            predmet: polozka.predmet,
            mnozstvo: polozka.mnozstvo,
            vazba: polozka.vazba,
            vazbaPrerusena: polozka.vazbaPrerusena,
            konfigKluc: polozka.konfigKluc,
          })
          .from(polozka)
          .where(inArray(polozka.modulId, moduly.map((m) => m.id)))
          .orderBy(asc(polozka.modulId), asc(polozka.poradie))
  const podlaModulu = new Map<string, typeof polozky>()
  for (const p of polozky) podlaModulu.set(p.modulId, [...(podlaModulu.get(p.modulId) ?? []), p])
  return verzie.map((v) => ({
    zakazkaId: v.zakazkaId,
    cislo: v.cislo,
    nazov: v.nazov,
    moduly: moduly
      .filter((m) => m.verziaId === v.verziaId)
      .map(
        (m): ModulPonuky => ({
          kod: m.kod,
          zapnuty: m.zapnuty,
          prirazka: kanonicke(m.prirazka),
          poznamky: [...m.poznamky],
          termin: { ...PRAZDNY_TERMIN, ...m.termin },
          platby: m.platby.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost })),
          polozky: (podlaModulu.get(m.id) ?? []).map((p) => ({
            katalogPolozkaId: p.katalogPolozkaId,
            predmet: p.predmet,
            mnozstvo: kanonickeN(p.mnozstvo),
            vazba: p.vazba,
            vazbaPrerusena: p.vazbaPrerusena,
            generovana: p.konfigKluc !== null,
          })),
        }),
      ),
  }))
}

/**
 * Položky cenníka, ktoré dávajú dlaždice aktívnych definícií, po konfigurátoroch (kód → id; kolo k24 b-A5) – rozbor
 * z nich nenavrhne skript a Správa pri skripte zo zvyklosti povie, že ich v novej zákazke nepridá.
 */
export async function katalogyDlazdicDb(tx: DbAleboTransakcia): Promise<Record<string, string[]>> {
  const aktivne = await aktivneDefinicieDb(tx)
  const definicie = await nacitajDefinicie(tx, Object.values(aktivne))
  return Object.fromEntries(Object.entries(aktivne).flatMap(([kod, id]) => (definicie[id] ? [[kod, katalogyDlazdicDefinicie(definicie[id])] as const] : [])))
}

/**
 * Kontext rozboru: predvolené hodnoty konfigurátorov, názvy v poradí čísel, aktívny cenník, príkazy prijaté s AI
 * a položky cenníka dlaždíc (kolo k24 b-A5).
 */
export async function kontextRozboruDb(tx: DbAleboTransakcia): Promise<KontextRozboru> {
  // za sebou – v transakcii je jedno spojenie (súbežné dotazy na ňom pg nepodporuje)
  const predvolene = await predvoleneKonfiguratorovDb(tx)
  const cennik = await tx.select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, modulKod: katalogPolozka.modulKod }).from(katalogPolozka).where(eq(katalogPolozka.aktivna, true))
  const prikazy = await prijatePrikazyDb(tx)
  const katalogyDlazdic = await katalogyDlazdicDb(tx)
  return {
    predvolene,
    nazvyKonfiguratorov: Object.fromEntries(MODULY.map((m) => [m.kod, m.nazov])),
    cennik: new Map(cennik.flatMap((c) => (c.modulKod ? [[c.id, { nazov: c.nazov, modulKod: c.modulKod }] as const] : []))),
    prikazy,
    katalogyDlazdic,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Návrh v databáze
// ---------------------------------------------------------------------------------------------------------------

const zakazkaDokazuSchema = z.object({ id: z.string(), cislo: z.string(), nazov: z.string() })
const dokazSchema: z.ZodType<Dokaz> = z.object({ pocet: z.number().int().min(0), z: z.number().int().min(0), zakazky: z.array(zakazkaDokazuSchema) })
const polozkaNavrhuSchema = z.object({ id: z.uuid(), nazov: z.string() })
const textySchema = z.discriminatedUnion('pole', [
  z.object({ druh: z.literal('texty'), modul: z.string(), pole: z.literal('poznamky'), hodnota: z.array(z.string().max(4000)).max(50), predvolena: z.array(z.string()) }),
  z.object({ druh: z.literal('texty'), modul: z.string(), pole: z.literal('termin'), hodnota: terminSchema, predvolena: terminSchema }),
  z.object({ druh: z.literal('texty'), modul: z.string(), pole: z.literal('platby'), hodnota: z.array(platbaSchema).max(20), predvolena: z.array(platbaSchema) }),
])
const obsahSchema = z.union([
  z.object({ druh: z.literal('skript'), nazov: z.string(), frazy: z.array(z.string()), kroky: krokySkriptuSchema }),
  z.object({ druh: z.literal('zvycajne'), modul: z.string(), ak: polozkaNavrhuSchema, pridat: polozkaNavrhuSchema, pravidlo: pravidloKrokuSchema }),
  z.object({ druh: z.literal('prirazka'), modul: z.string(), prirazka: z.string(), predvolena: z.string() }),
  textySchema,
  z.object({ druh: z.literal('prikaz'), text: z.string(), kluc: z.string(), kroky: krokySkriptuSchema }),
]) as unknown as z.ZodType<ObsahNavrhu>

/** Doplnky obsahu v DB: veta rozboru a hodnota konfigurátora pred prijatím (Vrátiť). */
const doplnkySchema = z.object({ veta: z.string().default(''), pred: z.unknown().optional() })

type RiadokNavrhu = typeof agentNavrh.$inferSelect

/** Návrh na obrazovke Zvyklostí. */
export type NavrhVSprave = {
  id: string
  druh: DruhNavrhu
  modul: string | null
  /** jedna veta rozboru („K ‚Obklad stien‘ zvyčajne pridávate ‚Silikónovanie‘ (Stavba – práca).“) */
  veta: string
  obsah: ObsahNavrhu
  dokaz: Dokaz
  /** „v 5 zo 6 ponúk“ */
  textDokazu: string
}

function citajNavrh(r: RiadokNavrhu): NavrhVSprave | null {
  const o = obsahSchema.safeParse(r.obsah)
  const d = dokazSchema.safeParse(r.dokaz)
  if (!o.success || !d.success) return null
  return { id: r.id, druh: r.druh as DruhNavrhu, modul: r.modulKod, veta: doplnkySchema.parse(r.obsah).veta, obsah: o.data, dokaz: d.data, textDokazu: textDokazu(d.data) }
}

// ---------------------------------------------------------------------------------------------------------------
// Prepočet
// ---------------------------------------------------------------------------------------------------------------

export type VysledokPrepoctu = { nove: number; obnovene: number; neplatne: number; pocetPonuk: number }

/**
 * Prepočet zvyklostí (po odoslaní verzie a tlačidlom „Prepočítať“): nový odtlačok → `caka`; čakajúci, ktorý rozbor
 * nenašiel → `neplatny`; `neplatny` nájdený znova → `caka` (obnoví obsah a dôkaz); čakajúci nájdený znova dostane
 * čerstvý obsah a dôkaz; `prijaty` a `zamietnuty` sa nemenia (ten istý návrh sa nevráti). Všetky návrhy dostanú
 * `prepocitane` = teraz (čas posledného prepočtu). Volajúci dá transakciu (zámok proti súbežnému prepočtu).
 */
export async function prepocitajZvyklostiDb(tx: DbAleboTransakcia): Promise<VysledokPrepoctu> {
  await tx.execute(sql`select pg_advisory_xact_lock(${ZAMOK_PREPOCTU})`)
  const ponuky = await ponukyNaRozborDb(tx)
  const k = await kontextRozboruDb(tx)
  const navrhy = rozborZvyklosti(ponuky, k)
  const existujuce = new Map((await tx.select().from(agentNavrh)).map((r) => [r.odtlacok, r]))
  const teraz = new Date()
  const najdene = new Set<string>()
  let nove = 0
  let obnovene = 0
  for (const n of navrhy) {
    if (najdene.has(n.odtlacok)) continue
    najdene.add(n.odtlacok)
    const e = existujuce.get(n.odtlacok)
    const obsah = { ...n.obsah, veta: n.veta } as Record<string, unknown>
    const dokaz = n.dokaz as unknown as Record<string, unknown>
    if (!e) {
      await tx.insert(agentNavrh).values({ druh: n.druh, odtlacok: n.odtlacok, stav: 'caka', modulKod: n.modul, obsah, dokaz, vytvorene: teraz, prepocitane: teraz }).onConflictDoNothing()
      nove += 1
    } else if (e.stav === 'caka' || e.stav === 'neplatny') {
      await tx.update(agentNavrh).set({ stav: 'caka', obsah, dokaz, modulKod: n.modul, prepocitane: teraz }).where(eq(agentNavrh.id, e.id))
      if (e.stav === 'neplatny') obnovene += 1
    }
  }
  // čas prepočtu dostanú všetky návrhy (aj rozhodnuté – ich stav a obsah sa nemení); veta „Naposledy prepočítané …“
  await tx.update(agentNavrh).set({ prepocitane: teraz })
  const zmiznute = [...existujuce.values()].filter((e) => e.stav === 'caka' && !najdene.has(e.odtlacok)).map((e) => e.id)
  if (zmiznute.length > 0) await tx.update(agentNavrh).set({ stav: 'neplatny', prepocitane: teraz }).where(inArray(agentNavrh.id, zmiznute))
  return { nove, obnovene, neplatne: zmiznute.length, pocetPonuk: ponuky.length }
}

/**
 * Prepočet po odoslaní verzie (lib/data/verzie.ts): vlastná transakcia **mimo** transakcie odoslania – chyba rozboru sa
 * iba zaloguje (bez detailov), odoslanie nepokazí.
 */
export async function prepocitajZvyklostiPoOdoslani(): Promise<void> {
  try {
    await db().transaction((tx) => prepocitajZvyklostiDb(tx))
  } catch (e) {
    console.error(`Prepočet zvyklostí po odoslaní zlyhal: ${e instanceof Error ? e.name : 'chyba'}.`)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Obrazovka
// ---------------------------------------------------------------------------------------------------------------

/** Prijaté pravidlo „zvyčajne aj“ na obrazovke (s názvami položiek cenníka). */
export type PravidloVSprave = {
  id: string
  modul: string
  akId: string
  akNazov: string
  pridatId: string
  pridatNazov: string
  pravidlo: PravidloMnozstva
  pocet: number
  z: number
  aktivne: boolean
  verziaRiadku: number
  zmenene: Zmenene
}

/** Položka cenníka, na ktorú odkazuje návrh alebo pravidlo (mj do textu pravidla, archivovaná). */
export type PolozkaZvyklosti = { nazov: string; mj: string; aktivna: boolean; modulKod: string | null }

export type StavZvyklosti = {
  /** čakajúce návrhy (skripty, zvyčajne aj, prirážky, texty, príkazy – poradie rozboru) */
  navrhy: NavrhVSprave[]
  /** prijaté pravidlá „zvyčajne aj“ (aktívne aj vypnuté) */
  pravidla: PravidloVSprave[]
  /** zákazky s odoslanou ponukou, z ktorých sa agent učí */
  pocetPonuk: number
  /** „Agent sa učí z odoslaných ponúk. Zatiaľ sú 2 – návrhy pribudnú od 3.“; dosť ponúk → null */
  vetaMalaPonuk: string | null
  /** posledný prepočet (ISO); null = ešte nebol */
  prepocitane: string | null
  polozky: Record<string, PolozkaZvyklosti>
  bezneVymery: BeznaVymera[]
  /** veci aktívnych definícií po konfigurátoroch (kód → id dlaždíc) – vety krokov návrhov skriptov (fáza C k20) */
  veci: Record<string, string[]>
  /** dlaždice-položky (materiál, výrobky – `druhDlazdice`) aktívnych definícií po konfigurátoroch – nie „práce“ (kolo k21 C12) */
  polozkyDlazdic?: Record<string, string[]>
  /**
   * položky cenníka, ktoré dávajú dlaždice aktívnych definícií (kód → id; kolo k24 b-A5) – návrh skriptu spred k24
   * s takou položkou povie, že ju skript v novej zákazke nepridá
   */
  katalogyDlazdic?: Record<string, string[]>
}

const PORADIE_DRUHOV: Record<DruhNavrhu, number> = { skript: 0, zvycajne: 1, prirazka: 2, texty: 3, prikaz: 4 }
const poradieModulu = (kod: string | null) => (kod === null ? 99 : (MODULY.find((m) => m.kod === kod)?.cislo ?? 98))

/** Pravidlá „zvyčajne aj“ s názvami (voliteľne iba jedného konfigurátora alebo iba aktívne). */
export async function pravidlaZvycajneDb(tx: DbAleboTransakcia, moznosti: { modul?: string; ibaAktivne?: boolean } = {}): Promise<PravidloVSprave[]> {
  const ak = sql`(select nazov from ${katalogPolozka} where id = ${agentPravidlo.akKatalogPolozkaId})`
  const pridat = sql`(select nazov from ${katalogPolozka} where id = ${agentPravidlo.pridatKatalogPolozkaId})`
  const riadky = await tx
    .select({ r: agentPravidlo, akNazov: sql<string>`${ak}`, pridatNazov: sql<string>`${pridat}` })
    .from(agentPravidlo)
    .where(and(moznosti.modul ? eq(agentPravidlo.modulKod, moznosti.modul) : undefined, moznosti.ibaAktivne ? eq(agentPravidlo.aktivne, true) : undefined))
    .orderBy(asc(agentPravidlo.vytvorene), asc(agentPravidlo.id))
  const mena = await menaPouzivatelov(tx, riadky.map((x) => x.r.zmenilId))
  return riadky.flatMap(({ r, akNazov, pridatNazov }) => {
    const p = pravidloKrokuSchema.safeParse(r.pravidlo)
    if (!p.success) return []
    return [
      {
        id: r.id,
        modul: r.modulKod,
        akId: r.akKatalogPolozkaId,
        akNazov: akNazov ?? '',
        pridatId: r.pridatKatalogPolozkaId,
        pridatNazov: pridatNazov ?? '',
        pravidlo: p.data,
        pocet: r.pocet,
        z: r.z,
        aktivne: r.aktivne,
        verziaRiadku: r.verziaRiadku,
        zmenene: zmenene(r, mena),
      },
    ]
  })
}

/** Obrazovka Zvyklostí: čakajúce návrhy, prijaté pravidlá, počet ponúk, posledný prepočet a podklady textov. */
export async function stavZvyklostiDb(tx: DbAleboTransakcia): Promise<StavZvyklosti> {
  const riadky = await tx.select().from(agentNavrh).where(eq(agentNavrh.stav, 'caka'))
  const pravidla = await pravidlaZvycajneDb(tx)
  const pocetPonuk = await pocetPonukNaRozborDb(tx)
  const [cas] = await tx.select({ kedy: max(agentNavrh.prepocitane) }).from(agentNavrh)
  const bezneVymery = await bezneVymeryDb(tx)
  const navrhy = riadky
    .flatMap((r) => {
      const n = citajNavrh(r)
      return n ? [{ n, vytvorene: r.vytvorene.getTime() }] : []
    })
    .sort(
      (a, b) =>
        PORADIE_DRUHOV[a.n.druh] - PORADIE_DRUHOV[b.n.druh] ||
        poradieModulu(a.n.modul) - poradieModulu(b.n.modul) ||
        b.n.dokaz.pocet / Math.max(1, b.n.dokaz.z) - a.n.dokaz.pocet / Math.max(1, a.n.dokaz.z) ||
        a.vytvorene - b.vytvorene ||
        a.n.id.localeCompare(b.n.id),
    )
    .map((x) => x.n)
  const ids = new Set<string>()
  for (const n of navrhy) {
    if (n.obsah.druh === 'zvycajne') ids.add(n.obsah.ak.id).add(n.obsah.pridat.id)
    if (n.obsah.druh === 'skript' || n.obsah.druh === 'prikaz') for (const k of n.obsah.kroky) if (k.druh === 'polozky') for (const p of k.polozky) ids.add(p.katalogPolozkaId)
  }
  for (const p of pravidla) ids.add(p.akId).add(p.pridatId)
  return {
    navrhy,
    pravidla,
    pocetPonuk,
    vetaMalaPonuk: vetaMalaPonuk(pocetPonuk),
    prepocitane: cas?.kedy?.toISOString() ?? null,
    polozky: await polozkyCennikaDb(tx, [...ids]),
    bezneVymery,
    veci: await veciKonfiguratorovDb(tx),
    polozkyDlazdic: await polozkyKonfiguratorovDb(tx),
    katalogyDlazdic: await katalogyDlazdicDb(tx),
  }
}

/** Položky cenníka podľa id (názov, MJ, aktívna, konfigurátor) – texty krokov a pravidiel. */
export async function polozkyCennikaDb(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Record<string, PolozkaZvyklosti>> {
  if (ids.length === 0) return {}
  const riadky = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, aktivna: katalogPolozka.aktivna, modulKod: katalogPolozka.modulKod })
    .from(katalogPolozka)
    .where(inArray(katalogPolozka.id, [...ids]))
  return Object.fromEntries(riadky.map((r) => [r.id, { nazov: r.nazov, mj: r.mj, aktivna: r.aktivna, modulKod: r.modulKod }]))
}

/** Počet čakajúcich návrhov (štítok záložky Zvyklosti). */
export async function pocetCakajucichNavrhovDb(tx: DbAleboTransakcia): Promise<number> {
  const [r] = await tx.select({ n: count() }).from(agentNavrh).where(eq(agentNavrh.stav, 'caka'))
  return Number(r?.n ?? 0)
}

// ---------------------------------------------------------------------------------------------------------------
// Rozhodnutie
// ---------------------------------------------------------------------------------------------------------------

/** Čo vzniklo prijatím návrhu (veta pre obrazovku a odkaz na skript). */
export type VysledokPrijatia =
  | { druh: 'skript'; skriptId: string; nazov: string }
  | { druh: 'pravidlo'; pravidloId: string }
  | { druh: 'konfigurator'; modul: string }

async function cakajuciNavrhDb(tx: DbAleboTransakcia, id: string): Promise<NavrhVSprave> {
  const [r] = await tx.select().from(agentNavrh).where(eq(agentNavrh.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', NAVRH_NEEXISTUJE)
  if (r.stav !== 'caka') throw new ChybaDat('konflikt', NAVRH_ROZHODNUTY)
  const n = citajNavrh(r)
  if (!n) throw new ChybaDat('neplatne', 'Návrh sa nedá použiť – kliknite na „Prepočítať“.')
  return n
}

/** Názov skriptu z príkazu: prvé písmeno veľké, bez zdvojených medzier, najviac 120 znakov. */
function nazovZPrikazu(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, 120)
  return t ? `${t.charAt(0).toLocaleUpperCase('sk')}${t.slice(1)}` : 'Skript z príkazu'
}

/** Predvolené polia konfigurátora, ktoré mení návrh (prirážka, poznámky, termín, splátky) – ich hodnota teraz. */
async function predvoleneModuluDb(tx: DbAleboTransakcia, kod: string): Promise<{ predvolenaPrirazka: Cislo | null; predvolenePoznamky: string[]; predvolenyTermin: Termin; predvolenePlatby: Platba[] }> {
  const [r] = await tx.select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
  return {
    predvolenaPrirazka: r?.predvolenaPrirazka != null ? kanonicke(r.predvolenaPrirazka) : null,
    predvolenePoznamky: r ? [...r.predvolenePoznamky] : [],
    predvolenyTermin: r ? { ...PRAZDNY_TERMIN, ...r.predvolenyTermin } : { ...PRAZDNY_TERMIN },
    predvolenePlatby: r ? r.predvolenePlatby.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost })) : [],
  }
}

/** Zmena predvolenej hodnoty konfigurátora, ktorú navrhuje návrh prirážky alebo textov. */
function zmenaPredvolenej(o: Extract<ObsahNavrhu, { druh: 'prirazka' | 'texty' }>) {
  if (o.druh === 'prirazka') return { predvolenaPrirazka: o.prirazka }
  if (o.pole === 'poznamky') return { predvolenePoznamky: o.hodnota }
  if (o.pole === 'termin') return { predvolenyTermin: o.hodnota }
  return { predvolenePlatby: o.hodnota }
}

function overKonfigurator(kod: string): void {
  if (!MODULY.some((m) => m.kod === kod)) throw new ChybaDat('neexistuje', 'Konfigurátor návrhu už neexistuje.')
}

/**
 * Prijme čakajúci návrh. Skript (zo zvyklosti aj z opakovaného príkazu) → nový skript (pôvod `zvyklost`, voľný názov;
 * príkaz sa stane spúšťacou frázou); zvyčajne aj → aktívne pravidlo s dôkazom; prirážka a texty → predvolená hodnota
 * konfigurátora v Správe. `upraveny` = skript z editora („Upraviť a prijať“) namiesto obsahu návrhu.
 */
export async function prijmiNavrhDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu, upraveny?: VstupSkriptu): Promise<VysledokPrijatia> {
  const n = await cakajuciNavrhDb(tx, id)
  const o = n.obsah
  let vysledok: VysledokPrijatia
  let vysledokId: string | null = null
  let pred: unknown
  if (upraveny !== undefined) {
    if (o.druh !== 'skript' && o.druh !== 'prikaz') throw new ChybaDat('neplatne', 'Upraviť sa dá iba návrh skriptu.')
    const v = novySkriptSchema.safeParse(upraveny)
    if (!v.success) throw new ChybaDat('neplatne', v.error.issues[0]?.message ?? 'Skript nie je platný.', { pole: String(v.error.issues[0]?.path[0] ?? '') || undefined })
    const skriptId = await zalozSkriptDb(tx, { ...v.data, povod: 'zvyklost' }, { ...k, operacia: 'agent_skript.zvyklost' })
    vysledok = { druh: 'skript', skriptId, nazov: v.data.nazov }
    vysledokId = skriptId
  } else if (o.druh === 'skript' || o.druh === 'prikaz') {
    const zPrikazu = o.druh === 'prikaz'
    const nazov = await volnyNazovSkriptuDb(tx, zPrikazu ? nazovZPrikazu(o.text) : o.nazov)
    const frazy = zPrikazu ? [o.text.replace(/\s+/g, ' ').trim().slice(0, 120)].filter(Boolean) : o.frazy
    const popis = zPrikazu ? `Z príkazu, ktorý ste s AI prijali ${n.dokaz.pocet}-krát.` : `Zo zvyklostí – ${n.textDokazu}.`
    const skriptId = await zalozSkriptDb(tx, { nazov, popis, frazy, kroky: o.kroky as KrokSkriptu[], povod: 'zvyklost' }, { ...k, operacia: 'agent_skript.zvyklost' })
    vysledok = { druh: 'skript', skriptId, nazov }
    vysledokId = skriptId
  } else if (o.druh === 'zvycajne') {
    overKonfigurator(o.modul)
    const existuju = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(inArray(katalogPolozka.id, [o.ak.id, o.pridat.id]))
    if (existuju.length < 2) throw new ChybaDat('neexistuje', 'Položka návrhu už v cenníku nie je – kliknite na „Prepočítať“.')
    const hodnoty = { modulKod: o.modul, pravidlo: o.pravidlo as unknown as Record<string, unknown>, pocet: n.dokaz.pocet, z: Math.max(n.dokaz.z, n.dokaz.pocet), aktivne: true, navrhId: n.id, zmenilId: k.ktoId }
    const [r] = await tx
      .insert(agentPravidlo)
      .values({ akKatalogPolozkaId: o.ak.id, pridatKatalogPolozkaId: o.pridat.id, ...hodnoty })
      .onConflictDoUpdate({ target: [agentPravidlo.akKatalogPolozkaId, agentPravidlo.pridatKatalogPolozkaId], set: hodnoty })
      .returning({ id: agentPravidlo.id })
    const pravidloId = r!.id
    await zapisAudit(tx, [
      zaznamSpravy({ ...k, operacia: 'agent_pravidlo.zaloz' }, ENTITA_PRAVIDLA, pravidloId, null, null, {
        nazov: `K „${o.ak.nazov}“ zvyčajne aj „${o.pridat.nazov}“`,
        modulKod: o.modul,
        pravidlo: o.pravidlo,
        pocet: n.dokaz.pocet,
        z: n.dokaz.z,
      }),
    ])
    vysledok = { druh: 'pravidlo', pravidloId }
    vysledokId = pravidloId
  } else {
    overKonfigurator(o.modul)
    const teraz = await predvoleneModuluDb(tx, o.modul)
    const zmena = zmenaPredvolenej(o)
    pred = Object.fromEntries(Object.keys(zmena).map((pole) => [pole, teraz[pole as keyof typeof teraz]]))
    await upravNastavenieKonfiguratoraDb(tx, o.modul, zmena, { ...k, operacia: 'konfigurator.zvyklost' })
    vysledok = { druh: 'konfigurator', modul: o.modul }
  }
  await tx
    .update(agentNavrh)
    .set({
      stav: 'prijaty',
      rozhodolId: k.ktoId,
      rozhodnute: new Date(),
      vysledokId,
      ...(pred !== undefined ? { obsah: sql`${agentNavrh.obsah} || ${JSON.stringify({ pred })}::jsonb` } : {}),
    })
    .where(eq(agentNavrh.id, id))
  return vysledok
}

/** Zamietne čakajúci návrh – ten istý návrh sa po prepočte nevráti (odtlačok ostáva zamietnutý). */
export async function zamietniNavrhDb(tx: DbAleboTransakcia, id: string, ktoId: string | null): Promise<void> {
  await cakajuciNavrhDb(tx, id)
  await tx.update(agentNavrh).set({ stav: 'zamietnuty', rozhodolId: ktoId, rozhodnute: new Date() }).where(eq(agentNavrh.id, id))
}

/**
 * „Vrátiť“ hneď po rozhodnutí: zamietnutý návrh znova čaká; prijatý skript sa zmaže (iba ak ho medzitým nikto
 * neupravil), prijaté pravidlo sa zmaže, predvolená hodnota konfigurátora sa vráti na hodnotu spred prijatia.
 */
export async function vratRozhodnutieDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<void> {
  const [r] = await tx.select().from(agentNavrh).where(eq(agentNavrh.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', NAVRH_NEEXISTUJE)
  if (r.stav !== 'prijaty' && r.stav !== 'zamietnuty') throw new ChybaDat('konflikt', 'Návrh už čaká na rozhodnutie.')
  if (r.stav === 'prijaty') {
    const n = citajNavrh(r)
    if (!n) throw new ChybaDat('neplatne', 'Návrh sa nedá vrátiť.')
    const o = n.obsah
    if ((o.druh === 'skript' || o.druh === 'prikaz') && r.vysledokId) {
      const [s] = await tx.select({ id: agentSkript.id, verzia: agentSkript.verziaRiadku, nazov: agentSkript.nazov }).from(agentSkript).where(eq(agentSkript.id, r.vysledokId))
      if (s && s.verzia > 1) throw new ChybaDat('konflikt', `Skript „${s.nazov}“ ste medzitým upravili – ak ho nechcete, zmažte ho v Skriptoch.`)
      if (s) await zmazSkriptDb(tx, s.id, { ...k, operacia: 'agent_skript.zmaz' })
    } else if (o.druh === 'zvycajne' && r.vysledokId) {
      await zmazPravidloDb(tx, r.vysledokId, k)
    } else if (o.druh === 'prirazka' || o.druh === 'texty') {
      const pred = (r.obsah as { pred?: unknown }).pred
      if (pred && typeof pred === 'object') await upravNastavenieKonfiguratoraDb(tx, o.modul, pred as Parameters<typeof upravNastavenieKonfiguratoraDb>[2], { ...k, operacia: 'konfigurator.zvyklost' })
    }
  }
  await tx
    .update(agentNavrh)
    .set({ stav: 'caka', rozhodolId: null, rozhodnute: null, vysledokId: null, obsah: sql`${agentNavrh.obsah} - 'pred'` })
    .where(eq(agentNavrh.id, id))
}

async function zmazPravidloDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<void> {
  const [r] = await tx.select().from(agentPravidlo).where(eq(agentPravidlo.id, id)).for('update')
  if (!r) return
  await tx.delete(agentPravidlo).where(eq(agentPravidlo.id, id))
  await zapisAudit(tx, [zaznamSpravy({ ...k, operacia: 'agent_pravidlo.zmaz' }, ENTITA_PRAVIDLA, id, null, { modulKod: r.modulKod, pravidlo: r.pravidlo, pocet: r.pocet, z: r.z, aktivne: r.aktivne }, null)])
}

/** Prepínač prijatého pravidla „zvyčajne aj“ (Skladanie ho vyhodnocuje iba aktívne). */
export async function nastavPravidloDb(tx: DbAleboTransakcia, id: string, aktivne: boolean, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(agentPravidlo).where(eq(agentPravidlo.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', PRAVIDLO_NEEXISTUJE)
  await overVerziu(tx, r, ocakavanaVerzia, 'Pravidlo')
  if (r.aktivne === aktivne) return
  await tx.update(agentPravidlo).set({ aktivne, zmenilId: k.ktoId }).where(eq(agentPravidlo.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, ENTITA_PRAVIDLA, id, 'aktivne', r.aktivne, aktivne)])
}

// ---------------------------------------------------------------------------------------------------------------
// Podklady editora skriptov (Správa → Agent → Skripty)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Parameter dlaždice na odlíšenie viacerých výskytov v zozname prác kroku (kolo k20 C3): iba parametre s voľbami
 * (predvolená voľba ako `predvolenaHodnota`) a prepínače, s podmienkou viditeľnosti.
 */
export type ParameterEditora =
  | { id: string; typ: 'volby'; podmienka: PodmienkaVyskytu | null; predvolena: string | null; volby: VolbaInfo[] }
  | { id: string; typ: 'prepinac'; podmienka: PodmienkaVyskytu | null; kratko: string }

/** Konfigurátor v editore skriptu: názov, rýchle štarty a názvy dlaždíc dynamického konfigurátora. */
export type KonfiguratorEditora = {
  kod: string
  cislo: number
  nazov: string
  /** konfigurátor s dlaždicami a voľbami (aktívna definícia) */
  dynamicky: boolean
  rychleStarty: { id: string; nazov: string }[]
  /**
   * id dlaždice → názov (vložené výskyty kroku „rýchly štart“ ako zoznam prác) – aj dlaždice z detailov kroku; skrytá
   * dlaždica tu nie je (štart ju preskočí)
   */
  dlazdice: Record<string, string>
  /** id dlaždice → parametre na odlíšenie výskytov (iba dlaždice, ktoré nejaké majú) */
  parametreDlazdic: Record<string, ParameterEditora[]>
  /** texty definície pre miestnosti výskytu („celý byt“, „bez miestnosti“); bez definície null */
  textyMiestnosti: { vsetky: string; ziadne: string } | null
  /** id dlaždíc, ktoré sú veci (zdroj kusy po miestnostiach) – „Zvoliť 2 práce a 8 vecí“ ako panel Agent (fáza C k20) */
  veci: string[]
  /** id dlaždíc, ktoré sú materiál či výrobok (`druhDlazdice`) – „Zvoliť 10 položiek v Stavbe – materiál“ (kolo k21 C12) */
  polozky?: string[]
  /**
   * položky cenníka, ktoré dávajú dlaždice (`katalogyDlazdicDefinicie`, kolo k24 b-A5) – skript zo zvyklosti ich v novej
   * zákazke nepridá, karta kroku to povie
   */
  katalogyDlazdic?: string[]
}

export type PodkladyEditora = {
  konfiguratory: KonfiguratorEditora[]
  bezneVymery: BeznaVymera[]
  /** položky cenníka z krokov skriptov (archivovaná, v inom konfigurátore) */
  polozky: Record<string, PolozkaZvyklosti>
  /** aktívne šablóny miestností s názvom (v poradí) – miestnosti výskytov slovami („Kúpeľňa, WC“) */
  miestnosti: { nazov: string; znacky: string[] }[]
}

/** Parametre dlaždice na odlíšenie výskytov: voľby (id, názov, krátky text, neutrálna, značky) a prepínače. */
function parametreNaOdlisenie(dl: Dlazdica): ParameterEditora[] {
  return dl.parametre.flatMap((p): ParameterEditora[] => {
    if (p.typ === 'prepinac') return [{ id: p.id, typ: 'prepinac', podmienka: p.podmienka, kratko: p.kratko }]
    if (!jeParameterSVolbami(p)) return []
    const predvolena = predvolenaHodnota(p)
    return [
      {
        id: p.id,
        typ: 'volby',
        podmienka: p.podmienka,
        predvolena: typeof predvolena === 'string' ? predvolena : null,
        volby: p.volby.map((o) => ({ id: o.id, nazov: o.nazov, kratko: o.kratko, nazovVRiadku: o.nazovVRiadku, neutralna: o.neutralna, znacky: [...o.znacky] })),
      },
    ]
  })
}

/**
 * Veci aktívnej definície: id dlaždíc so zdrojom kusy po miestnostiach – aj v detailoch kroku a skryté (krok skriptu ich
 * môže mať; vetu kroku `vetaKroku` počíta ako panel Agent – `jeVecVZakazke`). Bez definície prázdne.
 */
function veciDefinicie(def: DefiniciaKonfiguratora | undefined): string[] {
  return (def?.kroky ?? []).flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).flatMap((d) => (d.mnozstvo.druh === 'kusyVMiestnostiach' ? [d.id] : []))
}

/** Položky aktívnej definície (materiál, výrobky – `druhDlazdice`, kolo k21 C12), aj v detailoch kroku a skryté. */
function polozkyDefinicie(def: DefiniciaKonfiguratora | undefined): string[] {
  return def ? def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).flatMap((d) => (druhDlazdice(def, d) === 'polozka' ? [d.id] : [])) : []
}

/** Položky aktívnych definícií po konfigurátoroch (kód → id dlaždíc) – vety krokov návrhov skriptov (kolo k21 C12). */
export async function polozkyKonfiguratorovDb(tx: DbAleboTransakcia): Promise<Record<string, string[]>> {
  const aktivne = await aktivneDefinicieDb(tx)
  const definicie = await nacitajDefinicie(tx, Object.values(aktivne))
  return Object.fromEntries(Object.entries(aktivne).flatMap(([kod, id]) => {
    const polozky = polozkyDefinicie(definicie[id])
    return polozky.length > 0 ? [[kod, polozky] as const] : []
  }))
}

/** Veci aktívnych definícií po konfigurátoroch (kód → id dlaždíc) – vety krokov skriptov v Správe (fáza C k20). */
export async function veciKonfiguratorovDb(tx: DbAleboTransakcia): Promise<Record<string, string[]>> {
  const aktivne = await aktivneDefinicieDb(tx)
  const definicie = await nacitajDefinicie(tx, Object.values(aktivne))
  return Object.fromEntries(Object.entries(aktivne).flatMap(([kod, id]) => {
    const veci = veciDefinicie(definicie[id])
    return veci.length > 0 ? [[kod, veci] as const] : []
  }))
}

/** Podklady editora: konfigurátory v poradí čísel s rýchlymi štartmi, bežné výmery a položky z krokov `kroky`. */
export async function podkladyEditoraDb(tx: DbAleboTransakcia, kroky: readonly (readonly KrokSkriptu[])[]): Promise<PodkladyEditora> {
  const aktivne = await aktivneDefinicieDb(tx)
  const definicie = await nacitajDefinicie(tx, Object.values(aktivne))
  const ids = new Set<string>()
  for (const zoznam of kroky) for (const k of zoznam) if (k.druh === 'polozky') for (const p of k.polozky) ids.add(p.katalogPolozkaId)
  const bezneVymery = await bezneVymeryDb(tx)
  const polozky = await polozkyCennikaDb(tx, [...ids])
  const sablona = await sablonaMiestnostiDb(tx)
  return {
    konfiguratory: MODULY.map((m) => {
      const id = aktivne[m.kod]
      const def = id ? definicie[id] : undefined
      // dlaždice krokov aj ich detailov (Silikónovanie v detailoch Obkladov – kolo k20 C3); skrytú štart preskočí
      const dlazdice = (def?.kroky ?? []).flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).filter((d) => !d.skryta)
      return {
        kod: m.kod,
        cislo: m.cislo,
        nazov: m.nazov,
        dynamicky: def !== undefined,
        rychleStarty: (def?.rychleStarty ?? []).map((r) => ({ id: r.id, nazov: r.nazov })),
        dlazdice: Object.fromEntries(dlazdice.map((d) => [d.id, d.nazov])),
        parametreDlazdic: Object.fromEntries(
          dlazdice.flatMap((d) => {
            const p = parametreNaOdlisenie(d)
            return p.length > 0 ? [[d.id, p] as const] : []
          }),
        ),
        textyMiestnosti: def ? { vsetky: def.texty.vsetkyMiestnosti, ziadne: def.texty.bezMiestnosti } : null,
        veci: veciDefinicie(def),
        polozky: polozkyDefinicie(def),
        katalogyDlazdic: def ? katalogyDlazdicDefinicie(def) : [],
      }
    }),
    bezneVymery,
    polozky,
    miestnosti: sablona.filter((s) => s.nazov.trim() !== '').map((s) => ({ nazov: s.nazov, znacky: [...s.znacky] })),
  }
}

/** Návrh skriptu na „Upraviť a prijať“: názov, frázy a kroky čakajúceho návrhu (skript zo zvyklosti alebo príkaz). */
export async function navrhNaUpravuDb(tx: DbAleboTransakcia, id: string): Promise<{ id: string; nazov: string; popis: string; frazy: string[]; kroky: KrokSkriptu[]; veta: string; textDokazu: string } | null> {
  const [r] = await tx.select().from(agentNavrh).where(eq(agentNavrh.id, id))
  if (!r || r.stav !== 'caka') return null
  const n = citajNavrh(r)
  if (!n) return null
  const o = n.obsah
  if (o.druh === 'skript') return { id, nazov: await volnyNazovSkriptuDb(tx, o.nazov), popis: `Zo zvyklostí – ${n.textDokazu}.`, frazy: o.frazy, kroky: o.kroky, veta: n.veta, textDokazu: n.textDokazu }
  if (o.druh === 'prikaz')
    return { id, nazov: await volnyNazovSkriptuDb(tx, nazovZPrikazu(o.text)), popis: `Z príkazu, ktorý ste s AI prijali ${n.dokaz.pocet}-krát.`, frazy: [o.text.replace(/\s+/g, ' ').trim().slice(0, 120)].filter(Boolean), kroky: o.kroky, veta: n.veta, textDokazu: n.textDokazu }
  return null
}
