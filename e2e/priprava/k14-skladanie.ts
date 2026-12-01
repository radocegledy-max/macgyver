import { expect, type Locator, type Page } from '@playwright/test'
import { and, eq, inArray, isNotNull, max, ne } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { konfiguratorDefinicia, modul, nastavenieModulu } from '../../lib/db/schema/index.ts'
import type { DefiniciaKonfiguratora } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { definiciaSchema } from '../../lib/konfigurator/dynamicky/definicia.ts'
import { zapniDlazdicu } from '../../lib/konfigurator/dynamicky/akcie.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7.ts'
import { editor } from './k7-skladanie.ts'
import { zalohaDefinicie } from './k7-sprava.ts'

/**
 * Príprava E2E kola k14 (`e2e/k14-skladanie-zdravotechnika.spec.ts`) – konfigurátor 03 Zdravotechnika:
 *
 * ```ts
 * const id = await zalozZakazku03(nazovZakazky('K14 zdravotechnika', testInfo))   // 7 miestností zo šablóny, 01 aj 03 zapnuté
 * await nastavStierkovanieAMalbu01(id)                                            // 01: stierkovanie a maľba (odporúčanie v Kúrení)
 * ```
 *
 * Voľby sa ukladajú tou istou cestou ako z rozhrania (`nastavVolbyModulu`: zosúladenie, strážca, audit). Lokátory
 * obrazovky 03 podľa `data-rz` (komponenty `components/modul/dynamicky` – `DlazdicaVeci`, `KdeAKolko`, `EditorVeci`).
 */

/** Prázdna zákazka so 7 miestnosťami ukážky (značky šablóny vrátane `wc`) a zapnutými konfigurátormi 01 a 03. */
export function zalozZakazku03(nazov: string): Promise<string> {
  return zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, ['stavba-praca', 'zdravotechnika'])
}

/** 01 Stavba – práca: stierkovanie a maľba (podmienka odporúčania „radiátory sa zložia a vrátia späť“ v 03). */
export async function nastavStierkovanieAMalbu01(zakazkaId: string): Promise<void> {
  await nastavVolbyModulu(zakazkaId, 'stavba-praca', (konfig, { definicia, rozpocet, noveId }) => {
    const k = { definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }
    return zapniDlazdicu(k, zapniDlazdicu(k, konfig, 'stierkovanie').konfig, 'malba').konfig
  })
}

/** Čip miestnosti v „Kde a koľko“ otvoreného editora (obal s počtom a „−“). */
export function cipKusov(page: Page, nazov: string): Locator {
  return editor(page)
    .locator('[data-rz="cip-kusov"]')
    // text tlačidla: „Kúpeľňa“, „Kúpeľňa · 1“ + „ – pridať kus“ (Kúpeľňa 2 sa nezhoduje s Kúpeľňa)
    .filter({ has: page.locator('[data-rz="kus-pridat"]', { hasText: new RegExp(`^${nazov}( ·| –|$)`) }) })
}

/** „+1 kus“ – ťuknutie na čip miestnosti. */
export function pridatKus(page: Page, nazov: string): Locator {
  return cipKusov(page, nazov).locator('[data-rz="kus-pridat"]')
}

/** „−“ pri čipe miestnosti. */
export function ubratKus(page: Page, nazov: string): Locator {
  return cipKusov(page, nazov).locator('[data-rz="kus-ubrat"]')
}

/** Riadok montáže v otvorenom editore podľa id súčasti. */
export function riadokMontaze(page: Page, sucast: string): Locator {
  return editor(page).locator(`[data-rz="riadok-materialu"][data-sucast="${sucast}"]`)
}

/** Počty kusov na čipoch „Kde a koľko“ otvoreného editora: [[miestnosť, počet], …] iba s kusmi. */
export async function kusyNaCipoch(page: Page): Promise<[string, number][]> {
  return editor(page)
    .locator('[data-rz="cip-kusov"]')
    .evaluateAll((cipy) =>
      cipy.flatMap((c) => {
        const n = Number(c.getAttribute('data-pocet'))
        const nazov = (c.querySelector('[data-rz="kus-pridat"]')?.childNodes[0]?.textContent ?? '').trim()
        return n > 0 ? [[nazov, n] as [string, number]] : []
      }),
    )
}

/** Suma v hlavičke dlaždice veci („2 ks · spolu 283,14 €“). */
export async function hlavickaVeci(page: Page, id: string): Promise<string> {
  const t = await page.locator(`[data-rz="dlazdica"][data-dlazdica="${id}"] [data-rz="cena-dlazdice"]`).innerText()
  return t.replace(/[\s  ]+/g, ' ').trim()
}

