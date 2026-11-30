/**
 * Ukladanie dávky operácií (protokol lib/operacie/protokol.ts) v jednej transakcii:
 *
 * 1. zámok riadku verzie (`for update`) – dávky jednej verzie idú za sebou, odoslanie verzie počká,
 * 2. idempotencia: dávka s rovnakým id už uložená → jej pôvodný výsledok (nič sa nevykoná druhýkrát),
 * 3. uzamknutá verzia alebo staršia (nie posledná) verzia zákazky → `zamknute` (staršia je iba na prezretie),
 * 4. očakávané verzie dotknutých riadkov (nezhoda → `konflikt` s tým, kto a kedy riadok zmenil, a s aktuálnym stavom),
 * 5. `aplikujDavku` na stav z DB (neplatná → `neplatne` so slovenskou hláškou) a strážca dynamického konfigurátora
 *    (generované riadky presne podľa generátora, lib/konfigurator/dynamicky/overenie.ts); závislý modul (materiál),
 *    ktorého voľby dávka nemenila a strážca ho odmietol pre zmenu zdroja, = `konflikt` modulu (súbeh dvoch ľudí alebo
 *    zabudnutá cesta – klient prevezme stav servera), nie „neplatné“,
 * 6. zápis iba zmenených riadkov (`where verzia_riadku = načítaná`), AuditLog po poliach (stará → nová hodnota,
 *    zdroj, id dávky, id AI návrhu, Späť / Znova), záznam dávky; odpoveď = nové verzie dotknutých riadkov.
 *
 * Bez kontroly oprávnení (tú robí server action `ulozDavku`).
 */
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Miestnost, Modul, Polozka, Rozpocet, Sekcia, Vymera } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Databaza, DbAleboTransakcia } from '@/lib/db/klient'
import { aiNavrh, auditLog, katalogPolozka, miestnost, modul, polozka, pouzivatel, sekcia, ulozenaDavka, verziaRozpoctu, vymera } from '@/lib/db/schema'
import {
  aplikujDavku,
  dotknuteEntity,
  klucOperacie,
  operacieSchema,
  type Davka,
  type KlucEntity,
  type VysledokUlozenia,
} from '@/lib/operacie'
import { chybaStrazcu, potrebneNaOverenie } from '@/lib/konfigurator/dynamicky/overenie'
import { hodnotaPola } from '@/lib/pohlady/zakazky'
import { hodnotaAuditu, zapisAudit, type ZaznamAuditu } from './audit'
import { aktivneDefinicieDb, nacitajDefinicie } from './definicie'
import {
  ChybaPrevodu,
  doStlpca,
  jeUuid,
  KLUC_ROZPOCTU,
  klucMiestnosti,
  klucModulu,
  klucPolozky,
  klucSekcie,
  klucVymery,
  konfigNaStlpce,
  miestnostNaRiadok,
  modulNaRiadok,
  polozkaNaRiadok,
  vymeraNaRiadok,
} from './prevod'
import { nacitajVerziuVTransakcii, type NacitanaVerzia } from './riadky'

/** Meno do hlášky o súbežnej zmene, keď zmenu neurobil prihlásený používateľ (import, seed, zmazaný účet). */
const KTO_NEZNAMY = 'neznámy'
const KTO_SYSTEM = 'systém (import)'

/** Súbežná zmena zistená až pri zápise (0 zmenených riadkov) – transakcia sa vráti a odpovie sa konfliktom. */
class SubeznaZmena extends Error {
  constructor(readonly kluc: KlucEntity) {
    super('Riadok medzitým zmenil niekto iný.')
    this.name = 'SubeznaZmena'
  }
}

type Odpoved = VysledokUlozenia

function neplatne(sprava: string): Odpoved {
  return { ok: false, dovod: 'neplatne', sprava }
}

// ---------------------------------------------------------------------------------------------------------------
// Entity rozpočtu ako mapy (kľúč entity → objekt)
// ---------------------------------------------------------------------------------------------------------------

type Entity = {
  polozky: Map<string, { p: Polozka; modul: string }>
  sekcie: Map<string, { s: Sekcia; modul: string }>
  vymery: Map<string, Vymera>
  miestnosti: Map<string, Miestnost>
  moduly: Map<string, Modul>
}

function entity(r: Rozpocet): Entity {
  const e: Entity = { polozky: new Map(), sekcie: new Map(), vymery: new Map(), miestnosti: new Map(), moduly: new Map() }
  for (const m of r.miestnosti) e.miestnosti.set(m.kod, m)
  for (const m of r.moduly) {
    e.moduly.set(m.kod, m)
    for (const s of m.sekcie) e.sekcie.set(s.id, { s, modul: m.kod })
    for (const p of m.polozky) e.polozky.set(p.id, { p, modul: m.kod })
  }
  for (const v of r.vymery) e.vymery.set(v.kod, v)
  return e
}

