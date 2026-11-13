/**
 * Nastavenia aplikácie v DB (jediný riadok `nastavenia`, id = 1): čítanie pre obrazovku Nastavenia, zápis so súbežnou
 * úpravou (`verzia_riadku` zvyšuje trigger z migrácie 0001) a AuditLogom, spotreba AI po používateľoch.
 *
 * Audit: entita `nastavenia`, id `1`, jedno pole = jeden riadok so starou a novou hodnotou. Logo sa do auditu
 * nezapisuje ako obrázok, iba typ, veľkosť a odtlačok SHA-256. Tajomstvá (kľúč Claude API) v nastaveniach nie sú – sú
 * iba v `.env` a obrazovka ukazuje len, či je kľúč nastavený.
 */
import { createHash } from 'node:crypto'
import { and, eq, gte, isNotNull, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { aiSpotreba, nastavenia, nastavenieModulu, pouzivatel } from '@/lib/db/schema'
import type { Cislo, MinimalnaPrirazka } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { NastaveniaAplikacie } from '@/lib/nastavenia/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { hodnotaAuditu, zapisAudit, type ZaznamAuditu } from './audit'
import { ChybaDat, KTO_SYSTEM } from './zakazky'

type RiadokNastaveni = typeof nastavenia.$inferSelect

/** Polia, ktoré obrazovka Nastavenia mení (logo zvlášť). */
export type ZmenyNastaveni = Partial<
  Pick<
    RiadokNastaveni,
    | 'firmaNazov'
    | 'firmaAdresa'
    | 'firmaIco'
    | 'firmaDic'
    | 'firmaIcDph'
    | 'predvolenaSadzbaDph'
    | 'predvolenaPrirazka'
    | 'minimalnaPrirazka'
    | 'aiZapnute'
    | 'aiDennyLimitTokenov'
    | 'aiDennyLimitNakladovUsd'
    | 'ponukaUvod'
    | 'ponukaZaver'
    | 'ponukaPlatnostDni'
    | 'staraCenaMesiacov'
  >
> & { logo?: { data: Buffer; typ: string } | null }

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

function popisLoga(data: Buffer | null, typ: string | null): { typ: string; bajtov: number; sha256: string } | null {
  if (!data || !typ) return null
  return { typ, bajtov: data.byteLength, sha256: createHash('sha256').update(data).digest('hex') }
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
    firma: { nazov: n.firmaNazov, adresa: n.firmaAdresa, ico: n.firmaIco, dic: n.firmaDic, icDph: n.firmaIcDph },
    logo:
      n.firmaLogo && n.firmaLogoTyp
        ? { typ: n.firmaLogoTyp, base64: Buffer.from(n.firmaLogo).toString('base64'), bajtov: n.firmaLogo.byteLength }
        : null,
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
  const { logo, ...polia } = zmeny
  for (const [pole, hodnota] of Object.entries(polia) as [keyof RiadokNastaveni, unknown][]) {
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
  if (logo !== undefined) {
    const stare = popisLoga(n.firmaLogo, n.firmaLogoTyp)
    const novePopis = logo ? popisLoga(logo.data, logo.typ) : null
    if (stare?.sha256 !== novePopis?.sha256 || stare?.typ !== novePopis?.typ) {
      nove.firmaLogo = logo?.data ?? null
      nove.firmaLogoTyp = logo?.typ ?? null
      zaznamy.push({ ...k, pole: 'firmaLogo', staraHodnota: hodnotaAuditu(stare), novaHodnota: hodnotaAuditu(novePopis) })
    }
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

export type PrehladSpotreby = { pouzivatelia: SpotrebaPouzivatela[]; spolu: { dnes: SpotrebaObdobia; za30Dni: SpotrebaObdobia } }

/** Začiatok dnešného dňa a dňa pred 29 dňami v Europe/Bratislava (30 kalendárnych dní vrátane dneška). */
const ZACIATOK_DNA = sql`(date_trunc('day', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava')`
const ZACIATOK_30_DNI = sql`((date_trunc('day', now() at time zone 'Europe/Bratislava') - interval '29 days') at time zone 'Europe/Bratislava')`

const TOKENY = sql`(${aiSpotreba.tokenyVstup} + ${aiSpotreba.tokenyVystup} + ${aiSpotreba.tokenyCacheCitanie} + ${aiSpotreba.tokenyCacheZapis})`

function obdobie(tokeny: string | null, naklad: string | null, volania: number | null): SpotrebaObdobia {
  return { tokeny: Number(tokeny ?? 0), nakladUsd: d(naklad ?? '0').toFixed(), volania: volania ?? 0 }
}

/**
 * Spotreba AI za dnešok a posledných 30 dní po používateľoch (tokeny ako pri limite: vstup + výstup + cache,
 * náklad v USD, počet volaní). Najväčší náklad za 30 dní prvý.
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
  return { pouzivatelia, spolu: { dnes: sucet('dnes'), za30Dni: sucet('za30Dni') } }
}
