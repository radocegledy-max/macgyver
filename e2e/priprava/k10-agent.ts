import { eq, like } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { agentSkript } from '../../lib/db/schema/agent.ts'
import { nastavenia } from '../../lib/db/schema/nastavenia.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'

/**
 * Príprava E2E panela Agent (kolo k10): skripty firmy priamo v testovacej databáze (bez UI Správy), číslo zákazky
 * pre „otvor <číslo>“ a vypínač AI pre celú aplikáciu. Každá funkcia si otvorí a zatvorí vlastné spojenie.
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

/** Aktívny skript firmy (kroky musia zodpovedať schéme `lib/agent/kroky.ts`); vráti id. */
export async function zalozSkript(s: { nazov: string; frazy?: string[]; popis?: string; kroky: unknown[] }): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [r] = await databaza
      .insert(agentSkript)
      .values({ nazov: s.nazov, popis: s.popis ?? '', frazy: s.frazy ?? [], kroky: s.kroky, povod: 'rucne', aktivny: true })
      .returning({ id: agentSkript.id })
    return (r as { id: string }).id
  })
}

/** Zmaže skripty, ktorých názov začína `zaklad` (úlohy agenta ostanú – skript sa v nich vynuluje). */
export async function upracSkripty(zaklad: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.delete(agentSkript).where(like(agentSkript.nazov, `${zaklad.replace(/[\\%_]/g, (z) => `\\${z}`)}%`))
  })
}

/** Číslo zákazky („2026-004“) – príkaz „otvor <číslo>“. */
export async function cisloZakazky(id: string): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza.select({ cislo: zakazka.cislo }).from(zakazka).where(eq(zakazka.id, id))
    if (!z) throw new Error('Zákazka neexistuje.')
    return z.cislo
  })
}

/** AI pre celú aplikáciu (Správa → AI) zapnutá / vypnutá. */
export async function nastavAiAplikacie(zapnute: boolean): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.update(nastavenia).set({ aiZapnute: zapnute }).where(eq(nastavenia.id, 1))
  })
}
