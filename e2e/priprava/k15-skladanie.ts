import { expect, type Locator, type Page } from '@playwright/test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { sablonaMiestnostiDb } from '../../lib/data/jadro/definicie.ts'
import { MIESTNOSTI_UKAZKY, zalozZakazkuSMiestnostami, type MiestnostE2e } from './k7.ts'

/**
 * Príprava E2E kola k15 B1 (`e2e/k15-skladanie-elektro.spec.ts`) – konfigurátor 04 Elektroinštalácia v zákazke:
 *
 * ```ts
 * const id = await zalozZakazku04(nazovZakazky('K15 skladanie elektro', testInfo))   // 7 miestností zo šablóny, 04 zapnutý
 * await otvorZakazku(page, id); await otvorDynamicky(page, 2, 'elektroinstalacia')
 * await bunka(page, 'Zásuvky', 'Kuchyňa').fill('10')
 * ```
 *
 * Miestnosti sú zo šablóny v testovacej DB po seede 04 (Chodba má značku `chodba` – zlatá sada §3.6), nie zo
 * starších zákaziek. Lokátory podľa `data-rz` (`MriezkaVeci`, `HlavickaStlpca`, `PasZvycajnych`, `RozpocetNazivo`).
 */

/** Značky šablón miestností z testovacej DB (po seede 04) podľa názvu. */
async function znackySablon(): Promise<Map<string, string[]>> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k15' })
  try {
    return new Map((await sablonaMiestnostiDb(databaza)).map((s) => [s.nazov, s.znacky]))
  } finally {
    await databaza.$client.end()
  }
}

/** 7 miestností ukážky so značkami šablón v DB (Obývačka … Chodba). */
export async function miestnostiSablony04(): Promise<MiestnostE2e[]> {
  const znacky = await znackySablon()
  return MIESTNOSTI_UKAZKY.map((m) => ({ ...m, znacky: [...(znacky.get(m.nazov) ?? m.znacky)] }))
}

/** Prázdna zákazka so 7 miestnosťami zo šablóny a zapnutým 04 (bez volieb – prvý klik ich zapíše). */
export async function zalozZakazku04(nazov: string, miestnosti?: readonly MiestnostE2e[]): Promise<string> {
  return zalozZakazkuSMiestnostami(nazov, miestnosti ?? (await miestnostiSablony04()), ['elektroinstalacia'])
}

/** Box mriežky kroku. */
export function mriezka(page: Page): Locator {
  return page.locator('[data-rz="mriezka"]')
}

/** Viditeľná časť mriežky – tabuľka (box ≥ 600 px) alebo karty (užší). */
export function tabulka(page: Page): Locator {
  return mriezka(page).locator('[data-rz="mriezka-tabulka"]')
}

/** Pole bunky v tabuľke podľa prístupného názvu („Zásuvky – Kuchyňa“). */
export function bunka(page: Page, stlpec: string, miestnost: string): Locator {
  return tabulka(page).getByRole('textbox', { name: `${stlpec} – ${miestnost}`, exact: true })
}

/** Tlačidlo hlavičky stĺpca podľa názvu stĺpca („Zásuvky“, „Zásuvky · sadrokartón“). */
export function hlavickaStlpca(page: Page, nazov: string): Locator {
  return tabulka(page)
    .locator('[data-rz="hlavicka-stlpca"]')
    .filter({ has: page.locator('span', { hasText: new RegExp(`^${nazov.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) })
}

/** Popis v hlavičke stĺpca („25 ks · 743,57 €“) – normalizované medzery. */
export async function popisStlpca(page: Page, nazov: string): Promise<string> {
  return (await hlavickaStlpca(page, nazov).locator('[data-rz="popis-stlpca"]').innerText()).replace(/[\s\u00a0\u202f]+/g, ' ').trim()
}

/** Pätka „Spolu“ všetkých stĺpcov tabuľky. */
export async function spoluStlpcov(page: Page): Promise<number[]> {
  return (await tabulka(page).locator('[data-rz="spolu-stlpca"]').allInnerTexts()).map(Number)
}

/** Editor stĺpca pod mriežkou. */
export function editorStlpca(page: Page): Locator {
  return page.locator('[data-rz="editor-stlpca"]')
}

/** Riadok „Z čoho sa to skladá“ v editore stĺpca. */
export function riadokEditora(page: Page, sucast: string): Locator {
  return editorStlpca(page).locator(`[data-rz="riadok-materialu"][data-sucast="${sucast}"]`)
}

/** Skupiny (sekcie) rozpočtu naživo: [názov, suma] – normalizované medzery. */
export async function sekcieRozpoctu(koren: Locator): Promise<[string, string][]> {
  // textContent – nadpis je verzálkami iba v CSS
  const n = await koren.locator('[data-rz="krok-rozpoctu"] h3 > span:first-child').allTextContents()
  const s = await koren.locator('[data-rz="krok-rozpoctu"] h3 > span:last-child').allTextContents()
  return n.map((x, j) => [x.trim(), (s[j] ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim()] as [string, string])
}

/** Počká, kým je editor otvorený pri stĺpci daného názvu. */
export async function cakajEditor(page: Page, nazov: string): Promise<Locator> {
  const e = editorStlpca(page)
  await expect(e.locator('[data-rz="nazov-stlpca"]')).toHaveText(nazov)
  return e
}
