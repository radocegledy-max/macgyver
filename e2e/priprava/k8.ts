import type { Locator, Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { katalogPolozka } from '../../lib/db/schema/katalog.ts'

/**
 * Pomocníci E2E kola k8 – krok 2 ponúka prázdne polia iba tých bežných výmer, ktoré potrebuje zapnutý konfigurátor bez
 * definície (`bezneVymeryKroku`): `e2e/k8-vymery.spec.ts`, `e2e/k4-vymery.spec.ts`.
 *
 * ```ts
 * modulyBezDefinicie([GENERICKY])   // od k17 má definíciu aj 18 – bez nej iba takto (bez-definicie.ts)
 * const zmaz = await docasnaPolozkaCennika({ nazov: 'K8 farba', modulKod: GENERICKY, vazba: 'malba_biela' })   // GENERICKY z k4-skladanie
 * try { … } finally { await zmaz() }
 * await expect(boxVymer(page)).toHaveCount(0)
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k8' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/**
 * Dočasná aktívna položka cenníka konfigurátora `modulKod` (bez definície) s predvolenou väzbou na bežnú výmeru `vazba`
 * – zmena, ktorú inak robí Admin v Správe → Cenník. Konfigurátor tak výmeru potrebuje a krok 2 ju (aj s operandmi
 * odvodenej) ponúkne ako pole. Zvyšok z prerušeného behu s tým istým názvom najprv zmaže. Vráti funkciu, ktorá
 * položku zmaže.
 */
export async function docasnaPolozkaCennika(p: { nazov: string; modulKod: string; vazba: string; mj?: string }): Promise<() => Promise<void>> {
  const id = await sDatabazou(async (databaza) => {
    await databaza.delete(katalogPolozka).where(eq(katalogPolozka.nazov, p.nazov))
    const [r] = await databaza
      .insert(katalogPolozka)
      .values({ nazov: p.nazov, mj: p.mj ?? 'm2', modulKod: p.modulKod, predvolenaVazba: p.vazba })
      .returning({ id: katalogPolozka.id })
    return r!.id
  })
  return () =>
    sDatabazou(async (databaza) => {
      await databaza.delete(katalogPolozka).where(eq(katalogPolozka.id, id))
    })
}

/** Box „Ďalšie výmery“ kroku 2 (polia výmer a odvodené výmery); zákazka, ktorá žiadne výmery nepotrebuje, ho nemá. */
export function boxVymer(page: Page): Locator {
  return page.locator('[data-rz="box-vymer"]')
}
