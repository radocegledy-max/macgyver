import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '../db/klient.ts'
import { relacia } from '../db/schema/index.ts'
import { vycistiDatabazu } from '../db/testy/pomocky.ts'
import { HLAVICKA_CESTY, HLAVICKA_SERVER_ACTION } from './cesty.ts'
import { KONIEC_PRIHLASENIA } from './hlasky.ts'
import { novaIp, prihlas, zalozTestovacieho } from './testy/pomocky.ts'

/**
 * Stráž v každej server action (kolo k24, fáza C – bezpečnosť a-A3).
 *
 * Proxy (`proxy.ts`) od k24 nepresmeruje POST s hlavičkou `Next-Action` bez cookie relácie – pustí ho k serverovej
 * stráži, aby neuložené zmeny v prehliadači ostali. Kontrolu prihlásenia preto drží **iba stráž v každej server
 * action**. Test prejde všetky moduly so `'use server'` (aj tie, ktoré pribudnú) a každú exportovanú funkciu zavolá
 * ako server action bez platného prihlásenia:
 *
 * - bez cookie, s neplatnou cookie, s cookie zmazanej relácie a s dočasným heslom;
 * - funkcia musí vrátiť odmietnutie (`ok: false` / `stav: 'chyba'` s vetou „Prihlásenie skončilo – prihláste sa
 *   znova.“, `null`, prázdny zoznam) – nikdy dáta, nikdy presmerovanie ani výnimku (výnimka server action = HTTP 500
 *   v prehliadači; aj `ChybaPrihlasenia` sa má premeniť na odpoveď – `pouzivatelAkcie`, `pouzivatelAleboNic`);
 * - prvý dotaz do DB nesmie prísť pred stráží (stráž číta hlavičky požiadavky – `next/headers`);
 * - po všetkých volaniach je obsah každej tabuľky rovnaký ako pred nimi.
 */

const stav = vi.hoisted(() => ({ hlavicky: new Headers(), zaznam: [] as string[], sledovat: false }))

vi.mock('next/headers', () => ({
  headers: async () => {
    if (stav.sledovat) stav.zaznam.push('hlavicky')
    return stav.hlavicky
  },
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set() {}, delete() {} }),
}))

vi.mock('../db/klient.ts', async (povodny) => {
  const m = await povodny<typeof import('../db/klient.ts')>()
  return {
    ...m,
    db: (...a: Parameters<typeof m.db>) => {
      if (stav.sledovat) stav.zaznam.push('db')
      return m.db(...a)
    },
  }
})

const KOREN = fileURLToPath(new URL('../../', import.meta.url))
const ADRESARE = ['app', 'components', 'lib']

/** Súbory so `'use server'` na prvom riadku (moduly server actions). */
function moduly(): string[] {
  const vysledok: string[] = []
  const prejdi = (adr: string) => {
    for (const z of readdirSync(adr, { withFileTypes: true })) {
      const cesta = join(adr, z.name)
      if (z.isDirectory()) {
        if (z.name !== 'node_modules' && !z.name.startsWith('.')) prejdi(cesta)
      } else if (/\.tsx?$/.test(z.name) && !/\.test\.tsx?$/.test(z.name)) {
        const prvy = readFileSync(cesta, 'utf8').split('\n', 1)[0]?.trim()
        if (prvy === "'use server'" || prvy === '"use server"') vysledok.push(relative(KOREN, cesta))
      }
    }
  }
  for (const a of ADRESARE) prejdi(join(KOREN, a))
  return vysledok.sort()
}

