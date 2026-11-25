/**
 * Skripty firmy v databáze (`agent_skript`, docs/AGENT.md §2): zoznam s počtom použití (z `agent_uloha`), detail,
 * založenie, úprava, zmazanie a kópia. Bez kontroly oprávnení (lib/agent/akcie.ts). AuditLog: entita `agent_skript` –
 * založenie a zmazanie `pole = null` s celým skriptom, inak jeden záznam na pole (kroky celým zoznamom).
 */
import { and, asc, count, eq, inArray, max, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { agentSkript, agentUloha } from '@/lib/db/schema'
import type { Zmenene } from '@/lib/sprava/typy'
import { citajKroky, type KrokSkriptu, type PovodSkriptu } from '@/lib/agent/kroky'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { ChybaDat } from '../jadro/zakazky'
import type { KontextZapisu } from '../sprava/cennik'
import { menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from '../sprava/spolocne'

type Riadok = typeof agentSkript.$inferSelect

/** Skript na obrazovke (panel, Správa). */
export type Skript = {
  id: string
  nazov: string
  popis: string
  frazy: string[]
  /** null = dokument krokov neprešiel schémou (skript sa nespustí, Správa ho ukáže na opravu) */
  kroky: KrokSkriptu[] | null
  aktivny: boolean
  povod: PovodSkriptu
  /** koľkokrát bol spustený (úlohy agenta s výsledkom hotovo) a kedy naposledy (ISO) */
  pouzity: number
  naposledy: string | null
  verziaRiadku: number
  zmenene: Zmenene
}

/** Vstup zápisu skriptu (už overený `novySkriptSchema`). */
export type ZapisSkriptu = { nazov: string; popis: string; frazy: string[]; kroky: KrokSkriptu[]; povod: PovodSkriptu; aktivny?: boolean }
export type ZmenySkriptu = Partial<{ nazov: string; popis: string; frazy: string[]; kroky: KrokSkriptu[]; aktivny: boolean }>

const NEEXISTUJE = 'Skript neexistuje – načítajte stránku znova.'
const ENTITA = 'agent_skript'

async function pouzitie(tx: DbAleboTransakcia, ids: readonly string[]): Promise<Map<string, { pocet: number; naposledy: Date | null }>> {
  if (ids.length === 0) return new Map()
  const riadky = await tx
    .select({ id: agentUloha.skriptId, pocet: count(), naposledy: max(agentUloha.kedy) })
    .from(agentUloha)
    .where(and(inArray(agentUloha.skriptId, [...ids]), eq(agentUloha.druh, 'skript'), eq(agentUloha.vysledok, 'hotovo')))
    .groupBy(agentUloha.skriptId)
  return new Map(riadky.map((r) => [r.id as string, { pocet: Number(r.pocet), naposledy: r.naposledy }]))
}

async function zRiadkov(tx: DbAleboTransakcia, riadky: readonly Riadok[]): Promise<Skript[]> {
  const [p, mena] = await Promise.all([pouzitie(tx, riadky.map((r) => r.id)), menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))])
  return riadky.map((r) => {
    const u = p.get(r.id)
    return {
      id: r.id,
      nazov: r.nazov,
      popis: r.popis,
      frazy: [...r.frazy],
      kroky: citajKroky(r.kroky),
      aktivny: r.aktivny,
      povod: r.povod as PovodSkriptu,
      pouzity: u?.pocet ?? 0,
      naposledy: u?.naposledy?.toISOString() ?? null,
      verziaRiadku: r.verziaRiadku,
      zmenene: zmenene(r, mena),
    }
  })
}

/** Skripty podľa názvu (slovenské poradie); `ibaAktivne` = panel agenta a Nová zákazka. */
export async function zoznamSkriptovDb(tx: DbAleboTransakcia, moznosti: { ibaAktivne?: boolean } = {}): Promise<Skript[]> {
  const riadky = await tx
    .select()
    .from(agentSkript)
    .where(moznosti.ibaAktivne ? eq(agentSkript.aktivny, true) : undefined)
    .orderBy(sql`${agentSkript.nazov} collate "sk-x-icu"`, asc(agentSkript.id))
  return zRiadkov(tx, riadky)
}

export async function detailSkriptuDb(tx: DbAleboTransakcia, id: string): Promise<Skript | null> {
  const riadky = await tx.select().from(agentSkript).where(eq(agentSkript.id, id))
  return (await zRiadkov(tx, riadky))[0] ?? null
}

/** Názov skriptu je jedinečný bez ohľadu na veľkosť písmen. */
async function overNazov(tx: DbAleboTransakcia, nazov: string, okrem?: string): Promise<void> {
  const [r] = await tx
    .select({ id: agentSkript.id })
    .from(agentSkript)
    .where(and(sql`lower(${agentSkript.nazov}) = lower(${nazov})`, okrem ? sql`${agentSkript.id} <> ${okrem}` : undefined))
    .limit(1)
  if (r) throw new ChybaDat('neplatne', `Skript „${nazov}“ už existuje – zvoľte iný názov.`, { pole: 'nazov' })
}

