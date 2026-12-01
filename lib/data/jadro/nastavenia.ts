/**
 * Nastavenia aplikácie v DB (jediný riadok `nastavenia`, id = 1): čítanie pre obrazovku Nastavenia, zápis so súbežnou
 * úpravou (`verzia_riadku` zvyšuje trigger z migrácie 0001) a AuditLogom, spotreba AI po používateľoch.
 *
 * Audit: entita `nastavenia`, id `1`, jedno pole = jeden riadok so starou a novou hodnotou. Tajomstvá (kľúč Claude
 * API) v nastaveniach nie sú – sú iba v `.env` a obrazovka ukazuje len, či je kľúč nastavený. Údaje firmy, logo a texty
 * ponuky sú od kola k9 v tabuľke `firma` (`lib/data/sprava/firmy.ts`) – stĺpce `firma_*` / `ponuka_*` sa nečítajú.
 */
import { and, eq, gte, isNotNull, sql } from 'drizzle-orm'
import { rozpisNakladu, type NakladUcelu, type RozpisNakladu } from '@/lib/ai/naklad'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { aiSpotreba, nastavenia, nastavenieModulu, pouzivatel } from '@/lib/db/schema'
import type { Cislo, MinimalnaPrirazka } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { NastaveniaAplikacie } from '@/lib/nastavenia/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { hodnotaAuditu, zapisAudit, type ZaznamAuditu } from './audit'
import { ChybaDat, KTO_SYSTEM } from './zakazky'

type RiadokNastaveni = typeof nastavenia.$inferSelect

/** Polia, ktoré obrazovky Správy (Ceny a prirážky, AI) v Nastaveniach menia. */
export type ZmenyNastaveni = Partial<
  Pick<
    RiadokNastaveni,
    'predvolenaSadzbaDph' | 'predvolenaPrirazka' | 'minimalnaPrirazka' | 'aiZapnute' | 'aiDennyLimitTokenov' | 'aiDennyLimitNakladovUsd' | 'staraCenaMesiacov' | 'zadanieCienSDph'
  >
>

const CISELNE = new Set(['predvolenaSadzbaDph', 'predvolenaPrirazka', 'minimalnaPrirazka', 'aiDennyLimitNakladovUsd'])

/** Rovnaká hodnota (čísla ako desatinné reťazce: „0.2“ = „0.2000000000“). */
function rovnake(pole: string, a: unknown, b: unknown): boolean {
  if (CISELNE.has(pole) && typeof a === 'string' && typeof b === 'string') return d(a).eq(d(b))
  return a === b
}

/** Kanonický desatinný reťazec z DB („0.2300“ → „0.23“). */
function kanon(x: string): Cislo
function kanon(x: string | null): Cislo | null
function kanon(x: string | null): Cislo | null {
  return x === null ? null : d(x).toFixed()
}

/** Nastavenia pre obrazovku (s menom toho, kto ich naposledy zmenil). */
export async function nacitajNastaveniaDb(tx: DbAleboTransakcia): Promise<NastaveniaAplikacie> {
  const [r] = await tx
    .select({ n: nastavenia, kto: pouzivatel.name })
    .from(nastavenia)
    .leftJoin(pouzivatel, eq(pouzivatel.id, nastavenia.zmenilId))
    .where(eq(nastavenia.id, 1))
  if (!r) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  const n = r.n
  return {
    rozpocty: {
      sadzbaDph: kanon(n.predvolenaSadzbaDph),
      predvolenaPrirazka: kanon(n.predvolenaPrirazka),
      minimalnaPrirazka: kanon(n.minimalnaPrirazka),
    },
    ai: { zapnute: n.aiZapnute, limitTokenov: n.aiDennyLimitTokenov, limitNakladovUsd: kanon(n.aiDennyLimitNakladovUsd) },
    verziaRiadku: n.verziaRiadku,
    zmenene: { kedy: n.zmenene.toISOString(), kto: n.zmenilId ? (r.kto ?? null) : null },
  }
}

/**
 * Minimálna prirážka pre engine (kontrola „prirážka pod minimom“): spoločná z Nastavení (null = bez kontroly); ak má
 * niektorý konfigurátor v Správe vlastnú, `{ spolocna, moduly }` (`minimumModulu` v lib/kalkulacia). 2 dotazy.
 */
