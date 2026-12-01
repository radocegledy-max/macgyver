'use server'

/**
 * Server actions agenta (docs/AGENT.md §6): stav panela, spustenie skriptu nad uloženým stavom aktívnej zákazky,
 * zápis úloh, „Uložiť zákazku ako skript“, uloženie skriptu, hľadanie zákazky („otvor …“) a Správa → Agent → Skripty.
 * Vstupy overí Zod, odpoveď je `Odpoved<…>` (lib/data/odpovede) so slovenskou hláškou – nikdy vnútorné detaily.
 *
 * Oprávnenia: skripty spúšťa a zo zákazky ukladá Admin a Rozpočtár (Čitateľ skripty nevidí); upravuje, maže
 * a zakladá ich v Správe iba Admin. Úlohy zapisuje každý prihlásený (aj Čitateľ – prechody a hľadanie).
 */
import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, isNull, ne } from 'drizzle-orm'
import { z } from '@/lib/zod'
import { smieUpravovat, type PrihlasenyPouzivatel } from '@/lib/auth/straz'
import type { Rola } from '@/lib/auth/role'
import { db } from '@/lib/db/klient'
import { agentNavrh, zakazka } from '@/lib/db/schema'
import { chyba, jeVynimkaNext, odpovedZChyby, type ChybaOdpovede, type Odpoved } from '@/lib/data/odpovede'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { minimalnaPrirazkaDb } from '@/lib/data/jadro/nastavenia'
import { ChybaDat, VZOR_ZAKAZKA_ID } from '@/lib/data/jadro/zakazky'
import { nastavAktivnu, obnovStranky, pouzivatelAkcie } from '@/lib/data/spolocne'
import { detailSkriptuDb, duplikujSkriptDb, upravSkriptDb, volnyNazovSkriptuDb, zalozSkriptDb, zmazSkriptDb, zoznamSkriptovDb, type Skript } from '@/lib/data/agent/skripty'
import { cennikKonfiguratoraDb, kontextSpusteniaDb } from '@/lib/data/agent/spustenie'
import { oznacUlohuDb, zapisUlohuDb } from '@/lib/data/agent/ulohy'
import { predvoleneKonfiguratorovDb } from '@/lib/data/agent/predvolene'
import { zalozZakazkuSoSkriptomDb } from '@/lib/data/agent/nova-zakazka'
import { pravidlaZvycajneDb } from '@/lib/data/agent/pravidla'
import type { PravidloZvycajne } from './zvycajne'
import { novaZakazkaSchema, prvaChyba, type VstupNovejZakazky } from '@/lib/data/import'
import { sablonaMiestnostiDb } from '@/lib/data/jadro/definicie'
import { ChybaZosuladenia } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { rozdielDavky, type Operacia } from '@/lib/operacie'
import { MODULY } from '@/lib/moduly'
import { frazySkriptuSchema, krokySkriptuSchema, modulySkriptu, nazovSkriptuSchema, novySkriptSchema, popisSkriptuSchema, type KrokSkriptu, type PovodSkriptu, type VstupSkriptu } from './kroky'
import { skriptyCiastocne, skriptyPrikazu } from './prikaz'
import { normalizujText, zhodyZakaziek } from './slova'
import { ChybaSkriptu, spustiSkript } from './spustenie'
import { vetyVysledku, type VetyVysledku } from './texty'
import { skriptZoZakazky, type NavrhSkriptuZoZakazky } from './zo-zakazky'

// ---------------------------------------------------------------------------------------------------------------
// Oprávnenia
// ---------------------------------------------------------------------------------------------------------------

const SPUSTAJU: readonly Rola[] = ['admin', 'rozpoctar']
const BEZ_SKRIPTOV = chyba('pristup', 'Máte prístup len na čítanie – skripty spúšťa a ukladá správca a rozpočtár.')
const IBA_ADMIN = chyba('pristup', 'Nemáte oprávnenie. Skripty v Správe upravuje iba správca.')
const SKRIPT_NEEXISTUJE = chyba('neexistuje', 'Skript neexistuje – načítajte stránku znova.')
const BEZ_ZAKAZKY = chyba('neexistuje', 'Najprv otvorte zákazku – skript pracuje v otvorenej zákazke.')
const ID = z.uuid()