const POLIA_POLOZKY = [
  'sekciaId',
  'poradie',
  'predmet',
  'mj',
  'vykres',
  'dodavatel',
  'poznamka',
  'internaPoznamka',
  'mnozstvo',
  'vazba',
  'vazbaPrerusena',
  'nakupMj',
  'rezim',
  'vlastnaPrirazka',
  'pevnaCena',
  'cennikovaCena',
  'rabat',
  'zapocitana',
  'udaje',
  'katalogPolozkaId',
  'konfigKluc',
] as const satisfies readonly (keyof Polozka)[]
const POLIA_SEKCIE = ['nazov', 'poradie'] as const satisfies readonly (keyof Sekcia)[]
const POLIA_VYMERY = ['nazov', 'mj', 'poradie', 'hodnota', 'vyraz'] as const satisfies readonly (keyof Vymera)[]
const POLIA_MIESTNOSTI = ['nazov', 'poradie', 'dlzka', 'sirka', 'vyska', 'dvere', 'okna', 'znacky'] as const satisfies readonly (keyof Miestnost)[]
/** `konfig` = stĺpce `definicia_id` + `volby` (audit po dlaždiciach, `auditKonfigu`). */
const POLIA_MODULU = ['nazov', 'zapnuty', 'prirazka', 'poznamky', 'termin', 'platby', 'konfig'] as const satisfies readonly (keyof Modul)[]
const POLIA_ROZPOCTU = ['sadzbaDph', 'prenesenieDanovejPovinnosti'] as const satisfies readonly (keyof Rozpocet)[]

