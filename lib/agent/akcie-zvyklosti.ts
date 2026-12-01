'use server'

/**
 * Server actions Správy → Agent (docs/AGENT.md §6): Zvyklosti (stav, Prepočítať, Prijať, Upraviť a prijať, Zamietnuť,
 * Vrátiť rozhodnutie, prepínač pravidla „zvyčajne aj“), podklady editora skriptov a štatistika úloh mesiaca pre
 * AI a kredit. Iba Admin. Vstupy overí Zod, odpoveď je `Odpoved<…>` (lib/data/odpovede) so slovenskou hláškou.
 */
import type { PrihlasenyPouzivatel } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { chyba, jeVynimkaNext, odpovedZChyby, type Odpoved } from '@/lib/data/odpovede'
import { ChybaDat } from '@/lib/data/jadro/zakazky'
import { obnovStranky, pouzivatelAkcie } from '@/lib/data/spolocne'
import { zoznamSkriptovDb } from '@/lib/data/agent/skripty'
import { statistikaAgentaDb, type StatistikaAgenta } from '@/lib/data/agent/ulohy'
import {
  navrhNaUpravuDb,
  nastavPravidloDb,
  pocetCakajucichNavrhovDb,
  podkladyEditoraDb,
  polozkyKonfiguratorovDb,
  prepocitajZvyklostiDb,
  prijmiNavrhDb,
  stavZvyklostiDb,
  veciKonfiguratorovDb,
  vratRozhodnutieDb,
  zamietniNavrhDb,
  type PodkladyEditora,
  type StavZvyklosti,
  type VysledokPrepoctu,
  type VysledokPrijatia,
} from '@/lib/data/agent/zvyklosti'
import { z } from '@/lib/zod'
import type { KrokSkriptu, VstupSkriptu } from './kroky'

const IBA_ADMIN = chyba('pristup', 'Nemáte oprávnenie. Agenta v Správe spravuje iba správca.')
const ID = z.uuid()
const NEEXISTUJE = chyba('neexistuje', 'Návrh už neexistuje – načítajte stránku znova.')

/** Iba Admin; výnimky → slovenská hláška (ChybaDat s dôvodom, inak všeobecná). `obnovit` = po zápise obnoviť stránky. */
async function admin<T extends object>(kde: string, akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>, obnovit = false): Promise<Odpoved<T>> {
  // prihlásenie skončilo → veta „Prihlásenie skončilo – prihláste sa znova.“ (nepresmeruje – kolo k24 a-A3)
  const p = await pouzivatelAkcie()
  if ('ok' in p) return p
  if (p.rola !== 'admin') return IBA_ADMIN
  try {
    const v = await akcia(p)
    if (v.ok && obnovit) obnovStranky()
    return v
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    if (e instanceof ChybaDat) return chyba(e.dovod, e.message, e.detail)
    return odpovedZChyby(e, kde)
  }
}

const CITANIE = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const
const kontext = (p: PrihlasenyPouzivatel, operacia: string) => ({ ktoId: p.id, zdroj: 'rucne' as const, operacia })

// ---------------------------------------------------------------------------------------------------------------
// Zvyklosti
// ---------------------------------------------------------------------------------------------------------------

/** Stav Zvyklostí: čakajúce návrhy s dôkazom, prijaté pravidlá „zvyčajne aj“, počet ponúk a posledný prepočet. */
export async function zvyklosti(): Promise<Odpoved<{ stav: StavZvyklosti }>> {
  return admin('zvyklosti', async () => ({ ok: true, stav: await db().transaction((tx) => stavZvyklostiDb(tx), CITANIE) }))
}

/** „Prepočítať“ – rozbor odoslaných ponúk bez AI; vráti nový stav a čo pribudlo. */
export async function prepocitajZvyklosti(): Promise<Odpoved<{ stav: StavZvyklosti; prepocet: VysledokPrepoctu }>> {
  return admin(
    'prepocitajZvyklosti',
    async () => {
      const prepocet = await db().transaction((tx) => prepocitajZvyklostiDb(tx))
      return { ok: true, prepocet, stav: await db().transaction((tx) => stavZvyklostiDb(tx), CITANIE) }
    },
    true,
  )
}

/**
 * Prijme návrh: skript (aj z opakovaného príkazu) → Skripty, zvyčajne aj → pravidlo, prirážka a texty → predvolená
 * hodnota konfigurátora. `upraveny` = „Upraviť a prijať“ – skript z editora (názov, popis, frázy, kroky).
 */
export async function prijmiNavrh(id: string, upraveny?: VstupSkriptu): Promise<Odpoved<{ vysledok: VysledokPrijatia; stav: StavZvyklosti }>> {
  return admin(
    'prijmiNavrh',
    async (p) => {
      if (!ID.safeParse(id).success) return NEEXISTUJE
      const vysledok = await db().transaction((tx) => prijmiNavrhDb(tx, id, kontext(p, 'agent_navrh.prijmi'), upraveny))
      return { ok: true, vysledok, stav: await db().transaction((tx) => stavZvyklostiDb(tx), CITANIE) }
    },
    true,
  )
}