/** Počká, kým je editor otvorený pri výskyte danej veci. */
export async function editorVeci(page: Page, id: string): Promise<Locator> {
  const e = page.locator(`[data-rz="dlazdica"][data-dlazdica="${id}"] [data-rz="editor-vyskytu"]`)
  await expect(e).toBeVisible()
  return e
}

/** Krok doplnenia k25 v 03 (podlahové kúrenie z plochy miestností). */
const KROK_K25_PODLAHOVE = 'k25-podlahove'

/**
 * 03 v tvare kola k14 (fáza C k25): doplnenie k25 (globálna príprava E2E ako ostrá) dalo typu radiátora pásma výkonu
 * (iný typ = ďalší výskyt) a krok Podlahové kúrenie z plochy miestností (pás miestností s plochami). Specy správania vecí
 * z kola k14 (jeden výskyt radiátora, návrh do miestností s oknom, Kompletná zdravotechnika, pás bez plôch) bežia na
 * tvare k14: ako **nová revízia** bez pásiem a bez toho kroku (pôvodná revízia sa nemení). Obsah k25 overuje
 * `e2e/k25-obsah.spec.ts`. Vráti funkciu, ktorá definíciu vráti zo zálohy – volať po upratovaní zákaziek specu.
 */
export async function zdravotechnikaVTvareK14(): Promise<() => Promise<void>> {
  const z = await zalohaDefinicie('zdravotechnika')
  const def = structuredClone(z.dokument) as unknown as DefiniciaKonfiguratora
  const krok = def.kroky.find((k) => k.id === KROK_K25_PODLAHOVE)
  const vKroku = new Set((krok ? [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])] : []).map((d) => d.id))
  def.kroky = def.kroky.filter((k) => k.id !== KROK_K25_PODLAHOVE)
  def.rychleStarty = def.rychleStarty.map((st) => ({ ...st, vyskyty: st.vyskyty.filter((v) => !vKroku.has(v.dlazdica)) }))
  for (const k of def.kroky) {
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      if (dl.id !== 'radiator') continue
      for (const p of dl.parametre) if ('podlaPlochy' in p) delete p.podlaPlochy
    }
  }
  const dokument = definiciaSchema.parse(def) as unknown as Record<string, unknown>
  await novaRevizia03(dokument)
  // obnova: pôvodná revízia (keď ju medzitým zmazal iný „obnovDefiniciu“ specu – nepoužitá –, tak jej dokument ako nová
  // revízia) a nepoužité revízie 03 okrem aktívnej preč
  return () =>
    sDatabazou03(async (tx) => {
      const [je] = await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, z.id))
      if (je) await tx.update(nastavenieModulu).set({ definiciaId: z.id }).where(eq(nastavenieModulu.modulKod, 'zdravotechnika'))
      else await novaRevizia03(z.dokument, tx)
      const [akt] = await tx.select({ id: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'zdravotechnika'))
      const pouzite = (await tx.selectDistinct({ id: modul.definiciaId }).from(modul).where(isNotNull(modul.definiciaId))).map((r) => r.id as string)
      const ine = (await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(and(eq(konfiguratorDefinicia.modulKod, 'zdravotechnika'), ne(konfiguratorDefinicia.id, akt!.id!)))).map((r) => r.id)
      const mazat = ine.filter((id) => !pouzite.includes(id))
      if (mazat.length) await tx.delete(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.id, mazat))
    })
}

type Tx03 = Parameters<Parameters<ReturnType<typeof vytvorDatabazu>['transaction']>[0]>[0]

async function sDatabazou03(akcia: (tx: Tx03) => Promise<void>): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k14' })
  try {
    await databaza.transaction(akcia)
  } finally {
    await databaza.$client.end()
  }
}

/** Nová revízia 03 s dokumentom a ukazovateľ aktívnej definície na ňu (nie úprava revízie na mieste). */
async function novaRevizia03(dokument: Record<string, unknown>, tx?: Tx03): Promise<void> {
  const zapis = async (t: Tx03) => {
    const [m] = await t.select({ r: max(konfiguratorDefinicia.revizia) }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, 'zdravotechnika'))
    const [nova] = await t.insert(konfiguratorDefinicia).values({ modulKod: 'zdravotechnika', revizia: (m?.r ?? 0) + 1, dokument }).returning({ id: konfiguratorDefinicia.id })
    await t.update(nastavenieModulu).set({ definiciaId: nova!.id }).where(eq(nastavenieModulu.modulKod, 'zdravotechnika'))
  }
  if (tx) await zapis(tx)
  else await sDatabazou03(zapis)
}

