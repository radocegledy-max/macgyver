import { eq, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { pouzivatel } from '../../lib/db/schema/auth.ts'
import { nacitajVerziuVTransakcii } from '../../lib/data/jadro/riadky.ts'
import { ulozDavkuDb } from '../../lib/data/jadro/ukladanie.ts'
import { poslednaVerzia } from '../../lib/data/jadro/zakazky.ts'
import { dotknuteEntity, novaPolozka, type Davka, type Operacia } from '../../lib/operacie/index.ts'
import { POUZIVATELIA_E2E } from './stav.ts'

/**
 * Príprava E2E kola k12 (`e2e/k12-suvislosti-prace.spec.ts`) priamo v testovacej DB, bez UI: počet návrhov AI zákazky
 * („Pridať prácu“ žiadny nevytvorí) a ručná položka v konfigurátore z cenníka (súvislosť, ktorá má „Pridať položku“)
 * – uložená tou istou cestou ako z rozhrania (`ulozDavkuDb`, v mene admina E2E).
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k12' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Počet návrhov AI (všetkých stavov) vo verziách zákazky. */
export async function pocetNavrhovAi(zakazkaId: string): Promise<number> {
  return sDatabazou(async (databaza) => {
    const r = await databaza.execute<{ n: number }>(
      sql`select count(*)::int as n from ai_navrh n join verzia_rozpoctu v on v.id = n.verzia_id where v.zakazka_id = ${zakazkaId}`,
    )
    return r.rows[0]?.n ?? 0
  })
}

/**
 * Pridá ručnú položku (bez ceny; predvolene bez množstva) na koniec prvej sekcie modulu `kod` poslednej verzie zákazky.
 * Súvislosť spustí iba položka s množstvom (kolo k19 C9) – `mnozstvo` ho dá.
 */
export async function pridajRucnuPolozku(zakazkaId: string, kod: string, predmet: string, mnozstvo: string | null = null): Promise<void> {
  await sDatabazou(async (databaza) => {
    const [u] = await databaza.select({ id: pouzivatel.id }).from(pouzivatel).where(eq(pouzivatel.email, POUZIVATELIA_E2E.admin.email))
    if (!u) throw new Error('Používateľ E2E admin v databáze nie je (globálna príprava).')
    const stav = await databaza.transaction(async (tx) => {
      const verzia = await poslednaVerzia(tx, zakazkaId)
      if (!verzia) throw new Error('Zákazka nemá verziu.')
      const s = await nacitajVerziuVTransakcii(tx, verzia.id)
      if (!s) throw new Error('Verzia neexistuje.')
      return s
    })
    const modul = stav.rozpocet.moduly.find((m) => m.kod === kod)
    if (!modul) throw new Error(`Modul ${kod} vo verzii nie je.`)
    const operacie: Operacia[] = []
    let sekciaId = [...modul.sekcie].sort((a, b) => a.poradie - b.poradie)[0]?.id
    if (!sekciaId) {
      sekciaId = randomUUID()
      operacie.push({ typ: 'sekcia.pridaj', modul: kod, sekcia: { id: sekciaId, nazov: 'Ostatné' } })
    }
    operacie.push({ typ: 'polozka.pridaj', modul: kod, sekciaId, polozka: novaPolozka(randomUUID(), { predmet, mnozstvo }) })
    const ocakavaneVerzie = Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, stav.verzieRiadkov[k] ?? null]))
    const davka: Davka = { id: randomUUID(), verziaRozpoctuId: stav.verzia.id, operacie, ocakavaneVerzie, zdroj: 'rucne', spatZnova: null, navrhId: null }
    const v = await ulozDavkuDb(databaza, davka, u.id)
    if (!v.ok) throw new Error(`Položka sa neuložila: ${'sprava' in v ? v.sprava : v.dovod}`)
  })
}
