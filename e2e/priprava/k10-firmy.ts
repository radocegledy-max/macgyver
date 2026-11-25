import type { Locator, Page } from '@playwright/test'
import { and, eq } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { firma } from '../../lib/db/schema/firma.ts'
import { verziaRozpoctu } from '../../lib/db/schema/rozpocet.ts'
import { cislovanieZakazok, zakazka } from '../../lib/db/schema/zakazka.ts'

/**
 * Pomocníci E2E kola k10 – firmy: platiteľ DPH a vlastné číslovanie každej firmy. Firmy pripravuje `pripravFirmy`
 * (`e2e/priprava/k9-zakazka.ts` – predvolená bez predpony, ďalšie s návrhom z názvu), po teste `obnovNastavenia`
 * (`e2e/priprava/databaza.ts`) vráti jedinú predvolenú firmu – platiteľ DPH, bez predpony.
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

/** Tento rok v Europe/Bratislava (rok v čísle novej zákazky). */
export const ROK = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bratislava', year: 'numeric' }).format(new Date()))

/** Platiteľ DPH firmy priamo v databáze (ako by ho zmenil Admin v Správe). */
export async function nastavPlatitela(firmaId: string, platitelDph: boolean): Promise<void> {
  await sDatabazou((databaza) => databaza.update(firma).set({ platitelDph }).where(eq(firma.id, firmaId)))
}

/** Predpona čísla firmy priamo v databáze. */
export async function nastavPredponu(firmaId: string, predponaCisla: string): Promise<void> {
  await sDatabazou((databaza) => databaza.update(firma).set({ predponaCisla }).where(eq(firma.id, firmaId)))
}

/** Firma (predpona, platiteľ) priamo z databázy. */
export async function firmaZDb(firmaId: string): Promise<{ predponaCisla: string; platitelDph: boolean; ponukaUvod: string; ponukaPlatnostDni: number } | null> {
  return sDatabazou(async (databaza) => {
    const [f] = await databaza
      .select({ predponaCisla: firma.predponaCisla, platitelDph: firma.platitelDph, ponukaUvod: firma.ponukaUvod, ponukaPlatnostDni: firma.ponukaPlatnostDni })
      .from(firma)
      .where(eq(firma.id, firmaId))
    return f ?? null
  })
}

/** Id firmy podľa názvu (firma založená cez UI). */
export async function firmaPodlaNazvu(nazov: string): Promise<string | null> {
  return sDatabazou(async (databaza) => (await databaza.select({ id: firma.id }).from(firma).where(eq(firma.nazov, nazov)))[0]?.id ?? null)
}

/** Posledné pridelené poradie radu predpony v tomto roku (rad bez záznamu = 0). */
export async function poslednePoradie(predpona: string): Promise<number> {
  return sDatabazou(async (databaza) => {
    const [r] = await databaza
      .select({ p: cislovanieZakazok.posledne })
      .from(cislovanieZakazok)
      .where(and(eq(cislovanieZakazok.predpona, predpona), eq(cislovanieZakazok.rok, ROK)))
    return r?.p ?? 0
  })
}

/** Číslo zákazky „AB-2026-001“ / „2026-014“. */
export async function cisloZakazkyZDb(zakazkaId: string): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza.select({ cislo: zakazka.cislo }).from(zakazka).where(eq(zakazka.id, zakazkaId))
    if (!z) throw new Error('Zákazka neexistuje.')
    return z.cislo
  })
}

/** Čísla ponúk verzií zákazky (uložené pri odoslaní; rozpracovaná null) podľa čísla verzie. */
export async function cislaPonukZDb(zakazkaId: string): Promise<(string | null)[]> {
  return sDatabazou(async (databaza) =>
    (
      await databaza
        .select({ c: verziaRozpoctu.cisloPonuky })
        .from(verziaRozpoctu)
        .where(eq(verziaRozpoctu.zakazkaId, zakazkaId))
        .orderBy(verziaRozpoctu.cislo)
    ).map((v) => v.c),
  )
}

/** Číslo v rade predpony ako trigger: „AB-2026-001“, bez predpony „2026-001“. */
export function cislo(predpona: string, poradie: number): string {
  return `${predpona ? `${predpona}-` : ''}${ROK}-${String(poradie).padStart(3, '0')}`
}

/** Súčty Ponuky: jedna suma „Spolu“ (neplatiteľ DPH), veta pri nej. */
export function suctyNeplatitela(page: Page): { spolu: Locator; veta: Locator } {
  return { spolu: page.locator('[data-rz="spolu"]'), veta: page.locator('[data-rz="neplatitel-dph"]').filter({ visible: true }) }
}
