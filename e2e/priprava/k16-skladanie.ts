import { expect, type Locator, type Page } from '@playwright/test'
import { zapniDlazdicu } from '../../lib/konfigurator/dynamicky/akcie.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7.ts'

/**
 * Príprava E2E kola k16 B1 (`e2e/k16-skladanie-podlaha.spec.ts`) – konfigurátor 05 Podlaha v zákazke:
 *
 * ```ts
 * const id = await zalozZakazku05(nazovZakazky('K16 skladanie podlaha', testInfo))   // 7 miestností vzoru 01, 01 s plávajúcou
 * await otvorZakazku(page, id); await otvorDynamicky(page, undefined, 'podlaha')
 * await karta(page, 'laminat').click()
 * ```
 *
 * Miestnosti majú rozmery vzoru 01 (`MIESTNOSTI_VZORU_01` – Obývačka 5,2 × 4,2, Chodba s 5 dverami; zlatá sada
 * docs/KONFIGURATOR-PODLAHA.md §3.5), nie šablóny Správy. Konfigurátor 01 má plávajúcu podlahu (laminát) v predvolených
 * miestnostiach dlaždice – Obývačka, Spálňa, Detská izba a Chodba (prepojenie 05). Lokátory podľa `data-rz`
 * (`KartyVolieb`, `EditorKarty`, `KamPojde`, `PasPrepojenia`, `TeloDoplnku`, `RozpocetNazivo`).
 */

/**
 * Prázdna zákazka so 7 miestnosťami vzoru 01, zapnutými 01 a 05; s `pokladka` (predvolene) má 01 plávajúcu podlahu
 * (laminát) v Obývačke, Spálni, Detskej izbe a Chodbe – 05 je bez volieb (prvý klik ich zapíše).
 */
export async function zalozZakazku05(nazov: string, { pokladka = true }: { pokladka?: boolean } = {}): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, ['stavba-praca', 'podlaha'])
  if (pokladka) {
    await nastavVolbyModulu(id, 'stavba-praca', (konfig, { definicia, rozpocet, noveId }) =>
      zapniDlazdicu({ definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }, konfig, 'plavajuca').konfig,
    )
  }
  return id
}

/** Karta voľby podlahy (`button` – „Pridať“ / pridaná s `aria-expanded`). */
export function karta(page: Page, volba: string): Locator {
  return page.locator(`[data-rz="karta"][data-volba="${volba}"]`)
}

/** Blok výskytu podlahy s voľbou karty (`data-volba`). */
export function blok(page: Page, volba: string): Locator {
  return page.locator(`[data-rz="pridane-karty"] [data-rz="vyskyt"][data-volba="${volba}"]`)
}

/** Otvorený blok (telo „Kam pôjde“, rezerva, „Z čoho sa to skladá“). */
export function teloBloku(page: Page): Locator {
  return page.locator('[data-rz="pridane-karty"] [data-rz="editor-vyskytu"]')
}

/** Čip miestnosti v „Kam pôjde“ otvoreného bloku. */
export function cipKam(page: Page, kod: string): Locator {
  return teloBloku(page).locator(`[data-rz="kam-miestnost"][data-kod="${kod}"]`)
}

/** Čip návrhu „Naraz:“ otvoreného bloku (`izby`, `byt`, `pokladka`). */
export function cipNaraz(page: Page, id: string): Locator {
  return teloBloku(page).locator(`[data-rz="naraz-navrh"][data-kod="${id}"]`)
}

/** Dlaždica kroku 2 (`podlozka`, `sokel`, `prechod`). */
export function doplnok(page: Page, id: string): Locator {
  return page.locator(`[data-rz="dlazdica"][data-dlazdica="${id}"]`)
}

/** Skupiny rozpočtu naživo: [názov, suma] a riadky [predmet, „odkiaľ“]. */
export async function rozpocet05(koren: Locator): Promise<{ sekcie: [string, string][]; riadky: [string, string][] }> {
  const norm = (t: string) => t.replace(/[\s  ]+/g, ' ').trim()
  const n = await koren.locator('[data-rz="krok-rozpoctu"] h3 > span:first-child').allTextContents()
  const s = await koren.locator('[data-rz="krok-rozpoctu"] h3 > span:last-child').allTextContents()
  const riadky = koren.locator('[data-rz="krok-rozpoctu"] [data-rz="riadok-rozpoctu"]')
  const pocet = await riadky.count()
  const out: [string, string][] = []
  for (let i = 0; i < pocet; i++) {
    const r = riadky.nth(i)
    const predmet = norm((await r.locator('span').first().textContent()) ?? '')
    const odkial = (await r.locator('[data-rz="odkial"]').count()) > 0 ? norm((await r.locator('[data-rz="odkial"]').textContent()) ?? '') : ''
    out.push([predmet, odkial])
  }
  return { sekcie: n.map((x, j) => [x.trim(), norm(s[j] ?? '')] as [string, string]), riadky: out }
}

/** Počká, kým je otvorený blok voľby. */
export async function cakajBlok(page: Page, volba: string): Promise<Locator> {
  const b = blok(page, volba)
  await expect(b).toHaveAttribute('data-otvoreny')
  return b
}