function rovnake(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Operácie po prechode schémou (doplnené predvolené hodnoty, napr. `katalogPolozkaId: null` v návrhu spred zavedenia
 * cenníka) – uložený návrh a dávka zo server action (už prešla schémou) sa tak porovnajú rovnako. Neplatné ostanú.
 */
function normalizovane(operacie: unknown): unknown {
  const v = operacieSchema.safeParse(operacie, { jitless: true })
  return v.success ? v.data : operacie
}

/** JSON so zoradenými kľúčmi – jsonb poradie kľúčov nezachová (porovnanie operácií AI návrhu a dávky). */
function kanonickyJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(kanonickyJson).join(',')}]`
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${kanonickyJson(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(x)
}

function zmenenePolia<T extends object, K extends keyof T & string>(stary: T, novy: T, polia: readonly K[]): K[] {
  return polia.filter((p) => !rovnake(stary[p], novy[p]))
}

/**
 * Pole generovaného riadku konfigurátora (`konfigKluc`), ktoré sa zmenilo iba pod presnosťou, s ktorou ho ukazuje
 * História zmien a porovnanie verzií (`hodnotaPola` – prirážka na desatiny percenta): vlastná prirážka riadku s predajom
 * z cenníka je podiel predaja zaokrúhleného na 4 miesta a nákupu, po novom nákupe sa pohne o milióntiny („31,0 % →
 * 31,0 %“). Riadok sa uloží celý, AuditLog ho nezapíše (kolo k23 b-C3); ručné riadky a nečíselné polia ako doteraz.
 */
function bezViditelnejZmeny(stara: Polozka, pole: (typeof POLIA_POLOZKY)[number], nova: unknown): boolean {
  const a = stara[pole]
  if (stara.konfigKluc === null || typeof a !== 'string' || typeof nova !== 'string' || !JE_CISLO.test(a) || !JE_CISLO.test(nova)) return false
  return hodnotaPola(pole, a) === hodnotaPola(pole, nova)
}

const JE_CISLO = /^-?\d+(\.\d+)?$/

/** Vyberie zo stĺpcov riadku iba zmenené polia. */
function vyber<T extends object>(riadok: T, polia: readonly string[]): Partial<T> {
  return Object.fromEntries(polia.map((p) => [p, riadok[p as keyof T]])) as Partial<T>
}

// ---------------------------------------------------------------------------------------------------------------
// Konflikt
// ---------------------------------------------------------------------------------------------------------------

async function menoPouzivatela(tx: DbAleboTransakcia, id: string | null): Promise<string> {
  if (!id) return KTO_SYSTEM
  const [u] = await tx.select({ meno: pouzivatel.name }).from(pouzivatel).where(eq(pouzivatel.id, id))
  return u?.meno || KTO_NEZNAMY
}

/** Kto a kedy naposledy zmenil entitu: riadok (zmenil_id, zmenene), pri zmazanej entite posledný záznam AuditLogu. */
async function ktoZmenil(tx: DbAleboTransakcia, stav: NacitanaVerzia, kluc: KlucEntity): Promise<{ kto: string; kedy: string }> {
  const i = kluc.indexOf(':')
  const typ = i < 0 ? 'rozpocet' : kluc.slice(0, i)
  const id = i < 0 ? '' : kluc.slice(i + 1)
  const { riadky, verzia } = stav
  const riadok =
    typ === 'polozka'
      ? riadky.polozky.find((p) => p.id === id)
      : typ === 'sekcia'
        ? riadky.sekcie.find((s) => s.id === id)
        : typ === 'vymera'
          ? riadky.vymery.find((v) => v.kod === id)
          : typ === 'miestnost'
            ? riadky.miestnosti.find((m) => m.kod === id)
          : typ === 'modul'
            ? riadky.moduly.find((m) => m.kod === id)
            : typ === 'rozpocet'
              ? verzia
              : undefined
  if (riadok) return { kto: await menoPouzivatela(tx, riadok.zmenilId), kedy: riadok.zmenene.toISOString() }
  const entita = typ === 'rozpocet' ? 'verzia' : typ
  const [a] = await tx
    .select({ ktoId: auditLog.ktoId, kedy: auditLog.kedy })
    .from(auditLog)
    .where(and(eq(auditLog.verziaId, verzia.id), eq(auditLog.entita, entita), eq(auditLog.entitaId, typ === 'rozpocet' ? verzia.id : id)))
    .orderBy(desc(auditLog.kedy), desc(auditLog.id))
    .limit(1)
  if (a) return { kto: await menoPouzivatela(tx, a.ktoId), kedy: a.kedy.toISOString() }
  return { kto: KTO_NEZNAMY, kedy: verzia.zmenene.toISOString() }
}

async function konflikt(tx: DbAleboTransakcia, stav: NacitanaVerzia, kluc: KlucEntity): Promise<Odpoved> {
  const { kto, kedy } = await ktoZmenil(tx, stav, kluc)
  return { ok: false, dovod: 'konflikt', entita: kluc, kto, kedy, aktualnyStav: { rozpocet: stav.rozpocet, verzie: stav.verzieRiadkov } }
}

// ---------------------------------------------------------------------------------------------------------------
// Uloženie
// ---------------------------------------------------------------------------------------------------------------

type Kontext = {
  tx: DbAleboTransakcia
  stav: NacitanaVerzia
  davka: Davka
  ktoId: string
  aiNavrhId: string | null
  operacieEntity: Map<KlucEntity, string>
  audit: ZaznamAuditu[]
  verzie: Record<KlucEntity, number | null>
}

function auditZaznam(k: Kontext, kluc: KlucEntity, entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown): ZaznamAuditu {
  return {
    ktoId: k.ktoId,
    zakazkaId: k.stav.verzia.zakazkaId,
    verziaId: k.stav.verzia.id,
    entita,
    entitaId,
    pole,
    staraHodnota: hodnotaAuditu(stara),
    novaHodnota: hodnotaAuditu(nova),
    zdroj: k.davka.zdroj,
    operacia: k.operacieEntity.get(kluc) ?? null,
    davkaId: k.davka.id,
    aiNavrhId: k.aiNavrhId,
    spatZnova: k.davka.spatZnova,
  }
}

/**
 * Audit zmeny volieb konfigurátora po častiach (docs/KONFIGURATOR-DYNAMICKY.md §2.4), nie celý dokument: entita
 * `konfig`, `entita_id` = `<modul>` (pole `definiciaId`) alebo `<modul>/<kľúč>`; pole `dlazdica` (stav dlaždice
 * s výskytmi), `vlastneVolby`, `vlastnaDlazdica`, `prepisCeny`, `cena` (snímka cenníka). Hodnota je stav tej časti
 * (null = nie je).
 */
function auditKonfigu(k: Kontext, kluc: KlucEntity, kod: string, stary: KonfigModulu | null, novy: KonfigModulu | null): ZaznamAuditu[] {
  const zaznamy: ZaznamAuditu[] = []
  const pridaj = (entitaId: string, pole: string, a: unknown, b: unknown) => {
    if (!rovnake(a ?? null, b ?? null)) zaznamy.push(auditZaznam(k, kluc, 'konfig', entitaId, pole, a ?? null, b ?? null))
  }
  pridaj(kod, 'definiciaId', stary?.definiciaId, novy?.definiciaId)
  const casti = <T,>(a: Record<string, T> | undefined, b: Record<string, T> | undefined, pole: string) => {
    const kluce = [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].sort()
    for (const x of kluce) pridaj(`${kod}/${x}`, pole, a?.[x], b?.[x])
  }
  casti(stary?.dlazdice, novy?.dlazdice, 'dlazdica')
  casti(stary?.vlastneVolby, novy?.vlastneVolby, 'vlastneVolby')
  const vlastne = (x: KonfigModulu | null) => (x ? Object.fromEntries(x.vlastneDlazdice.map((v) => [v.id, v])) : undefined)
  casti(vlastne(stary), vlastne(novy), 'vlastnaDlazdica')
  casti(stary?.prepisyCien, novy?.prepisyCien, 'prepisCeny')
  casti(stary?.ceny, novy?.ceny, 'cena')
  return zaznamy
}

function overPocet(zmenene: { verziaRiadku: number }[], kluc: KlucEntity): number {
  const [r] = zmenene
  if (!r) throw new SubeznaZmena(kluc)
  return r.verziaRiadku
}

/**
 * Stabilné kľúče entít, ktoré sa vracajú po zmazaní (Späť po „odstrániť“ pridá položku s pôvodným id): kľúč sa vezme
 * zo záznamu o zmazaní v AuditLogu, aby porovnanie verzií ostalo spárované. Nová entita má kľúč = id.
 */
async function klucePredZmazanim(k: Kontext, ids: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>()
  if (ids.length === 0) return mapa
  const riadky = await k.tx
    .select({ id: auditLog.entitaId, kluc: sql<string | null>`${auditLog.staraHodnota} ->> 'kluc'` })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.verziaId, k.stav.verzia.id),
        inArray(auditLog.entita, ['polozka', 'sekcia']),
        inArray(auditLog.entitaId, ids),
        isNull(auditLog.pole),
        isNull(auditLog.novaHodnota),
      ),
    )
    .orderBy(desc(auditLog.id))
  for (const r of riadky) if (r.kluc && jeUuid(r.kluc) && !mapa.has(r.id)) mapa.set(r.id, r.kluc)
  return mapa
}

async function zapisZmeny(k: Kontext, stare: Entity, nove: Entity, novyRozpocet: Rozpocet): Promise<void> {
  const { tx, stav, ktoId } = k
  const idModulu = new Map(stav.riadky.moduly.map((m) => [m.kod, m.id]))
  const riadokPolozky = new Map(stav.riadky.polozky.map((p) => [p.id, p]))
  const riadokSekcie = new Map(stav.riadky.sekcie.map((s) => [s.id, s]))
  const riadokVymery = new Map(stav.riadky.vymery.map((v) => [v.kod, v]))
  const riadokMiestnosti = new Map(stav.riadky.miestnosti.map((m) => [m.kod, m]))
  const riadokModulu = new Map(stav.riadky.moduly.map((m) => [m.kod, m]))
  const povodneKluce = await klucePredZmazanim(k, [
    ...[...nove.sekcie.keys()].filter((id) => !stare.sekcie.has(id)),
    ...[...nove.polozky.keys()].filter((id) => !stare.polozky.has(id)),
  ])
  const modulId = (kod: string) => {
    const id = idModulu.get(kod)
    if (!id) throw new ChybaPrevodu(`Modul ${kod} v tejto verzii nie je.`)
    return id
  }
  /** Id novej položky / sekcie prideľuje klient (`crypto.randomUUID()`); v DB je to UUID riadku. */
  const overNoveId = (id: string, co: string) => {
    if (!jeUuid(id) || id !== id.toLowerCase()) {
      throw new ChybaPrevodu(`Id ${co} „${id}“ nie je UUID malými písmenami (nové id prideľuje klient cez crypto.randomUUID()).`)
    }
  }

  // 1. nové sekcie (pred položkami, ktoré do nich patria)
  for (const [id, { s, modul: kod }] of nove.sekcie) {
    if (stare.sekcie.has(id)) continue
    const kluc = klucSekcie(id)
    overNoveId(id, 'novej sekcie')
    const [r] = await tx
      .insert(sekcia)
      .values({ id, modulId: modulId(kod), kluc: povodneKluce.get(id) ?? id, nazov: s.nazov, poradie: s.poradie, zmenilId: ktoId })
      .returning({ verziaRiadku: sekcia.verziaRiadku })
    k.verzie[kluc] = r?.verziaRiadku ?? 1
    k.audit.push(auditZaznam(k, kluc, 'sekcia', id, null, null, { ...s, modul: kod }))
  }
  // 2. zmenené sekcie
  for (const [id, { s }] of nove.sekcie) {
    const stara = stare.sekcie.get(id)
    if (!stara) continue
    const polia = zmenenePolia(stara.s, s, POLIA_SEKCIE)
    if (polia.length === 0) continue
    const kluc = klucSekcie(id)
    const r = riadokSekcie.get(id)
    if (!r) throw new SubeznaZmena(kluc)
    const zmenene = await tx
      .update(sekcia)
      .set({ ...vyber(s, polia), zmenilId: ktoId })
      .where(and(eq(sekcia.id, id), eq(sekcia.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: sekcia.verziaRiadku })
    k.verzie[kluc] = overPocet(zmenene, kluc)
    for (const p of polia) k.audit.push(auditZaznam(k, kluc, 'sekcia', id, p, stara.s[p], s[p]))
  }

  // 3. nové a zmenené položky
  for (const [id, { p, modul: kod }] of nove.polozky) {
    const kluc = klucPolozky(id)
    const stara = stare.polozky.get(id)
    if (!stara) {
      overNoveId(id, 'novej položky')
      const [r] = await tx
        .insert(polozka)
        .values(polozkaNaRiadok(p, modulId(kod), p.sekciaId, id, povodneKluce.get(id) ?? id, ktoId))
        .returning({ verziaRiadku: polozka.verziaRiadku })
      k.verzie[kluc] = r?.verziaRiadku ?? 1
      k.audit.push(auditZaznam(k, kluc, 'polozka', id, null, null, { ...p, modul: kod }))
      continue
    }
    const polia = zmenenePolia(stara.p, p, POLIA_POLOZKY)
    if (polia.length === 0 && stara.modul === kod) continue
    const r = riadokPolozky.get(id)
    if (!r) throw new SubeznaZmena(kluc)
    const novyRiadok = polozkaNaRiadok(p, modulId(kod), p.sekciaId, id, r.kluc, ktoId)
    const zmenene = await tx
      .update(polozka)
      .set({ ...vyber(novyRiadok, polia), ...(stara.modul !== kod ? { modulId: modulId(kod) } : {}), zmenilId: ktoId })
      .where(and(eq(polozka.id, id), eq(polozka.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: polozka.verziaRiadku })
    k.verzie[kluc] = overPocet(zmenene, kluc)
    if (stara.modul !== kod) k.audit.push(auditZaznam(k, kluc, 'polozka', id, 'modul', stara.modul, kod))
    for (const pole of polia) if (!bezViditelnejZmeny(stara.p, pole, p[pole])) k.audit.push(auditZaznam(k, kluc, 'polozka', id, pole, stara.p[pole], p[pole]))
  }
  // 4. zmazané položky (pred zmazaním sekcií)
  const zmazanePolozky = [...stare.polozky.keys()].filter((id) => !nove.polozky.has(id))
  for (const id of zmazanePolozky) {
    const kluc = klucPolozky(id)
    const r = riadokPolozky.get(id)
    const stara = stare.polozky.get(id)
    if (!r || !stara) throw new SubeznaZmena(kluc)
    const zmazane = await tx
      .delete(polozka)
      .where(and(eq(polozka.id, id), eq(polozka.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: polozka.verziaRiadku })
    overPocet(zmazane, kluc)
    k.verzie[kluc] = null
    k.audit.push(auditZaznam(k, kluc, 'polozka', id, null, { ...stara.p, modul: stara.modul, kluc: r.kluc }, null))
  }
  // 5. zmazané sekcie
  for (const [id, stara] of stare.sekcie) {
    if (nove.sekcie.has(id)) continue
    const kluc = klucSekcie(id)
    const r = riadokSekcie.get(id)
    if (!r) throw new SubeznaZmena(kluc)
    const zmazane = await tx
      .delete(sekcia)
      .where(and(eq(sekcia.id, id), eq(sekcia.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: sekcia.verziaRiadku })
    overPocet(zmazane, kluc)
    k.verzie[kluc] = null
    k.audit.push(auditZaznam(k, kluc, 'sekcia', id, null, { ...stara.s, modul: stara.modul, kluc: r.kluc }, null))
  }

  // 6. výmery
  for (const [kod, v] of nove.vymery) {
    const kluc = klucVymery(kod)
    const stara = stare.vymery.get(kod)
    if (!stara) {
      const [r] = await tx
        .insert(vymera)
        .values(vymeraNaRiadok(v, stav.verzia.id, crypto.randomUUID(), ktoId))
        .returning({ verziaRiadku: vymera.verziaRiadku })
      k.verzie[kluc] = r?.verziaRiadku ?? 1
      k.audit.push(auditZaznam(k, kluc, 'vymera', kod, null, null, v))
      continue
    }
    const polia = zmenenePolia(stara, v, POLIA_VYMERY)
    if (polia.length === 0) continue
    const r = riadokVymery.get(kod)
    if (!r) throw new SubeznaZmena(kluc)
    const novyRiadok = vymeraNaRiadok(v, stav.verzia.id, r.id, ktoId)
    const zmenene = await tx
      .update(vymera)
      .set({ ...vyber(novyRiadok, polia), zmenilId: ktoId })
      .where(and(eq(vymera.id, r.id), eq(vymera.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: vymera.verziaRiadku })
    k.verzie[kluc] = overPocet(zmenene, kluc)
    for (const pole of polia) k.audit.push(auditZaznam(k, kluc, 'vymera', kod, pole, stara[pole], v[pole]))
  }
  for (const [kod, stara] of stare.vymery) {
    if (nove.vymery.has(kod)) continue
    const kluc = klucVymery(kod)
    const r = riadokVymery.get(kod)
    if (!r) throw new SubeznaZmena(kluc)
    const zmazane = await tx
      .delete(vymera)
      .where(and(eq(vymera.id, r.id), eq(vymera.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: vymera.verziaRiadku })
    overPocet(zmazane, kluc)
    k.verzie[kluc] = null
    k.audit.push(auditZaznam(k, kluc, 'vymera', kod, null, stara, null))
  }

  // 7. miestnosti (nové pred zmenenými – kód je vo verzii jedinečný)
  for (const [kod, m] of nove.miestnosti) {
    const kluc = klucMiestnosti(kod)
    const stara = stare.miestnosti.get(kod)
    if (!stara) {
      const [r] = await tx
        .insert(miestnost)
        .values(miestnostNaRiadok(m, stav.verzia.id, crypto.randomUUID(), ktoId))
        .returning({ verziaRiadku: miestnost.verziaRiadku })
      k.verzie[kluc] = r?.verziaRiadku ?? 1
      k.audit.push(auditZaznam(k, kluc, 'miestnost', kod, null, null, m))
      continue
    }
    const polia = zmenenePolia(stara, m, POLIA_MIESTNOSTI)
    if (polia.length === 0) continue
    const r = riadokMiestnosti.get(kod)
    if (!r) throw new SubeznaZmena(kluc)
    const novyRiadok = miestnostNaRiadok(m, stav.verzia.id, r.id, ktoId)
    const zmenene = await tx
      .update(miestnost)
      .set({ ...vyber(novyRiadok, polia), zmenilId: ktoId })
      .where(and(eq(miestnost.id, r.id), eq(miestnost.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: miestnost.verziaRiadku })
    k.verzie[kluc] = overPocet(zmenene, kluc)
    for (const pole of polia) k.audit.push(auditZaznam(k, kluc, 'miestnost', kod, pole, stara[pole], m[pole]))
  }
  for (const [kod, stara] of stare.miestnosti) {
    if (nove.miestnosti.has(kod)) continue
    const kluc = klucMiestnosti(kod)
    const r = riadokMiestnosti.get(kod)
    if (!r) throw new SubeznaZmena(kluc)
    const zmazane = await tx
      .delete(miestnost)
      .where(and(eq(miestnost.id, r.id), eq(miestnost.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: miestnost.verziaRiadku })
    overPocet(zmazane, kluc)
    k.verzie[kluc] = null
    k.audit.push(auditZaznam(k, kluc, 'miestnost', kod, null, stara, null))
  }

  // 8. moduly (iba úpravy – moduly operácie nepridávajú ani nemažú)
  for (const [kod, m] of nove.moduly) {
    const stary = stare.moduly.get(kod)
    const kluc = klucModulu(kod)
    if (!stary) throw new ChybaPrevodu(`Modul ${kod} sa operáciou pridať nedá.`)
    const polia = zmenenePolia(stary, m, POLIA_MODULU)
    if (polia.length === 0) continue
    const r = riadokModulu.get(kod)
    if (!r) throw new SubeznaZmena(kluc)
    const novyRiadok = modulNaRiadok(m, stav.verzia.id, r.id, ktoId)
    const stlpce = polia.filter((p) => p !== 'konfig')
    const zmenene = await tx
      .update(modul)
      .set({ ...vyber(novyRiadok, stlpce), ...(polia.includes('konfig') ? konfigNaStlpce(m.konfig) : {}), zmenilId: ktoId })
      .where(and(eq(modul.id, r.id), eq(modul.verziaRiadku, r.verziaRiadku)))
      .returning({ verziaRiadku: modul.verziaRiadku })
    k.verzie[kluc] = overPocet(zmenene, kluc)
    for (const pole of stlpce) k.audit.push(auditZaznam(k, kluc, 'modul', kod, pole, stary[pole], m[pole]))
    if (polia.includes('konfig')) k.audit.push(...auditKonfigu(k, kluc, kod, stary.konfig, m.konfig))
  }
  for (const kod of stare.moduly.keys()) {
    if (!nove.moduly.has(kod)) throw new ChybaPrevodu(`Modul ${kod} sa operáciou odstrániť nedá.`)
  }

  // 9. hlavička rozpočtu (DPH, prenesenie daňovej povinnosti) = riadok verzie
  const poliaRozpoctu = zmenenePolia(stav.rozpocet, novyRozpocet, POLIA_ROZPOCTU)
  if (poliaRozpoctu.length > 0) {
    const zmenene = await tx
      .update(verziaRozpoctu)
      .set({
        ...(poliaRozpoctu.includes('sadzbaDph') ? { sadzbaDph: doStlpca(novyRozpocet.sadzbaDph, 'sadzbaDph', 'Rozpočet') } : {}),
        ...(poliaRozpoctu.includes('prenesenieDanovejPovinnosti')
          ? { prenesenieDanovejPovinnosti: novyRozpocet.prenesenieDanovejPovinnosti }
          : {}),
        zmenilId: ktoId,
      })
      .where(and(eq(verziaRozpoctu.id, stav.verzia.id), eq(verziaRozpoctu.verziaRiadku, stav.verzia.verziaRiadku)))
      .returning({ verziaRiadku: verziaRozpoctu.verziaRiadku })
    k.verzie[KLUC_ROZPOCTU] = overPocet(zmenene, KLUC_ROZPOCTU)
    for (const pole of poliaRozpoctu) {
      k.audit.push(auditZaznam(k, KLUC_ROZPOCTU, 'verzia', stav.verzia.id, pole, stav.rozpocet[pole], novyRozpocet[pole]))
    }
  }
}

/**
 * Odkazy na cenník, ktoré dávka zapisuje (nová položka alebo zmenený `katalogPolozkaId`), musia existovať – inak by
 * zápis zlyhal na cudzom kľúči. Vráti hlášku o prvom chýbajúcom, inak null.
 */
async function chybajuciCennik(tx: DbAleboTransakcia, stare: Entity, nove: Entity): Promise<string | null> {
  const ids = new Set<string>()
  for (const [id, { p }] of nove.polozky) {
    if (p.katalogPolozkaId !== null && stare.polozky.get(id)?.p.katalogPolozkaId !== p.katalogPolozkaId) ids.add(p.katalogPolozkaId)
  }
  if (ids.size === 0) return null
  const existuju = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(inArray(katalogPolozka.id, [...ids]))
  const najdene = new Set(existuju.map((r) => r.id))
  const chyba = [...ids].find((id) => !najdene.has(id))
  return chyba ? `Položka cenníka „${chyba}“ neexistuje – načítajte cenník znova.` : null
}

/** Typy operácií podľa entity (do AuditLogu, napr. „polozka.uprav“ alebo „polozka.pridaj, polozka.uprav“). */
function operaciePodlaEntity(davka: Davka): Map<KlucEntity, string> {
  const mapa = new Map<KlucEntity, string[]>()
  for (const op of davka.operacie) {
    const k = klucOperacie(op)
    const typy = mapa.get(k) ?? []
    if (!typy.includes(op.typ)) typy.push(op.typ)
    mapa.set(k, typy)
  }
  return new Map([...mapa].map(([k, t]) => [k, t.join(', ')]))
}

/**
 * Uloží dávku (už overenú `davkaSchema`) za používateľa `ktoId` (právo upravovať overil volajúci).
 * Výnimka = prechodná chyba (spojenie, uviaznutie) – klient dávku zopakuje s rovnakým id.
 */
export async function ulozDavkuDb(databaza: Databaza, davka: Davka, ktoId: string): Promise<VysledokUlozenia> {
  if (!jeUuid(davka.id)) return neplatne('Id dávky musí byť UUID.')
  if (!jeUuid(davka.verziaRozpoctuId)) return neplatne('Verzia rozpočtu neexistuje.')
  const verziaId = davka.verziaRozpoctuId.toLowerCase()
  const davkaId = davka.id.toLowerCase()
  try {
    return await databaza.transaction(async (tx) => {
      const [zamknuta] = await tx
        .select({
          id: verziaRozpoctu.id,
          uzamknutaKedy: verziaRozpoctu.uzamknutaKedy,
          zakazkaId: verziaRozpoctu.zakazkaId,
          cislo: verziaRozpoctu.cislo,
        })
        .from(verziaRozpoctu)
        .where(eq(verziaRozpoctu.id, verziaId))
        .for('update')
      if (!zamknuta) return neplatne('Verzia rozpočtu neexistuje.')

      // idempotencia (aj keď verziu medzitým niekto odoslal)
      const [skor] = await tx.select().from(ulozenaDavka).where(eq(ulozenaDavka.id, davkaId))
      if (skor) {
        if (skor.verziaId !== verziaId) return neplatne('Dávka s týmto id už patrí inej verzii rozpočtu.')
        return skor.vysledok as VysledokUlozenia
      }
      if (zamknuta.uzamknutaKedy) {
        return {
          ok: false,
          dovod: 'zamknute',
          sprava: 'Verzia rozpočtu je odoslaná (uzamknutá) a nedá sa meniť. Na ďalšie zmeny vytvorte novú verziu.',
        }
      }
      const [novsia] = await tx
        .select({ id: verziaRozpoctu.id })
        .from(verziaRozpoctu)
        .where(and(eq(verziaRozpoctu.zakazkaId, zamknuta.zakazkaId), sql`${verziaRozpoctu.cislo} > ${zamknuta.cislo}`))
        .limit(1)
      if (novsia) {
        return {
          ok: false,
          dovod: 'zamknute',
          sprava: 'Toto je staršia verzia rozpočtu – je iba na prezretie. Zmeny robte v poslednej verzii.',
        }
      }

      const stav = (await nacitajVerziuVTransakcii(tx, verziaId)) as NacitanaVerzia
      const dotknute = dotknuteEntity(davka.operacie)
      for (const kluc of dotknute) {
        if (!Object.hasOwn(davka.ocakavaneVerzie, kluc)) return neplatne(`Dávka neobsahuje očakávanú verziu entity „${kluc}“.`)
      }
      for (const [kluc, ocakavana] of Object.entries(davka.ocakavaneVerzie)) {
        const aktualna = stav.verzieRiadkov[kluc] ?? null
        if (aktualna !== ocakavana) return konflikt(tx, stav, kluc)
      }

      const aplikovane = aplikujDavku(stav.rozpocet, davka.operacie)
      if (!aplikovane.ok) return neplatne(aplikovane.chyba.sprava)

      // strážca dynamického konfigurátora (§5.3): generované riadky presne podľa generátora, povolené prechody revízie;
      // definície všetkých modulov s voľbami (aj zdroja závislého modulu – docs/KONFIGURATOR-MATERIAL.md §5.2)
      const potrebne = potrebneNaOverenie(stav.rozpocet, aplikovane.rozpocet)
      if (potrebne.kontrola) {
        const definicie = await nacitajDefinicie(tx, potrebne.definicie)
        const aktivne = await aktivneDefinicieDb(tx, potrebne.aktivneModuly)
        const odmietnutie = chybaStrazcu(stav.rozpocet, aplikovane.rozpocet, definicie, aktivne)
        // zmena zdroja bez zosúladeného závislého modulu (súbeh alebo zabudnutá cesta) = konflikt modulu (§5.3)
        if (odmietnutie?.zavisla) return konflikt(tx, stav, klucModulu(odmietnutie.modul))
        if (odmietnutie) return neplatne(odmietnutie.sprava)
      }
      const stareEntity = entity(stav.rozpocet)
      const noveEntity = entity(aplikovane.rozpocet)
      const bezCennika = await chybajuciCennik(tx, stareEntity, noveEntity)
      if (bezCennika) return neplatne(bezCennika)

      // AI návrh tejto verzie: dávka musí niesť presne jeho operácie a návrh musí čakať; v tej istej
      // transakcii sa označí ako prijatý (kto, kedy). Iné navrhId (napr. bez záznamu) sa uloží iba pri dávke.
      let aiNavrhId: string | null = null
      if (davka.navrhId && jeUuid(davka.navrhId)) {
        const [n] = await tx
          .select({ id: aiNavrh.id, stav: aiNavrh.stav, operacie: aiNavrh.operacie })
          .from(aiNavrh)
          .where(and(eq(aiNavrh.id, davka.navrhId.toLowerCase()), eq(aiNavrh.verziaId, verziaId)))
          .for('update')
        if (n) {
          if (davka.zdroj !== 'ai') return neplatne('Dávka s AI návrhom musí mať zdroj „ai“.')
          if (n.stav !== 'caka') return neplatne(n.stav === 'prijaty' ? 'Návrh už bol prijatý.' : 'Návrh bol zamietnutý.')
          if (kanonickyJson(normalizovane(n.operacie)) !== kanonickyJson(normalizovane(davka.operacie))) {
            return neplatne('Operácie dávky sa nezhodujú s AI návrhom – vyžiadajte si návrh znova.')
          }
          aiNavrhId = n.id
          await tx.update(aiNavrh).set({ stav: 'prijaty', rozhodolId: ktoId, rozhodnute: new Date() }).where(eq(aiNavrh.id, n.id))
        }
      }

      const k: Kontext = {
        tx,
        stav,
        davka: { ...davka, id: davkaId },
        ktoId,
        aiNavrhId,
        operacieEntity: operaciePodlaEntity(davka),
        audit: [],
        verzie: {},
      }
      await zapisZmeny(k, stareEntity, noveEntity, aplikovane.rozpocet)

      // dotknuté entity bez skutočnej zmeny ostávajú na svojej verzii
      for (const kluc of dotknute) {
        if (!Object.hasOwn(k.verzie, kluc)) k.verzie[kluc] = stav.verzieRiadkov[kluc] ?? null
      }
      await zapisAudit(tx, k.audit)
      const vysledok: VysledokUlozenia = { ok: true, verzie: k.verzie }
      await tx.insert(ulozenaDavka).values({
        id: davkaId,
        verziaId,
        ktoId,
        zdroj: davka.zdroj,
        spatZnova: davka.spatZnova,
        navrhId: davka.navrhId,
        pocetOperacii: davka.operacie.length,
        vysledok,
      })
      return vysledok
    })
  } catch (e) {
    if (e instanceof SubeznaZmena) {
      // nemalo by nastať (verzia je zamknutá for update), ale ak áno: aktuálny stav z novej transakcie
      return databaza.transaction(async (tx) => {
        const stav = await nacitajVerziuVTransakcii(tx, verziaId)
        if (!stav) return neplatne('Verzia rozpočtu neexistuje.')
        return konflikt(tx, stav, e.kluc)
      })
    }
    if (e instanceof ChybaPrevodu) return neplatne(e.message)
    throw e
  }
}