export async function minimalnaPrirazkaDb(tx: DbAleboTransakcia): Promise<MinimalnaPrirazka> {
  const [n] = await tx.select({ m: nastavenia.minimalnaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  const spolocna = kanon(n?.m ?? null)
  const vlastne = await tx
    .select({ kod: nastavenieModulu.modulKod, m: nastavenieModulu.minimalnaPrirazka })
    .from(nastavenieModulu)
    .where(isNotNull(nastavenieModulu.minimalnaPrirazka))
  if (vlastne.length === 0) return spolocna
  return { spolocna, moduly: Object.fromEntries(vlastne.map((r) => [r.kod, kanon(r.m as string)])) }
}

/**
 * Uloží zmeny nastavení. `ocakavanaVerzia` = `verziaRiadku`, ktorú admin videl; ak ich medzitým zmenil niekto iný,
 * vyhodí `konflikt` s menom a časom. Nezmenené polia sa nezapisujú (ani do auditu); bez zmeny = žiadny zápis.
 */
export async function ulozNastaveniaDb(
  tx: DbAleboTransakcia,
  zmeny: ZmenyNastaveni,
  ktoId: string,
  ocakavanaVerzia: number,
  operacia: string,
): Promise<void> {
  const [n] = await tx.select().from(nastavenia).where(eq(nastavenia.id, 1)).for('update')
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  if (n.verziaRiadku !== ocakavanaVerzia) {
    const [kto] = n.zmenilId ? await tx.select({ meno: pouzivatel.name }).from(pouzivatel).where(eq(pouzivatel.id, n.zmenilId)) : []
    // bez autora zmenil nastavenia systém (naplnenie Správy, migrácia)
    const meno = n.zmenilId ? (kto?.meno ?? 'niekto iný') : KTO_SYSTEM
    throw new ChybaDat('konflikt', `Nastavenia medzitým zmenil ${meno} (${formatujCas(n.zmenene.toISOString())}). Načítajte stránku znova.`, {
      konflikt: 'subezna',
    })
  }

  const nove: Partial<RiadokNastaveni> = {}
  const zaznamy: ZaznamAuditu[] = []
  const k = { ktoId, zakazkaId: null, verziaId: null, entita: 'nastavenia', entitaId: '1', zdroj: 'rucne' as const, operacia }
  for (const [pole, hodnota] of Object.entries(zmeny) as [keyof RiadokNastaveni, unknown][]) {
    if (hodnota === undefined) continue
    const stara = n[pole]
    if (rovnake(pole, stara, hodnota)) continue
    ;(nove as Record<string, unknown>)[pole] = hodnota
    zaznamy.push({
      ...k,
      pole,
      staraHodnota: hodnotaAuditu(typeof stara === 'string' && CISELNE.has(pole) ? kanon(stara) : stara),
      novaHodnota: hodnotaAuditu(hodnota),
    })
  }
  if (zaznamy.length === 0) return
  await tx
    .update(nastavenia)
    .set({ ...nove, zmenilId: ktoId })
    .where(and(eq(nastavenia.id, 1), eq(nastavenia.verziaRiadku, ocakavanaVerzia)))
  await zapisAudit(tx, zaznamy)
}

// ---------------------------------------------------------------------------------------------------------------
// Spotreba AI
// ---------------------------------------------------------------------------------------------------------------

export type SpotrebaObdobia = { tokeny: number; nakladUsd: Cislo; volania: number }

export type SpotrebaPouzivatela = {
  /** null = zmazaný používateľ */
  id: string | null
  meno: string
  email: string | null
  dnes: SpotrebaObdobia
  za30Dni: SpotrebaObdobia
}

export type PrehladSpotreby = {
  pouzivatelia: SpotrebaPouzivatela[]
  spolu: { dnes: SpotrebaObdobia; za30Dni: SpotrebaObdobia }
  /**
   * Náklad tohto kalendárneho mesiaca (Bratislava) podľa účelu – ľudsky a so súčtom (kolo k22, k21 C11): to isté
   * obdobie ako veta „AI tento mesiac stála …“ (`statistikaAgentaDb`). Chýba = rozpis nie je po ruke.
   */
  mesiac?: RozpisNakladu
}

/** Začiatok dnešného dňa a dňa pred 29 dňami v Europe/Bratislava (30 kalendárnych dní vrátane dneška). */
const ZACIATOK_DNA = sql`(date_trunc('day', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava')`
const ZACIATOK_30_DNI = sql`((date_trunc('day', now() at time zone 'Europe/Bratislava') - interval '29 days') at time zone 'Europe/Bratislava')`

/** Začiatok tohto kalendárneho mesiaca v Europe/Bratislava – ten istý ako mesiac úloh agenta (`lib/data/agent/ulohy.ts`). */
const ZACIATOK_MESIACA = sql`(date_trunc('month', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava')`

const TOKENY = sql`(${aiSpotreba.tokenyVstup} + ${aiSpotreba.tokenyVystup} + ${aiSpotreba.tokenyCacheCitanie} + ${aiSpotreba.tokenyCacheZapis})`

function obdobie(tokeny: string | null, naklad: string | null, volania: number | null): SpotrebaObdobia {
  return { tokeny: Number(tokeny ?? 0), nakladUsd: d(naklad ?? '0').toFixed(), volania: volania ?? 0 }
}

/**
 * Náklad AI tohto kalendárneho mesiaca podľa účelu (`ai_spotreba.ucel`, súčet `naklad_usd`) – iba čítanie, rovnaké
 * obdobie ako súčet mesiaca v štatistike agenta. Súčet riadkov = náklad mesiaca.
 */
export async function nakladMesiacaPodlaUcelovDb(tx: DbAleboTransakcia): Promise<NakladUcelu[]> {
  const riadky = await tx
    .select({ ucel: aiSpotreba.ucel, naklad: sql<string>`coalesce(sum(${aiSpotreba.nakladUsd}), 0)::text` })
    .from(aiSpotreba)
    .where(sql`${aiSpotreba.kedy} >= ${ZACIATOK_MESIACA}`)
    .groupBy(aiSpotreba.ucel)
  return riadky.map((r) => ({ ucel: r.ucel, nakladUsd: d(r.naklad).toFixed() }))
}

/**
 * Spotreba AI za dnešok a posledných 30 dní po používateľoch (tokeny ako pri limite: vstup + výstup + cache,
 * náklad v USD, počet volaní). Najväčší náklad za 30 dní prvý. K tomu rozpis nákladu mesiaca podľa účelu (`mesiac`).
 */
export async function prehladSpotrebyDb(tx: DbAleboTransakcia): Promise<PrehladSpotreby> {
  const dnes = sql`${aiSpotreba.kedy} >= ${ZACIATOK_DNA}`
  const riadky = await tx
    .select({
      id: aiSpotreba.pouzivatelId,
      meno: pouzivatel.name,
      email: pouzivatel.email,
      tokeny30: sql<string>`coalesce(sum(${TOKENY}), 0)::text`,
      naklad30: sql<string>`coalesce(sum(${aiSpotreba.nakladUsd}), 0)::text`,
      volania30: sql<number>`count(*)::int`,
      tokenyDnes: sql<string>`coalesce(sum(${TOKENY}) filter (where ${dnes}), 0)::text`,
      nakladDnes: sql<string>`coalesce(sum(${aiSpotreba.nakladUsd}) filter (where ${dnes}), 0)::text`,
      volaniaDnes: sql<number>`(count(*) filter (where ${dnes}))::int`,
    })
    .from(aiSpotreba)
    .leftJoin(pouzivatel, eq(pouzivatel.id, aiSpotreba.pouzivatelId))
    .where(gte(aiSpotreba.kedy, ZACIATOK_30_DNI))
    .groupBy(aiSpotreba.pouzivatelId, pouzivatel.name, pouzivatel.email)
  const pouzivatelia = riadky
    .map((r) => ({
      id: r.id,
      meno: r.id ? (r.meno ?? 'Neznámy používateľ') : 'Odstránený používateľ',
      email: r.email ?? null,
      dnes: obdobie(r.tokenyDnes, r.nakladDnes, r.volaniaDnes),
      za30Dni: obdobie(r.tokeny30, r.naklad30, r.volania30),
    }))
    .sort((a, b) => d(b.za30Dni.nakladUsd).cmp(a.za30Dni.nakladUsd) || b.za30Dni.tokeny - a.za30Dni.tokeny || a.meno.localeCompare(b.meno, 'sk'))
  const sucet = (k: 'dnes' | 'za30Dni'): SpotrebaObdobia => ({
    tokeny: pouzivatelia.reduce((s, p) => s + p[k].tokeny, 0),
    nakladUsd: pouzivatelia.reduce((s, p) => s.plus(p[k].nakladUsd), d('0')).toFixed(),
    volania: pouzivatelia.reduce((s, p) => s + p[k].volania, 0),
  })
  const mesiac = rozpisNakladu(await nakladMesiacaPodlaUcelovDb(tx))
  return { pouzivatelia, spolu: { dnes: sucet('dnes'), za30Dni: sucet('za30Dni') }, mesiac }
}
