'use server'

/**
 * Server Actions pre Harmonogram prác (krok 5 zákazky) a Správu → Harmonogram a profesie.
 */
import { revalidatePath } from 'next/cache'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajHarmonogramZakazkyDb, ulozHarmonogramZakazkyDb, ulozSablonuHarmonogramuDb } from '@/lib/data/harmonogram'
import { jeUuid } from '@/lib/data/jadro/prevod'
import { chyba, type Odpoved } from '@/lib/data/odpovede'
import {
  harmonogramZakazkySchema,
  PREDVOLENA_SABLONA_HARMONOGRAMU,
  sablonaHarmonogramuSchema,
  type HarmonogramZakazky,
  type SablonaHarmonogramu,
} from '@/lib/harmonogram'
import { TRASY } from '@/lib/moduly'

/** Uloží harmonogram prác pre konkrétnu zákazku (Admin alebo Rozpočtár). */
export async function ulozHarmonogramZakazky(
  zakazkaId: string,
  vstup: HarmonogramZakazky,
): Promise<Odpoved<{ harmonogram: HarmonogramZakazky }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!(await smieUpravovat(pouzivatel))) {
    return chyba('pristup', 'Harmonogram smie upravovať iba správca alebo rozpočtár.')
  }
  if (!jeUuid(zakazkaId)) {
    return chyba('neplatne', 'Neplatná zákazka.')
  }
  const overenie = harmonogramZakazkySchema.safeParse(vstup)
  if (!overenie.success) {
    const issue = overenie.error.issues[0]
    return chyba('neplatne', issue?.message ?? 'Údaje harmonogramu nie sú platné.')
  }
  try {
    const ulozene = await ulozHarmonogramZakazkyDb(zakazkaId, overenie.data, pouzivatel.id)
    if (!ulozene) return chyba('neexistuje', 'Zákazka sa nenašla.')
    revalidatePath(TRASY.harmonogram)
    return { ok: true, harmonogram: overenie.data }
  } catch (e) {
    console.error('ulozHarmonogramZakazky zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Harmonogram sa nepodarilo uložiť. Skúste to znova.')
  }
}

/** Uloží firemný číselník profesií a šablónu etáp harmonogramu v Správe (iba Admin). */
export async function ulozSablonuHarmonogramu(
  vstup: SablonaHarmonogramu,
): Promise<Odpoved<{ sablona: SablonaHarmonogramu }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (pouzivatel.rola !== 'admin') {
    return chyba('pristup', 'Číselník profesií a šablónu harmonogramu smie meniť iba správca.')
  }
  const overenie = sablonaHarmonogramuSchema.safeParse(vstup)
  if (!overenie.success) {
    const issue = overenie.error.issues[0]
    return chyba('neplatne', issue?.message ?? 'Šablóna harmonogramu nie sú platné údaje.')
  }
  try {
    await ulozSablonuHarmonogramuDb(overenie.data, pouzivatel.id)
    revalidatePath('/sprava/harmonogram')
    revalidatePath(TRASY.harmonogram)
    return { ok: true, sablona: overenie.data }
  } catch (e) {
    console.error('ulozSablonuHarmonogramu zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Šablónu harmonogramu sa nepodarilo uložiť.')
  }
}

/** Obnoví predvolený firemný číselník profesií a šablónu nadväzností (iba Admin). */
export async function obnovPredvolenuSablonuHarmonogramu(): Promise<Odpoved<{ sablona: SablonaHarmonogramu }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (pouzivatel.rola !== 'admin') {
    return chyba('pristup', 'Predvolenú šablónu smie obnoviť iba správca.')
  }
  try {
    await ulozSablonuHarmonogramuDb(null, pouzivatel.id)
    revalidatePath('/sprava/harmonogram')
    revalidatePath(TRASY.harmonogram)
    return { ok: true, sablona: PREDVOLENA_SABLONA_HARMONOGRAMU }
  } catch (e) {
    console.error('obnovPredvolenuSablonuHarmonogramu zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Predvolenú šablónu sa nepodarilo obnoviť.')
  }
}

/** Pomocné načítanie aktuálneho harmonogramu (používa sa napr. pri obnove stavu). */
export async function nacitajHarmonogramAkcia(
  zakazkaId: string,
): Promise<Odpoved<{ harmonogram: HarmonogramZakazky }>> {
  await vyzadujPouzivatela()
  if (!jeUuid(zakazkaId)) return chyba('neplatne', 'Neplatná zákazka.')
  const data = await nacitajHarmonogramZakazkyDb(zakazkaId, { moduly: [] })
  return { ok: true, harmonogram: data.harmonogram }
}