const ID = 'a0000000-0000-4000-8000-000000000001'
const formular = () => {
  const f = new FormData()
  f.set('id', ID)
  f.set('subor', new File([new Uint8Array([1, 2, 3])], 'subor.xlsx'))
  return f
}
/** Vstupy, s ktorými sa funkcia dostane za kontrolu tvaru (ak ju robí pred stráží – napr. kód modulu). */
const VSTUPY: readonly (() => unknown[])[] = [
  () => [],
  () => [ID, ID, ID, ID],
  () => ['stavba-praca', 'stavba-praca', 'stavba-praca', 'stavba-praca'],
  () => [formular(), ID, [0]],
  () => [{}, {}, {}],
]
/** Funkcie, ktoré pred stráží overia tvar vstupu (bez čítania dát) – vstup, ktorý tou kontrolou prejde. */
const VSTUPY_NAVYSE: Readonly<Record<string, () => unknown[]>> = {
  'lib/ai/akcie.ts › generuj': () => [{ typ: 'poznamky' }],
}

type Akcia = { kde: string; fn: (...a: unknown[]) => Promise<unknown> }

async function akcie(): Promise<Akcia[]> {
  const vysledok: Akcia[] = []
  for (const subor of moduly()) {
    const modul = (await import(join(KOREN, subor))) as Record<string, unknown>
    for (const [meno, hodnota] of Object.entries(modul)) {
      if (typeof hodnota === 'function') vysledok.push({ kde: `${subor} › ${meno}`, fn: hodnota as Akcia['fn'] })
    }
  }
  return vysledok
}

/** Odtlačok obsahu všetkých tabuliek (zmena čohokoľvek ho zmení). */
async function odtlacokDb(): Promise<Record<string, string>> {
  const tabulky = await db().execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public' order by tablename`)
  const vysledok: Record<string, string> = {}
  for (const { tablename } of tabulky.rows) {
    const r = await db().execute<{ h: string }>(
      sql.raw(`select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as h from "${tablename}" t`),
    )
    vysledok[tablename] = r.rows[0]?.h ?? ''
  }
  return vysledok
}

/** „Aktuálna požiadavka“ = volanie server action (hlavička Next-Action) s cookie alebo bez nej. */
function akoServerAction(cookie: string | null) {
  stav.hlavicky = new Headers({ [HLAVICKA_CESTY]: '/modul/stavba-praca', [HLAVICKA_SERVER_ACTION]: 'a1b2c3', 'x-forwarded-for': novaIp() })
  if (cookie) stav.hlavicky.set('cookie', cookie)
}

/** `sprava` = veta odpovede (`Odpoved` / `ChybaAi` / `StavAi`), `null` = odpoveď bez vety (`null`, prázdny zoznam). */
type Vysledok = { odmietnute: boolean; popis: string; sprava: string | null; strazPrva: boolean; straz: boolean }

/** Zavolá akciu a zhodnotí: odmietla ju stráž skôr, než siahla do DB? */
async function zavolaj(a: Akcia, vstup: unknown[]): Promise<Vysledok> {
  stav.zaznam = []
  stav.sledovat = true
  let odmietnute = false
  let popis = ''
  let sprava: string | null = null
  try {
    const r = (await a.fn(...vstup)) as unknown
    const o = r as { ok?: unknown; stav?: unknown; sprava?: unknown } | null | undefined
    odmietnute =
      r === null ||
      r === undefined ||
      (Array.isArray(r) && r.length === 0) ||
      (typeof o === 'object' && o !== null && (o.ok === false || o.stav === 'chyba' || o.sprava === KONIEC_PRIHLASENIA))
    popis = JSON.stringify(r)?.slice(0, 200) ?? String(r)
    if (typeof o === 'object' && o !== null && typeof o.sprava === 'string') sprava = o.sprava
  } catch (e) {
    // výnimka (aj ChybaPrihlasenia) = HTTP 500 v prehliadači – nie je odmietnutie
    odmietnute = false
    popis = `${(e as Error)?.name}: ${(e as { digest?: string })?.digest ?? (e as Error)?.message}`.slice(0, 200)
  } finally {
    stav.sledovat = false
  }
  const prvyDb = stav.zaznam.indexOf('db')
  const prvaStraz = stav.zaznam.indexOf('hlavicky')
  return { odmietnute, popis, sprava, straz: prvaStraz >= 0, strazPrva: prvyDb < 0 || (prvaStraz >= 0 && prvaStraz < prvyDb) }
}