async function sPravom<T extends object>(
  kde: string,
  roly: readonly Rola[],
  bezPrava: ChybaOdpovede,
  akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  obnovit = false,
): Promise<Odpoved<T>> {
  // prihlásenie skončilo → veta „Prihlásenie skončilo – prihláste sa znova.“ (nepresmeruje – kolo k24 a-A3)
  const p = await pouzivatelAkcie()
  if ('ok' in p) return p
  if (!roly.includes(p.rola)) return bezPrava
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

const nazovModulu = (r: { moduly: readonly { kod: string; nazov: string }[] } | null) => (kod: string) =>
  r?.moduly.find((m) => m.kod === kod)?.nazov ?? MODULY.find((m) => m.kod === kod)?.nazov ?? kod

// ---------------------------------------------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------------------------------------------

/** Skript v paneli agenta (čip, rozpoznanie príkazu, Nová zákazka). */
export type SkriptPanela = { id: string; nazov: string; popis: string; frazy: string[]; moduly: string[]; pouzity: number }

export type StavAgenta = {
  rola: Rola
  /** spúšťať skripty a meniť zákazku príkazom smie Admin a Rozpočtár */
  spusta: boolean
  /** aktívne skripty s platnými krokmi (Čitateľ prázdne) – najpoužívanejšie prvé */
  skripty: SkriptPanela[]
  /** vypnuté skripty firmy (kolo k20, C5 – pravdivá veta, keď aktívne nie sú; Čitateľ 0) */
  vypnuteSkripty: number
  /** čakajúce návrhy zo zvyklostí (iba Admin, inak 0) */
  navrhyZvyklosti: number
  /** názvy šablón miestností zo Správy (rozpoznanie „obývačka 4x5“) */
  sablonyMiestnosti: string[]
  /** číslo naposledy zmenenej zákazky firmy (príklad „otvor <číslo>“); null = žiadna */
  cisloZakazky: string | null
}

/** Podklady panela agenta pre prihláseného používateľa (načíta sa pri prvom otvorení panela a po zmene skriptov). */
export async function stavAgenta(): Promise<Odpoved<{ stav: StavAgenta }>> {
  return sPravom('stavAgenta', ['admin', 'rozpoctar', 'citatel'], BEZ_SKRIPTOV, async (p) => {
    const spusta = SPUSTAJU.includes(p.rola)
    const [skripty, navrhy, sablona, posledna] = await Promise.all([
      spusta ? zoznamSkriptovDb(db()) : Promise.resolve([] as Skript[]),
      p.rola === 'admin' ? db().select({ n: count() }).from(agentNavrh).where(eq(agentNavrh.stav, 'caka')) : Promise.resolve([{ n: 0 }]),
      sablonaMiestnostiDb(db()),
      db()
        .select({ cislo: zakazka.cislo })
        .from(zakazka)
        .where(and(isNull(zakazka.archivovanaKedy), ne(zakazka.id, VZOR_ZAKAZKA_ID)))
        .orderBy(desc(zakazka.zmenene))
        .limit(1),
    ])
    const doPanela = skripty
      .filter((s) => s.aktivny && s.kroky !== null)
      .map((s) => ({ id: s.id, nazov: s.nazov, popis: s.popis, frazy: s.frazy, moduly: modulySkriptu(s.kroky as KrokSkriptu[]), pouzity: s.pouzity }))
      .sort((a, b) => b.pouzity - a.pouzity || a.nazov.localeCompare(b.nazov, 'sk'))
    return {
      ok: true,
      stav: {
        rola: p.rola,
        spusta,
        skripty: doPanela,
        vypnuteSkripty: skripty.filter((s) => !s.aktivny).length,
        navrhyZvyklosti: Number(navrhy[0]?.n ?? 0),
        sablonyMiestnosti: sablona.map((s) => s.nazov).filter((n) => n.trim() !== ''),
        cisloZakazky: posledna[0]?.cislo || null,
      },
    }
  })
}

const TEXT_PRIKAZU = z.string().max(2000)

/**
 * Je text názvom alebo frázou aktívneho skriptu firmy (kolo k21 C6)? Pre Čitateľa, ktorý skripty v paneli nevidí: panel
 * povie „Skript mení zákazku – máte prístup len na čítanie.“ namiesto „Toto zatiaľ neviem.“. Porovná ako rozpoznanie
 * príkazu (`skriptyPrikazu`, časť názvu `skriptyCiastocne`); vráti iba áno / nie – názvy ani kroky skriptov nie.
 */
export async function jeSkriptFirmy(text: string): Promise<Odpoved<{ skript: boolean }>> {
  return sPravom('jeSkriptFirmy', ['admin', 'rozpoctar', 'citatel'], BEZ_SKRIPTOV, async () => {
    const t = TEXT_PRIKAZU.safeParse(text)
    if (!t.success || t.data.trim() === '') return { ok: true, skript: false }
    const skripty = (await zoznamSkriptovDb(db())).filter((s) => s.aktivny && s.kroky !== null).map((s) => ({ id: s.id, nazov: s.nazov, frazy: s.frazy }))
    return { ok: true, skript: skriptyPrikazu(t.data, skripty).length > 0 || skriptyCiastocne(t.data, skripty).length > 0 }
  })
}

const ulohaSchema = z.strictObject({
  obrazovka: z.string().regex(/^[a-z-]{1,40}$/),
  druh: z.enum(['skript', 'pravidlo', 'ai']),
  vysledok: z.enum(['hotovo', 'navrh', 'prijaty', 'zamietnuty', 'nic', 'chyba']),
  text: z.string().max(2000).default(''),
  skriptId: z.uuid().nullable().default(null),
  aiNavrhId: z.uuid().nullable().default(null),
  /** zákazka sa vezme z aktívnej (klient ju neposiela) – iba či úloha patrí k zákazke */
  vZakazke: z.boolean().default(false),
  obsah: z.record(z.string(), z.unknown()).optional(),
})

export type VstupUlohy = z.input<typeof ulohaSchema>

/** Zápis úlohy pravidla alebo AI z prehliadača (prechod, otvor, konfigurátory, miestnosti, návrh AI …). */
export async function zapisUlohu(vstup: VstupUlohy): Promise<Odpoved<{ ulohaId: string }>> {
  return sPravom('zapisUlohu', ['admin', 'rozpoctar', 'citatel'], BEZ_SKRIPTOV, async (p) => {
    const v = ulohaSchema.safeParse(vstup)
    if (!v.success) return chyba('neplatne', 'Úlohu sa nepodarilo zapísať.')
    const zakazkaId = v.data.vZakazke ? ((await nacitajAktivnyRozpocetAkJe())?.zakazka.id ?? null) : null
    const ulohaId = await zapisUlohuDb(db(), { ktoId: p.id, ...v.data, zakazkaId, obsah: v.data.obsah ?? {} })
    return { ok: true, ulohaId }
  })
}

/** Výsledok úlohy po rozhodnutí (návrh prijatý / zamietnutý, skript sa nepodarilo použiť); `obsah` sa zlúči. */
export async function oznacUlohu(id: string, vysledok: 'prijaty' | 'zamietnuty' | 'chyba' | 'hotovo', obsah?: { kroky?: KrokSkriptu[] }): Promise<Odpoved> {
  return sPravom('oznacUlohu', ['admin', 'rozpoctar', 'citatel'], BEZ_SKRIPTOV, async (p) => {
    if (!ID.safeParse(id).success || !['prijaty', 'zamietnuty', 'chyba', 'hotovo'].includes(vysledok)) return chyba('neplatne', 'Úloha neexistuje.')
    let o: Record<string, unknown> | undefined
    if (obsah?.kroky !== undefined) {
      const k = krokySkriptuSchema.safeParse(obsah.kroky)
      if (k.success) o = { kroky: k.data }
    }
    await oznacUlohuDb(db(), id, p.id, vysledok, o)
    return { ok: true }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Spustenie skriptu
// ---------------------------------------------------------------------------------------------------------------

export type VysledokSkriptuAkcie = {
  nazov: string
  operacie: Operacia[]
  vety: VetyVysledku
  ulohaId: string
}

/**
 * Spustí skript nad **uloženým** stavom aktívnej zákazky (klient najprv `obchod.cakajNaUlozenie()`) a vráti jednu dávku
 * operácií – klient ju použije `obchod.vykonaj` (jedno Vrátiť). Úloha sa zapíše hneď; keď ju klient nepoužije,
 * označí ju `oznacUlohu(id, 'chyba')`.
 */
export async function spustiSkriptAkcia(skriptId: string, vstup: { obrazovka: string; text?: string }): Promise<Odpoved<VysledokSkriptuAkcie>> {
  return sPravom('spustiSkript', SPUSTAJU, BEZ_SKRIPTOV, async (p) => {
    if (!ID.safeParse(skriptId).success) return SKRIPT_NEEXISTUJE
    const aktivny = await nacitajAktivnyRozpocetAkJe()
    if (!aktivny) return BEZ_ZAKAZKY
    if (!aktivny.smieUpravovat) {
      return chyba('zamknute', aktivny.verzia.uzamknuta ? 'Verzia je odoslaná – skript ju nezmení. Vytvorte novú verziu.' : 'Toto je staršia verzia – skript spustite v poslednej.')
    }
    const skript = await detailSkriptuDb(db(), skriptId)
    if (!skript || !skript.aktivny) return SKRIPT_NEEXISTUJE
    if (!skript.kroky) return chyba('neplatne', `Skript „${skript.nazov}“ treba opraviť v Správe – jeho kroky nie sú platné.`)
    const kontext = await kontextSpusteniaDb(db(), aktivny.rozpocet, skript.kroky, {
      definicie: aktivny.definicie,
      aktivneDefinicie: aktivny.aktivneDefinicie,
      noveId: randomUUID,
    })
    let v
    try {
      // kolo k22 (A5): pôvod skriptu – skript zo zvyklosti nepridá pôvodnú položku, ktorú rieši dlaždica
      v = spustiSkript(aktivny.rozpocet, skript.kroky, { ...kontext, povod: skript.povod })
    } catch (e) {
      if (e instanceof ChybaSkriptu || e instanceof ChybaZosuladenia) return chyba('neplatne', `Skript „${skript.nazov}“ sa nepodarilo použiť: ${e.message}`)
      throw e
    }
    const rozdiel = v.operacie.length > 0 ? rozdielDavky(aktivny.rozpocet, v.operacie, { minimalnaPrirazka: await minimalnaPrirazkaDb(db()) }) : null
    if (rozdiel && !rozdiel.ok) return chyba('neplatne', `Skript „${skript.nazov}“ sa nepodarilo použiť: ${rozdiel.chyba.dovod}`)
    const vety = vetyVysledku(v, nazovModulu(aktivny.rozpocet), rozdiel?.ok ? rozdiel.rozdiel.zakazka.rozdiel.predaj : null)
    const ulohaId = await zapisUlohuDb(db(), {
      ktoId: p.id,
      obrazovka: vstup.obrazovka,
      druh: 'skript',
      vysledok: 'hotovo',
      text: vstup.text ?? '',
      skriptId,
      zakazkaId: aktivny.zakazka.id,
    })
    return { ok: true, nazov: skript.nazov, operacie: v.operacie, vety, ulohaId }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Uložiť zákazku ako skript, uložiť skript
// ---------------------------------------------------------------------------------------------------------------

/** Prehľad krokov „Uložiť zákazku ako skript“ nad uloženým stavom aktívnej zákazky (nič neukladá). */
export async function navrhSkriptuZoZakazky(): Promise<Odpoved<{ navrh: NavrhSkriptuZoZakazky; nazov: string }>> {
  return sPravom('navrhSkriptuZoZakazky', SPUSTAJU, BEZ_SKRIPTOV, async () => {
    const aktivny = await nacitajAktivnyRozpocetAkJe()
    if (!aktivny) return BEZ_ZAKAZKY
    const r = aktivny.rozpocet
    const cenniky: Record<string, ReadonlyMap<string, { nazov: string }>> = {}
    for (const m of r.moduly) if (m.zapnuty && m.polozky.some((x) => x.katalogPolozkaId !== null)) cenniky[m.kod] = (await cennikKonfiguratoraDb(db(), m.kod)).podlaId
    const navrh = skriptZoZakazky(r, { cenniky, predvolene: await predvoleneKonfiguratorovDb(db()), definicie: aktivny.definicie })
    return { ok: true, navrh, nazov: await volnyNazovSkriptuDb(db(), aktivny.zakazka.nazov) }
  })
}

/**
 * Uloží nový skript. `povod`: `zakazka` (Uložiť zákazku ako skript) a `ai` (prijatý návrh AI – príkaz sa stane
 * spúšťacou frázou) smie Admin aj Rozpočtár; `rucne` (Správa) iba Admin.
 */
export async function ulozSkript(vstup: VstupSkriptu, povod: Exclude<PovodSkriptu, 'zvyklost'>): Promise<Odpoved<{ skript: { id: string; nazov: string } }>> {
  const roly = povod === 'rucne' ? (['admin'] as const) : SPUSTAJU
  return sPravom(
    'ulozSkript',
    roly,
    povod === 'rucne' ? IBA_ADMIN : BEZ_SKRIPTOV,
    async (p) => {
      const v = novySkriptSchema.safeParse(vstup)
      if (!v.success) return chyba('neplatne', v.error.issues[0]?.message ?? 'Skript nie je platný.', { pole: String(v.error.issues[0]?.path[0] ?? '') || undefined })
      const id = await db().transaction((tx) => zalozSkriptDb(tx, { ...v.data, povod }, { ktoId: p.id, zdroj: 'rucne', operacia: `agent_skript.${povod}` }))
      return { ok: true, skript: { id, nazov: v.data.nazov } }
    },
    true,
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Nová zákazka so skriptom
// ---------------------------------------------------------------------------------------------------------------

export type VysledokNovejZakazkySoSkriptom = {
  zakazkaId: string
  verziaId: string
  nazovSkriptu: string
  vety: VetyVysledku
  /** inverzia dávky skriptu – „Vrátiť“ na kroku 1 (`odlozVratenie`) */
  inverzne: Operacia[]
}

/**
 * Nová zákazka (prázdna) a skript v jednej transakcii; zákazka sa aktivuje. Chyba skriptu zruší aj založenie.
 * Admin a Rozpočtár.
 */
export async function zalozZakazkuSoSkriptom(vstup: VstupNovejZakazky, skriptId: string): Promise<Odpoved<VysledokNovejZakazkySoSkriptom>> {
  return sPravom(
    'zalozZakazkuSoSkriptom',
    SPUSTAJU,
    BEZ_SKRIPTOV,
    async (p) => {
      if (!(await smieUpravovat(p))) return BEZ_SKRIPTOV
      if (!ID.safeParse(skriptId).success) return SKRIPT_NEEXISTUJE
      const v = novaZakazkaSchema.safeParse(vstup)
      if (!v.success) return chyba('neplatne', prvaChyba(v.error))
      const z = await zalozZakazkuSoSkriptomDb(db(), p.id, v.data, skriptId)
      await nastavAktivnu(z.zakazkaId, null)
      return { ok: true, ...z }
    },
    true,
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Zvyčajne aj v Skladaní
// ---------------------------------------------------------------------------------------------------------------

/** Aktívne pravidlá „zvyčajne aj“ konfigurátora (Súvislosti v Skladaní; Čitateľ ich vidí bez „Pridať“). */
export async function pravidlaZvycajne(modulKod: string): Promise<Odpoved<{ pravidla: PravidloZvycajne[] }>> {
  return sPravom('pravidlaZvycajne', ['admin', 'rozpoctar', 'citatel'], BEZ_SKRIPTOV, async () => {
    if (!MODULY.some((m) => m.kod === modulKod)) return { ok: true, pravidla: [] }
    return { ok: true, pravidla: await pravidlaZvycajneDb(db(), modulKod) }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Hľadanie zákazky („otvor …“)
// ---------------------------------------------------------------------------------------------------------------

export type NajdenaZakazka = { id: string; cislo: string; nazov: string }

/** Zákazky podľa čísla alebo časti názvu – iba v aplikácii, nikdy cez AI; najviac 6, naposledy zmenené prvé. */
export async function hladajZakazky(text: string): Promise<Odpoved<{ zakazky: NajdenaZakazka[] }>> {
  return sPravom('hladajZakazky', ['admin', 'rozpoctar', 'citatel'], BEZ_SKRIPTOV, async () => {
    const t = normalizujText(String(text).slice(0, 200))
    if (!t) return { ok: true, zakazky: [] }
    const riadky = await db().select({ id: zakazka.id, cislo: zakazka.cislo, nazov: zakazka.nazov, zmenene: zakazka.zmenene }).from(zakazka).where(isNull(zakazka.archivovanaKedy))
    return {
      ok: true,
      zakazky: zhodyZakaziek(riadky, t)
        .sort((a, b) => b.zmenene.getTime() - a.zmenene.getTime())
        .slice(0, 6)
        .map((r) => ({ id: r.id, cislo: r.cislo, nazov: r.nazov })),
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Správa → Agent → Skripty (Admin)
// ---------------------------------------------------------------------------------------------------------------

export async function zoznamSkriptov(): Promise<Odpoved<{ skripty: Skript[] }>> {
  return sPravom('zoznamSkriptov', ['admin'], IBA_ADMIN, async () => ({ ok: true, skripty: await zoznamSkriptovDb(db()) }))
}

export async function detailSkriptu(id: string): Promise<Odpoved<{ skript: Skript }>> {
  return sPravom('detailSkriptu', ['admin'], IBA_ADMIN, async () => {
    if (!ID.safeParse(id).success) return SKRIPT_NEEXISTUJE
    const skript = await detailSkriptuDb(db(), id)
    return skript ? { ok: true, skript } : SKRIPT_NEEXISTUJE
  })
}

const zmenySkriptuSchema = z
  .strictObject({ nazov: nazovSkriptuSchema, popis: popisSkriptuSchema, frazy: frazySkriptuSchema, kroky: krokySkriptuSchema, aktivny: z.boolean() })
  .partial()
  .refine((x) => Object.keys(x).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })

export type VstupZmienSkriptu = z.input<typeof zmenySkriptuSchema>

/** Úprava skriptu (názov, popis, frázy, kroky, aktivita); `ocakavanaVerzia` = verzia riadku, ktorú admin videl. */
export async function upravSkript(id: string, zmeny: VstupZmienSkriptu, ocakavanaVerzia?: number): Promise<Odpoved<{ skript: Skript }>> {
  return sPravom(
    'upravSkript',
    ['admin'],
    IBA_ADMIN,
    async (p) => {
      if (!ID.safeParse(id).success) return SKRIPT_NEEXISTUJE
      const v = zmenySkriptuSchema.safeParse(zmeny)
      if (!v.success) return chyba('neplatne', v.error.issues[0]?.message ?? 'Zmena nie je platná.', { pole: String(v.error.issues[0]?.path[0] ?? '') || undefined })
      await db().transaction((tx) => upravSkriptDb(tx, id, v.data, { ktoId: p.id, zdroj: 'rucne', operacia: 'agent_skript.uprav' }, ocakavanaVerzia))
      const skript = await detailSkriptuDb(db(), id)
      return skript ? { ok: true, skript } : SKRIPT_NEEXISTUJE
    },
    true,
  )
}

export async function zmazSkript(id: string, ocakavanaVerzia?: number): Promise<Odpoved> {
  return sPravom(
    'zmazSkript',
    ['admin'],
    IBA_ADMIN,
    async (p) => {
      if (!ID.safeParse(id).success) return SKRIPT_NEEXISTUJE
      await db().transaction((tx) => zmazSkriptDb(tx, id, { ktoId: p.id, zdroj: 'rucne', operacia: 'agent_skript.zmaz' }, ocakavanaVerzia))
      return { ok: true }
    },
    true,
  )
}

export async function duplikujSkript(id: string): Promise<Odpoved<{ skript: Skript }>> {
  return sPravom(
    'duplikujSkript',
    ['admin'],
    IBA_ADMIN,
    async (p) => {
      if (!ID.safeParse(id).success) return SKRIPT_NEEXISTUJE
      const nove = await db().transaction((tx) => duplikujSkriptDb(tx, id, { ktoId: p.id, zdroj: 'rucne', operacia: 'agent_skript.kopia' }))
      const skript = await detailSkriptuDb(db(), nove)
      return skript ? { ok: true, skript } : SKRIPT_NEEXISTUJE
    },
    true,
  )
}