/** Zamietne návrh – po „Prepočítať“ sa nevráti. */
export async function zamietniNavrh(id: string): Promise<Odpoved<{ stav: StavZvyklosti }>> {
  return admin(
    'zamietniNavrh',
    async (p) => {
      if (!ID.safeParse(id).success) return NEEXISTUJE
      await db().transaction((tx) => zamietniNavrhDb(tx, id, p.id))
      return { ok: true, stav: await db().transaction((tx) => stavZvyklostiDb(tx), CITANIE) }
    },
    true,
  )
}

/** „Vrátiť“ po Prijať / Zamietnuť: návrh znova čaká, čo prijatím vzniklo, sa vráti. */
export async function vratRozhodnutie(id: string): Promise<Odpoved<{ stav: StavZvyklosti }>> {
  return admin(
    'vratRozhodnutie',
    async (p) => {
      if (!ID.safeParse(id).success) return NEEXISTUJE
      await db().transaction((tx) => vratRozhodnutieDb(tx, id, kontext(p, 'agent_navrh.vrat')))
      return { ok: true, stav: await db().transaction((tx) => stavZvyklostiDb(tx), CITANIE) }
    },
    true,
  )
}

/** Prepínač prijatého pravidla „zvyčajne aj“ (Skladanie ho vyhodnocuje iba aktívne). */
export async function nastavPravidlo(id: string, aktivne: boolean, ocakavanaVerzia?: number): Promise<Odpoved<{ stav: StavZvyklosti }>> {
  return admin(
    'nastavPravidlo',
    async (p) => {
      if (!ID.safeParse(id).success || typeof aktivne !== 'boolean') return chyba('neexistuje', 'Pravidlo už neexistuje – načítajte stránku znova.')
      if (ocakavanaVerzia !== undefined && !(Number.isInteger(ocakavanaVerzia) && ocakavanaVerzia > 0)) return chyba('neplatne', 'Neplatná verzia záznamu. Načítajte stránku znova.')
      await db().transaction((tx) => nastavPravidloDb(tx, id, aktivne, kontext(p, 'agent_pravidlo.uprav'), ocakavanaVerzia))
      return { ok: true, stav: await db().transaction((tx) => stavZvyklostiDb(tx), CITANIE) }
    },
    true,
  )
}

/** Počet čakajúcich návrhov (štítok záložky Zvyklosti). */
export async function pocetNavrhovZvyklosti(): Promise<Odpoved<{ pocet: number }>> {
  return admin('pocetNavrhovZvyklosti', async () => ({ ok: true, pocet: await pocetCakajucichNavrhovDb(db()) }))
}

// ---------------------------------------------------------------------------------------------------------------
// Skripty – podklady editora a „Upraviť a prijať“
// ---------------------------------------------------------------------------------------------------------------

/** Podklady editora skriptov: konfigurátory (rýchle štarty, dlaždice), bežné výmery, položky z krokov `kroky`. */
export async function podkladyEditoraSkriptov(kroky: KrokSkriptu[][] = []): Promise<Odpoved<{ podklady: PodkladyEditora }>> {
  return admin('podkladyEditoraSkriptov', async () => {
    const vlastne = Array.isArray(kroky) ? kroky.filter(Array.isArray).slice(0, 200) : []
    return db().transaction(async (tx) => {
      const vsetky = vlastne.length > 0 ? vlastne : (await zoznamSkriptovDb(tx)).flatMap((s) => (s.kroky ? [s.kroky] : []))
      return { ok: true as const, podklady: await podkladyEditoraDb(tx, vsetky) }
    }, CITANIE)
  })
}

/**
 * Veci a položky (materiál, výrobky) aktívnych definícií po konfigurátoroch (kód → id dlaždíc) – vety krokov skriptov
 * v Histórii zmien ako panel Agent a editor skriptu (veci fáza C k20, položky fáza C k21).
 */
export async function veciKonfiguratorov(): Promise<Odpoved<{ veci: Record<string, string[]>; polozky: Record<string, string[]> }>> {
  return admin('veciKonfiguratorov', async () =>
    db().transaction(async (tx) => ({ ok: true as const, veci: await veciKonfiguratorovDb(tx), polozky: await polozkyKonfiguratorovDb(tx) }), CITANIE),
  )
}

/** Návrh skriptu z čakajúceho návrhu na „Upraviť a prijať“ (editor s predvyplnenými krokmi); rozhodnutý → neexistuje. */
export async function navrhNaUpravu(id: string): Promise<Odpoved<{ navrh: NonNullable<Awaited<ReturnType<typeof navrhNaUpravuDb>>> }>> {
  return admin('navrhNaUpravu', async () => {
    if (!ID.safeParse(id).success) return NEEXISTUJE
    const navrh = await db().transaction((tx) => navrhNaUpravuDb(tx, id), CITANIE)
    return navrh ? { ok: true, navrh } : chyba('neexistuje', 'Návrh už nečaká na rozhodnutie – možno ho medzitým niekto prijal alebo zamietol.')
  })
}

// ---------------------------------------------------------------------------------------------------------------
// AI a kredit
// ---------------------------------------------------------------------------------------------------------------

/** „Tento mesiac: 41 úloh bez AI (skripty a pravidlá), 6 s AI.“ */
export async function statistikaAgenta(): Promise<Odpoved<{ statistika: StatistikaAgenta }>> {
  return admin('statistikaAgenta', async () => ({ ok: true, statistika: await statistikaAgentaDb(db()) }))
}
