/**
 * Databázová vrstva pre Harmonogram prác (čítanie/zápis `zakazka.harmonogram` a `nastavenia.harmonogram_sablona`).
 * Iba server.
 */
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/klient'
import { firma, nastavenia, zakazka } from '@/lib/db/schema'
import {
  navrhniHarmonogramZRozpoctu,
  PREDVOLENA_SABLONA_HARMONOGRAMU,
  type HarmonogramZakazky,
  type SablonaHarmonogramu,
  type VstupRozpoctuPreHarmonogram,
} from '@/lib/harmonogram'

/** Načíta firemnú šablónu profesií a nadväzností z `nastavenia.harmonogram_sablona` (fallback = vstavaná šablóna). */
export async function nacitajSablonuHarmonogramuDb(): Promise<{
  sablona: SablonaHarmonogramu
  vlastna: boolean
}> {
  const [riadok] = await db()
    .select({ sablona: nastavenia.harmonogramSablona })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
    .limit(1)
  if (riadok?.sablona && Array.isArray(riadok.sablona.profesie) && riadok.sablona.profesie.length > 0) {
    return { sablona: riadok.sablona, vlastna: true }
  }
  return { sablona: PREDVOLENA_SABLONA_HARMONOGRAMU, vlastna: false }
}

/** Uloží firemnú šablónu profesií a nadväzností do `nastavenia.harmonogram_sablona` (null = obnoviť vstavanú). */
export async function ulozSablonuHarmonogramuDb(sablona: SablonaHarmonogramu | null, pouzivatelId: string): Promise<void> {
  await db()
    .update(nastavenia)
    .set({
      harmonogramSablona: sablona,
      zmenilId: pouzivatelId,
      zmenene: new Date(),
    })
    .where(eq(nastavenia.id, 1))
}

/**
 * Načíta uložený harmonogram zákazky spolu s firemnou šablónou a názvom firmy; ak ešte nie je uložený (`null`),
 * vráti `ulozeny: false` a deterministický návrh vygenerovaný z rozpočtu zákazky.
 */
export async function nacitajHarmonogramZakazkyDb(
  zakazkaId: string,
  rozpocet: VstupRozpoctuPreHarmonogram,
): Promise<{
  harmonogram: HarmonogramZakazky
  ulozeny: boolean
  sablona: SablonaHarmonogramu
  firmaNazov: string | null
}> {
  const [[z], { sablona }] = await Promise.all([
    db()
      .select({
        harmonogram: zakazka.harmonogram,
        firmaNazov: firma.nazov,
      })
      .from(zakazka)
      .leftJoin(firma, eq(zakazka.firmaId, firma.id))
      .where(eq(zakazka.id, zakazkaId))
      .limit(1),
    nacitajSablonuHarmonogramuDb(),
  ])

  if (z?.harmonogram && Array.isArray(z.harmonogram.etapy) && z.harmonogram.etapy.length > 0) {
    return {
      harmonogram: z.harmonogram,
      ulozeny: true,
      sablona,
      firmaNazov: z.firmaNazov ?? null,
    }
  }

  return {
    harmonogram: navrhniHarmonogramZRozpoctu(rozpocet, sablona),
    ulozeny: false,
    sablona,
    firmaNazov: z?.firmaNazov ?? null,
  }
}

/** Uloží harmonogram zákazky do `zakazka.harmonogram`. */
export async function ulozHarmonogramZakazkyDb(
  zakazkaId: string,
  harmonogram: HarmonogramZakazky,
  pouzivatelId: string,
): Promise<boolean> {
  const vysledok = await db()
    .update(zakazka)
    .set({
      harmonogram,
      zmenilId: pouzivatelId,
      zmenene: new Date(),
    })
    .where(eq(zakazka.id, zakazkaId))
    .returning({ id: zakazka.id })
  return vysledok.length > 0
}
