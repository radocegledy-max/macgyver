import { expect, type Locator, type Page } from '@playwright/test'
import { pockajNaHydrataciu } from './hydratacia'
import { zalozZakazku } from './k4'
import { nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7'
import { rozpocetZakazky } from './plan'

/**
 * Príprava E2E integrácií dynamického konfigurátora (kolo k7, balík B4 – tabuľkový pohľad, skoky, paleta, asistent):
 *
 * ```ts
 * const id = await zalozVzorSVolbami(nazovZakazky('K7 integrácie', testInfo))   // 51 pôvodných + 30 generovaných riadkov
 * const id = await zalozSVolbami(nazovZakazky('K7 integrácie', testInfo))       // iba 30 generovaných (2 bez ceny)
 * await otvorTabulku(page)                                                      // ?pohlad=tabulka, všetky sekcie otvorené
 * ```
 *
 * Voľby sú rýchly štart „Kompletná rekonštrukcia“ na 7 miestnostiach ukážky (`nastavVolbyModulu` – tá istá cesta
 * ako z rozhrania: zosúladenie a strážca). Upratanie: `upracZakazky(zaklad)` z `./k4`.
 */

/** Kópia vzorovej zákazky (51 pôvodných položiek v module 01, 7 miestností) s Kompletnou rekonštrukciou. */
export async function zalozVzorSVolbami(nazov: string): Promise<string> {
  const id = await zalozZakazku(nazov, { vzor: true })
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  return id
}

/** Prázdna zákazka so 7 miestnosťami ukážky a Kompletnou rekonštrukciou (iba generované riadky, 2 bez ceny). */
export async function zalozSVolbami(nazov: string): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov)
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  return id
}

/** Zmení formát prvého výskytu dlažby (voľba parametra – generátor premenuje a preceňuje riadky dlažby). */
export async function zmenFormatDlazby(zakazkaId: string, format: string): Promise<void> {
  await nastavVolbyModulu(zakazkaId, 'stavba-praca', (konfig) => {
    const dlazba = konfig.dlazdice.dlazba
    const prvy = dlazba?.vyskyty[0]
    if (!dlazba || !prvy) throw new Error('Zákazka nemá výskyt dlažby.')
    dlazba.vyskyty[0] = { ...prvy, parametre: { ...prvy.parametre, format } }
    return konfig
  })
}

/** Položka modulu 01 v databáze podľa začiatku predmetu; `generovana` = iba riadok z volieb (alebo iba pôvodný). */
export async function polozkaStavby(zakazkaId: string, predmet: string, generovana: boolean) {
  const r = await rozpocetZakazky(zakazkaId)
  const p = r.moduly.find((m) => m.kod === 'stavba-praca')?.polozky.find((x) => x.predmet.startsWith(predmet) && (x.konfigKluc !== null) === generovana)
  if (!p) throw new Error(`Položka „${predmet}“ (${generovana ? 'generovaná' : 'pôvodná'}) v module 01 nie je.`)
  return p
}

/** Tabuľkový pohľad modulu 01 (priamou adresou – po prepnutí na nové ovládanie je v ponuke ⋯ dynamického modulu). */
export async function otvorTabulku(page: Page): Promise<void> {
  await page.goto('/modul/stavba-praca?pohlad=tabulka')
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toHaveAttribute('data-pohlad', 'tabulka')
  const zavrete = page.locator('section[data-sec] > h3 > button[aria-expanded="false"]')
  while ((await zavrete.count()) > 0) await zavrete.first().click()
}

/** Riadok tabuľky podľa začiatku predmetu: generovaný (`data-generovany`) alebo pôvodný. */
export function riadokTabulky(page: Page, predmet: string, generovany: boolean): Locator {
  const riadky = page.locator(generovany ? '[data-row][data-generovany]' : '[data-row]:not([data-generovany])')
  return riadky.filter({ has: page.locator(':scope > div > div > p:first-child', { hasText: new RegExp(`^${predmet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) })
}