/** Voľný názov: `zaklad`, inak „zaklad 2“, „zaklad 3“ … (najviac 120 znakov). */
export async function volnyNazovSkriptuDb(tx: DbAleboTransakcia, zaklad: string): Promise<string> {
  const existujuce = new Set((await tx.select({ n: agentSkript.nazov }).from(agentSkript)).map((r) => r.n.toLowerCase()))
  const z = zaklad.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Skript'
  if (!existujuce.has(z.toLowerCase())) return z
  for (let i = 2; ; i++) {
    const pripona = ` ${i}`
    const kandidat = `${z.slice(0, 120 - pripona.length).trimEnd()}${pripona}`
    if (!existujuce.has(kandidat.toLowerCase())) return kandidat
  }
}

const doAuditu = (s: Pick<ZapisSkriptu, 'nazov' | 'popis' | 'frazy' | 'kroky' | 'povod'> & { aktivny: boolean }) => ({
  nazov: s.nazov,
  popis: s.popis,
  frazy: s.frazy,
  kroky: s.kroky,
  povod: s.povod,
  aktivny: s.aktivny,
})

/** Založí skript; vráti id. Rovnaký názov → chyba `neplatne` pri poli `nazov`. */
export async function zalozSkriptDb(tx: DbAleboTransakcia, v: ZapisSkriptu, k: KontextZapisu): Promise<string> {
  await overNazov(tx, v.nazov)
  const aktivny = v.aktivny ?? true
  const [r] = await tx
    .insert(agentSkript)
    .values({ nazov: v.nazov, popis: v.popis, frazy: v.frazy, kroky: v.kroky, povod: v.povod, aktivny, vytvorilId: k.ktoId, zmenilId: k.ktoId })
    .returning({ id: agentSkript.id })
  const id = r!.id
  await zapisAudit(tx, [zaznamSpravy(k, ENTITA, id, null, null, doAuditu({ ...v, aktivny }))])
  return id
}

/** Úprava skriptu (iba zmenené polia); `ocakavanaVerzia` = verzia riadku, ktorú admin videl. */
export async function upravSkriptDb(tx: DbAleboTransakcia, id: string, zmeny: ZmenySkriptu, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(agentSkript).where(eq(agentSkript.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', NEEXISTUJE)
  await overVerziu(tx, r, ocakavanaVerzia, `Skript „${r.nazov}“`)
  const nove: Partial<Pick<Riadok, 'nazov' | 'popis' | 'frazy' | 'kroky' | 'aktivny'>> = {}
  const audit: ZaznamAuditu[] = []
  if (zmeny.nazov !== undefined && zmeny.nazov !== r.nazov) {
    if (zmeny.nazov.toLowerCase() !== r.nazov.toLowerCase()) await overNazov(tx, zmeny.nazov, id)
    nove.nazov = zmeny.nazov
    audit.push(zaznamSpravy(k, ENTITA, id, 'nazov', r.nazov, zmeny.nazov))
  }
  for (const pole of ['popis', 'frazy', 'kroky', 'aktivny'] as const) {
    const h = zmeny[pole]
    if (h === undefined || rovnakeHodnoty(h, r[pole])) continue
    ;(nove as Record<string, unknown>)[pole] = h
    audit.push(zaznamSpravy(k, ENTITA, id, pole, r[pole], h))
  }
  if (audit.length === 0) return
  await tx.update(agentSkript).set({ ...nove, zmenilId: k.ktoId }).where(eq(agentSkript.id, id))
  await zapisAudit(tx, audit)
}

/** Zmaže skript (úlohy si nechajú záznam bez odkazu). */
export async function zmazSkriptDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const [r] = await tx.select().from(agentSkript).where(eq(agentSkript.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', NEEXISTUJE)
  await overVerziu(tx, r, ocakavanaVerzia, `Skript „${r.nazov}“`)
  await tx.delete(agentSkript).where(eq(agentSkript.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, ENTITA, id, null, doAuditu({ ...r, kroky: (r.kroky ?? []) as KrokSkriptu[], povod: r.povod as PovodSkriptu }), null)])
}

/**
 * Kópia „… (kópia)“ s rovnakými krokmi, popisom a aktivitou, ale **bez spúšťacích fráz** – rovnaká fráza by spúšťala dva
 * skripty naraz (panel by sa pri nej pýtal, ktorý); frázy kópie si Admin doplní sám. Vráti id kópie.
 */
export async function duplikujSkriptDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<string> {
  const [r] = await tx.select().from(agentSkript).where(eq(agentSkript.id, id))
  if (!r) throw new ChybaDat('neexistuje', NEEXISTUJE)
  const existujuce = new Set((await tx.select({ n: agentSkript.nazov }).from(agentSkript)).map((x) => x.n.toLowerCase()))
  let nazov = ''
  for (let i = 1; ; i++) {
    const pripona = i === 1 ? ' (kópia)' : ` (kópia ${i})`
    nazov = `${r.nazov.slice(0, 120 - pripona.length).trimEnd()}${pripona}`
    if (!existujuce.has(nazov.toLowerCase())) break
  }
  return zalozSkriptDb(
    tx,
    { nazov, popis: r.popis, frazy: [], kroky: (r.kroky ?? []) as KrokSkriptu[], povod: r.povod as PovodSkriptu, aktivny: r.aktivny },
    { ...k, operacia: 'agent_skript.kopia' },
  )
}