let zoznam: Akcia[] = []

beforeAll(async () => {
  await vycistiDatabazu()
  zoznam = await akcie()
}, 60_000)

afterAll(async () => {
  await zatvorDb()
})

describe('server actions bez platného prihlásenia (kolo k24, fáza C)', () => {
  it('moduly so „use server“ sa našli a každý exportuje iba funkcie', () => {
    const subory = moduly()
    expect(subory.length).toBeGreaterThanOrEqual(17)
    expect(subory).toContain('lib/data/ukladanie.ts')
    expect(zoznam.length).toBeGreaterThanOrEqual(147)
  })

  it('každá akcia: odmietnutie bez dát, stráž pred prvým dotazom do DB, nič sa nezapíše', async () => {
    const rozpoctar = await zalozTestovacieho('rozpoctar')
    const zmazana = (await prihlas(rozpoctar.email, rozpoctar.heslo)).cookie
    await db().delete(relacia).where(eq(relacia.userId, rozpoctar.id))
    const docasne = await zalozTestovacieho('rozpoctar', { musiZmenitHeslo: true })
    const sDocasnym = (await prihlas(docasne.email, docasne.heslo)).cookie
    expect(sDocasnym).toMatch(/session_token=/)

    const scenare: [string, string | null][] = [
      ['bez cookie', null],
      ['neplatná cookie', 'rozpocet.session_token=neexistujuci-token.podpis'],
      ['zmazaná relácia', zmazana],
      ['dočasné heslo', sDocasnym],
    ]
    const pred = await odtlacokDb()
    const chyby: string[] = []
    for (const [scenar, cookie] of scenare) {
      for (const a of zoznam) {
        let strazAspon = false
        const navyse = VSTUPY_NAVYSE[a.kde]
        const vstupy = navyse ? [...VSTUPY, navyse] : VSTUPY
        for (const vstup of vstupy) {
          akoServerAction(cookie)
          const v = await zavolaj(a, vstup())
          strazAspon ||= v.straz
          if (!v.odmietnute) chyby.push(`${scenar} · ${a.kde}: neodmietla – ${v.popis}`)
          else if (v.straz && v.sprava !== null && v.sprava !== KONIEC_PRIHLASENIA) chyby.push(`${scenar} · ${a.kde}: iná veta ako o prihlásení – ${v.popis}`)
          if (!v.strazPrva) chyby.push(`${scenar} · ${a.kde}: dotaz do DB pred stráží`)
        }
        if (!strazAspon) chyby.push(`${scenar} · ${a.kde}: stráž sa nezavolala pri žiadnom vstupe`)
      }
    }
    expect(chyby).toEqual([])
    expect(await odtlacokDb()).toEqual(pred)
  }, 120_000)

  it('kontrola testu: s platnou reláciou tá istá cesta dáta vráti (stráž test neodmieta vždy)', async () => {
    const admin = await zalozTestovacieho('admin')
    akoServerAction((await prihlas(admin.email, admin.heslo)).cookie)
    const nazov = (kde: string) => zoznam.find((a) => a.kde === kde)
    const zakazky = await zavolaj(nazov('lib/data/zakazky.ts › zoznamZakaziek')!, [])
    expect(zakazky).toMatchObject({ odmietnute: true, straz: true, strazPrva: true }) // prázdna DB – prázdny zoznam
    const firmy = await zavolaj(nazov('lib/data/firmy.ts › zoznamFiriem')!, [])
    expect(firmy).toMatchObject({ odmietnute: false, straz: true, strazPrva: true })
    const ulozenie = await zavolaj(nazov('lib/data/ukladanie.ts › ulozDavku')!, [{}])
    expect(ulozenie.popis).not.toContain(KONIEC_PRIHLASENIA)
  })
})
