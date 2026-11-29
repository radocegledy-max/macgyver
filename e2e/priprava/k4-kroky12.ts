import { expect, type Locator, type Page } from '@playwright/test'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { katalogPolozka } from '../../lib/db/schema/katalog.ts'
import { modul, polozka, verziaRozpoctu, vymera } from '../../lib/db/schema/rozpocet.ts'
import { nastavenieModulu } from '../../lib/db/schema/sprava.ts'

/**
 * Pomocníci E2E krokov 1 (Konfigurátory, `/`) a 2 (Výmery, `/vymery`) Konceptu 3 – `e2e/k4-krok1.spec.ts`,
 * `e2e/k4-vymery.spec.ts`. Ostatné obrazovky sa môžu oprieť o lokátory dlaždíc a polí výmer.
 *
 * ```ts
 * await nastavZapnuteModuly(id, ['podlaha', 'dvere'])   // výber priamo v DB (pred otvorením zákazky)
 * await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-pressed', 'true')
 * const obnov = await nastavDlazdiceVSprave({ okna: { skryty: true } })  // Správa → Konfigurátory
 * try { … } finally { await obnov() }
 * await poleVymery(page, 'Plocha stien').fill('80')
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

async function poslednaVerziaId(databaza: ReturnType<typeof vytvorDatabazu>, zakazkaId: string): Promise<string> {
  const [v] = await databaza.select({ id: verziaRozpoctu.id }).from(verziaRozpoctu).where(eq(verziaRozpoctu.zakazkaId, zakazkaId)).orderBy(desc(verziaRozpoctu.cislo)).limit(1)
  if (!v) throw new Error('Zákazka nemá verziu.')
  return v.id
}

// ---------------------------------------------------------------------------------------------------------------
// Krok 1 – Konfigurátory
// ---------------------------------------------------------------------------------------------------------------

/** Obsah kroku 1 (`main`). */
export function krok1(page: Page): Locator {
  return page.locator('[data-rz="vyber-konfiguratorov"]')
}

/**
 * Dlaždica konfigurátora v kroku 1 podľa viditeľného názvu (prepínacie tlačidlo s `aria-pressed`); pred názvom je od
 * kola k22 (C6) číslo konfigurátora („05 Podlaha“).
 */
export function dlazdica(page: Page, nazov: string): Locator {
  return krok1(page).getByRole('button', { name: new RegExp(`^(\\d{2} )?${nazov.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`) })
}

/** Dlaždica podľa kódu konfigurátora (`data-kod`). */
export function dlazdicaPodlaKodu(page: Page, kod: string): Locator {
  return krok1(page).locator(`[data-kod="${kod}"]`)
}

/** Kódy dlaždíc v poradí DOM (voliteľne iba jednej skupiny – `stavba`, `povrchy`, `interier`, `rezia`). */
export async function kodyDlazdic(page: Page, skupina?: string): Promise<string[]> {
  const koren = skupina ? krok1(page).locator(`[data-group="${skupina}"]`) : krok1(page)
  return koren.locator('[data-kod]').evaluateAll((el) => el.map((x) => x.getAttribute('data-kod') ?? ''))
}

/** Kódy vybraných dlaždíc (`aria-pressed="true"`) v poradí DOM. */
export async function vybraneDlazdice(page: Page): Promise<string[]> {
  return krok1(page)
    .locator('[data-kod][aria-pressed="true"]')
    .evaluateAll((el) => el.map((x) => x.getAttribute('data-kod') ?? ''))
}

/**
 * Oznam nad spodnou lištou kroku 1 po vypnutí konfigurátora s položkami alebo po „Zrušiť výber“ (živá oblasť
 * s textom a tlačidlom „Vrátiť“; bez oznamu prázdna).
 */
export function oznamVypnutia(page: Page) {
  const oznam = page.locator('[data-rz="spodna-lista"] [data-rz="oznam-listy"]')
  return { oznam, text: oznam.locator('p > span'), vratit: oznam.getByRole('button', { name: 'Vrátiť' }) }
}

/** Tiché „Zrušiť výber“ v spodnej lište kroku 1 (od dvoch vybraných, iba v režime úprav). */
export function zrusitVyber(page: Page): Locator {
  return page.locator('[data-rz="spodna-lista"]').getByRole('button', { name: 'Zrušiť výber' })
}

/** Zapne v poslednej verzii zákazky práve tieto konfigurátory (ostatné vypne) – príprava stavu pred otvorením. */
export async function nastavZapnuteModuly(zakazkaId: string, kody: readonly string[]): Promise<void> {
  await sDatabazou(async (databaza) => {
    const verziaId = await poslednaVerziaId(databaza, zakazkaId)
    await databaza.update(modul).set({ zapnuty: false }).where(eq(modul.verziaId, verziaId))
    if (kody.length > 0) await databaza.update(modul).set({ zapnuty: true }).where(and(eq(modul.verziaId, verziaId), inArray(modul.kod, [...kody])))
  })
}

/** Zapnuté konfigurátory poslednej verzie zákazky v databáze (kódy v poradí modulov). */
export async function zapnuteModuly(zakazkaId: string): Promise<string[]> {
  return sDatabazou(async (databaza) => {
    const verziaId = await poslednaVerziaId(databaza, zakazkaId)
    const r = await databaza.select({ kod: modul.kod }).from(modul).where(and(eq(modul.verziaId, verziaId), eq(modul.zapnuty, true))).orderBy(asc(modul.poradie))
    return r.map((x) => x.kod)
  })
}

