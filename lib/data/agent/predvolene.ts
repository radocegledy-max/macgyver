/**
 * Predvolené hodnoty konfigurátorov zo Správy (prirážka, poznámky, termín, splátky) – skript zo zákazky nesie iba to,
 * čo sa od nich líši, a zvyklosti navrhujú ich zmenu. Chýbajúci riadok `nastavenie_modulu` = prirážka z Nastavení
 * a prázdne texty (ako nová zákazka).
 */
import { eq } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { nastavenia, nastavenieModulu } from '@/lib/db/schema'
import type { PredvoleneKonfiguratora } from '@/lib/agent/zo-zakazky'
import { kanonicke } from '../jadro/prevod'
import { MODULY } from '@/lib/moduly'

const PRAZDNY_TERMIN = { rezim: 'dohoda' as const, od: null, do: null, text: '' }

export async function predvoleneKonfiguratorovDb(tx: DbAleboTransakcia): Promise<Record<string, PredvoleneKonfiguratora>> {
  const [n] = await tx.select({ prirazka: nastavenia.predvolenaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  const spolocna = kanonicke(n?.prirazka ?? '0.2')
  const riadky = await tx.select().from(nastavenieModulu)
  const out: Record<string, PredvoleneKonfiguratora> = {}
  for (const m of MODULY) {
    const r = riadky.find((x) => x.modulKod === m.kod)
    out[m.kod] = {
      prirazka: r?.predvolenaPrirazka !== null && r?.predvolenaPrirazka !== undefined ? kanonicke(r.predvolenaPrirazka) : spolocna,
      poznamky: r ? [...r.predvolenePoznamky] : [],
      termin: r ? { ...PRAZDNY_TERMIN, ...r.predvolenyTermin } : { ...PRAZDNY_TERMIN },
      platby: r ? r.predvolenePlatby.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost })) : [],
    }
  }
  return out
}
