import { expect, type Locator, type Page } from '@playwright/test'
import { zapniDlazdicu } from '../../lib/konfigurator/dynamicky/akcie.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7.ts'
import { editor } from './k7-skladanie.ts'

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