type NastavenieDlazdice = { poradie?: number; skryty?: boolean; predvoleneZapnuty?: boolean }

/**
 * Zmení nastavenia konfigurátorov v Správe (poradie a skrytie dlaždice, zapnutie v novej zákazke) priamo v DB –
 * zmena, ktorú inak robí Admin v Správe → Konfigurátory. Vráti funkciu, ktorá pôvodné hodnoty obnoví.
 */
export async function nastavDlazdiceVSprave(zmeny: Readonly<Record<string, NastavenieDlazdice>>): Promise<() => Promise<void>> {
  const kody = Object.keys(zmeny)
  const povodne = await sDatabazou((databaza) =>
    databaza
      .select({ kod: nastavenieModulu.modulKod, poradie: nastavenieModulu.poradie, skryty: nastavenieModulu.skryty, predvoleneZapnuty: nastavenieModulu.predvoleneZapnuty })
      .from(nastavenieModulu)
      .where(inArray(nastavenieModulu.modulKod, kody)),
  )
  if (povodne.length !== kody.length) throw new Error(`Správa nemá nastavenie konfigurátorov ${kody.join(', ')}.`)
  await sDatabazou(async (databaza) => {
    for (const [kod, z] of Object.entries(zmeny)) await databaza.update(nastavenieModulu).set(z).where(eq(nastavenieModulu.modulKod, kod))
  })
  return () =>
    sDatabazou(async (databaza) => {
      for (const p of povodne) {
        await databaza.update(nastavenieModulu).set({ poradie: p.poradie, skryty: p.skryty, predvoleneZapnuty: p.predvoleneZapnuty }).where(eq(nastavenieModulu.modulKod, p.kod))
      }
    })
}

/** Žiadne vodorovné pretečenie stránky (šírka 390 px). */
export async function bezPretecenia(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

// ---------------------------------------------------------------------------------------------------------------
// Krok 2 – Výmery
// ---------------------------------------------------------------------------------------------------------------

/** Obsah kroku 2 (`main`). */
export function krok2(page: Page): Locator {
  return page.locator('[data-rz="vymery"]')
}

/** Pole jednoduchej mriežky výmer podľa názvu (prístupný názov „Plocha stien v m²“). */
export function poleVymery(page: Page, nazov: string, mj = 'm²'): Locator {
  return page.locator('[data-rz="polia-vymer"]').getByRole('textbox', { name: `${nazov} v ${mj}`, exact: true })
}

/** Tlačidlo rozbalenia „Viac výmer a úpravy“ (`aria-expanded`). */
export function viacVymer(page: Page): Locator {
  return krok2(page).locator('[data-rz="viac-vymer"] > button')
}

/**
 * Výmera v tabuľke „Viac výmer a úpravy“ podľa kódu – vlastný `tbody` (riadok výmery a pod ním naviazané položky,
 * chyba výrazu a dôvod, prečo sa nedá odstrániť).
 */
export function riadokVymery(page: Page, kod: string): Locator {
  return page.locator(`[data-rz="vsetky-vymery"] tbody[data-vymera="${kod}"]`)
}

/** Dialóg premenovania výmery („Premenovať“ v ⋯) a editora výrazu („Upraviť výraz“). */
export function dialogVymery(page: Page, druh: 'nazov' | 'vyraz'): Locator {
  return page.getByRole('dialog', { name: druh === 'nazov' ? 'Premenovať výmeru' : 'Upraviť výraz' })
}

/** Výmery poslednej verzie zákazky v databáze (v poradí). */
export async function vymeryZakazky(zakazkaId: string): Promise<{ kod: string; nazov: string; mj: string; hodnota: string | null; vyraz: string | null }[]> {
  return sDatabazou(async (databaza) => {
    const verziaId = await poslednaVerziaId(databaza, zakazkaId)
    return databaza
      .select({ kod: vymera.kod, nazov: vymera.nazov, mj: vymera.mj, hodnota: sql<string | null>`${vymera.hodnota}::text`, vyraz: vymera.vyraz })
      .from(vymera)
      .where(eq(vymera.verziaId, verziaId))
      .orderBy(asc(vymera.poradie))
  })
}

/** Id položky poslednej verzie zákazky podľa predmetu (napr. na adresu návratu z konfigurátora). */
export async function idPolozky(zakazkaId: string, predmet: string): Promise<string> {
  return sDatabazou(async (databaza) => {
    const verziaId = await poslednaVerziaId(databaza, zakazkaId)
    const [p] = await databaza
      .select({ id: polozka.id })
      .from(polozka)
      .innerJoin(modul, eq(modul.id, polozka.modulId))
      .where(and(eq(modul.verziaId, verziaId), eq(polozka.predmet, predmet)))
      .limit(1)
    if (!p) throw new Error(`Zákazka nemá položku „${predmet}“.`)
    return p.id
  })
}

/** Aktívna položka cenníka s predvolenou väzbou na výmeru `kod` (MJ a väzba – na overenie, či väzba sadne). */
export async function polozkaCennikaSVazbou(kod: string): Promise<{ nazov: string; mj: string; predvolenaVazba: string | null }> {
  return sDatabazou(async (databaza) => {
    const [p] = await databaza
      .select({ nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, predvolenaVazba: katalogPolozka.predvolenaVazba })
      .from(katalogPolozka)
      .where(eq(katalogPolozka.predvolenaVazba, kod))
      .orderBy(asc(katalogPolozka.nazov))
      .limit(1)
    if (!p) throw new Error(`Cenník nemá položku s väzbou na výmeru ${kod}.`)
    return p
  })
}
