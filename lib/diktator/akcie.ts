'use server'

/**
 * Server Actions pre nástroj Diktátor (`/diktator` a `/sprava/diktator`).
 */
import { desc, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import {
  nacitajStavDiktatoraDb,
  prepniStavKrokuDiktatoraDb,
  ulozNastaveniaDiktatoraDb,
  ulozProjektDiktatoraDb,
  zmazProjektDiktatoraDb,
} from '@/lib/data/diktator'
import { nacitajSablonuHarmonogramuDb } from '@/lib/data/harmonogram'
import { jeUuid } from '@/lib/data/jadro/prevod'
import { nacitajVerziu } from '@/lib/data/jadro/riadky'
import { chyba, type Odpoved } from '@/lib/data/odpovede'
import { db } from '@/lib/db/klient'
import { verziaRozpoctu, zakazka } from '@/lib/db/schema'
import {
  dnesIsoDiktator,
  formatujCisloProjektuDiktatora,
  nastaveniaDiktatoraSchema,
  normalizujCislovanieFirmy,
  posunCislaSchema,
  projektDiktatoraSchema,
  vytvorKrokyZHarmonogramuZakazky,
  vytvorKrokyZoSablony,
  type NastaveniaDiktatora,
  type ProjektDiktatora,
  type StavKrokuDiktatora,
} from '@/lib/diktator'
import { navrhniHarmonogramZRozpoctu, pridajKalendarneDni, vypocitajHarmonogram } from '@/lib/harmonogram'
import { TRASY } from '@/lib/moduly'

/** Uloží (vytvorí alebo upraví) projekt Diktátora + voliteľne posunie číslovanie firmy. */
export async function ulozProjektDiktatora(
  vstup: Omit<ProjektDiktatora, 'vytvorilId' | 'vytvorilMeno' | 'vytvorene' | 'zmenene'>,
  posunCisla?: { dalsieCislo: number; rokSerie: number },
): Promise<Odpoved<{ projekt: ProjektDiktatora; nastavenia?: NastaveniaDiktatora }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!(await smieUpravovat(pouzivatel))) {
    return chyba('pristup', 'Projekty v Diktátorovi smie upravovať iba správca alebo rozpočtár.')
  }
  const overenie = projektDiktatoraSchema.safeParse(vstup)
  if (!overenie.success) {
    return chyba('neplatne', overenie.error.issues[0]?.message ?? 'Údaje projektu nie sú platné.')
  }
  const overenyPosun = posunCislaSchema.safeParse(posunCisla)
  if (!overenyPosun.success) {
    return chyba('neplatne', 'Neplatný posun číslovania.')
  }
  try {
    const vysledok = await ulozProjektDiktatoraDb({
      projekt: overenie.data,
      pouzivatelId: pouzivatel.id,
      pouzivatelMeno: pouzivatel.meno,
      posunCisla: overenyPosun.data,
    })
    revalidatePath(TRASY.diktator)
    revalidatePath(TRASY.dashboard)
    revalidatePath(TRASY.sprava)
    return { ok: true, projekt: vysledok.projekt, nastavenia: vysledok.nastavenia }
  } catch (e) {
    console.error('ulozProjektDiktatora zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Projekt v Diktátorovi sa nepodarilo uložiť.')
  }
}

/** Prepne stav jedného kroku (úlohy) v uloženom projekte Diktátora. */
export async function prepniStavKrokuDiktatora(
  projektId: string,
  krokId: string,
  novyStav: StavKrokuDiktatora,
): Promise<Odpoved<{ projekt: ProjektDiktatora }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!(await smieUpravovat(pouzivatel))) {
    return chyba('pristup', 'Stav krokov smie meniť iba správca alebo rozpočtár.')
  }
  if (!projektId.trim() || !krokId.trim()) {
    return chyba('neplatne', 'Chýba projekt alebo krok.')
  }
  try {
    const projekt = await prepniStavKrokuDiktatoraDb({
      projektId,
      krokId,
      novyStav,
      pouzivatelId: pouzivatel.id,
    })
    if (!projekt) return chyba('neexistuje', 'Projekt sa nenašiel.')
    revalidatePath(TRASY.diktator)
    return { ok: true, projekt }
  } catch (e) {
    console.error('prepniStavKrokuDiktatora zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Nepodarilo sa zmeniť stav kroku.')
  }
}

/** Odstráni projekt Diktátora. */
export async function zmazProjektDiktatora(projektId: string): Promise<Odpoved<{ zmazane: true }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!(await smieUpravovat(pouzivatel))) {
    return chyba('pristup', 'Projekty v Diktátorovi smie mazať iba správca alebo rozpočtár.')
  }
  if (!projektId.trim()) return chyba('neplatne', 'Neplatný projekt.')
  try {
    const ok = await zmazProjektDiktatoraDb(projektId)
    if (!ok) return chyba('neexistuje', 'Projekt sa nenašiel.')
    revalidatePath(TRASY.diktator)
    revalidatePath(TRASY.dashboard)
    revalidatePath(TRASY.sprava)
    return { ok: true, zmazane: true }
  } catch (e) {
    console.error('zmazProjektDiktatora zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Projekt sa nepodarilo odstrániť.')
  }
}

/** Uloží konfiguráciu Diktátora v Správe → Diktátor (iba Admin). */
export async function ulozNastaveniaDiktatora(
  vstup: NastaveniaDiktatora,
): Promise<Odpoved<{ nastavenia: NastaveniaDiktatora }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (pouzivatel.rola !== 'admin') {
    return chyba('pristup', 'Nastavenia Diktátora smie upravovať iba správca.')
  }
  const overenie = nastaveniaDiktatoraSchema.safeParse(vstup)
  if (!overenie.success) {
    return chyba('neplatne', overenie.error.issues[0]?.message ?? 'Nastavenia Diktátora nie sú platné.')
  }
  try {
    await ulozNastaveniaDiktatoraDb(overenie.data, pouzivatel.id)
    revalidatePath('/sprava/diktator')
    revalidatePath(TRASY.diktator)
    revalidatePath(TRASY.sprava)
    return { ok: true, nastavenia: overenie.data }
  } catch (e) {
    console.error('ulozNastaveniaDiktatora zlyhalo:', e instanceof Error ? e.message : e)
    return chyba('chyba', 'Nastavenia Diktátora sa nepodarilo uložiť.')
  }
}

/**
 * Pripraví návrh projektu Diktátora priamo z vybranej zákazky MacGyvera:
 * preberie firmu, číslo (alebo ďalšie číslo z radu firmy), názov, dátumy a kroky z jej Harmonogramu prác (krok 5)
 * alebo automaticky navrhnuté z jej zapnutých konfigurátorov.
 */
export async function pripravProjektZoZakazky(
  zakazkaId: string,
): Promise<Odpoved<{ navrh: ProjektDiktatora; poradiePouzite: number | null; existujuciProjektId: string | null }>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!jeUuid(zakazkaId)) return chyba('neplatne', 'Neplatná zákazka.')

  const [stav, [z], { sablona: harmSablona }] = await Promise.all([
    nacitajStavDiktatoraDb(),
    db()
      .select({
        id: zakazka.id,
        cislo: zakazka.cislo,
        nazov: zakazka.nazov,
        firmaId: zakazka.firmaId,
        zodpovednyId: zakazka.zodpovednyId,
        harmonogram: zakazka.harmonogram,
      })
      .from(zakazka)
      .where(eq(zakazka.id, zakazkaId))
      .limit(1),
    nacitajSablonuHarmonogramuDb(),
  ])

  if (!z) return chyba('neexistuje', 'Zákazka sa nenašla.')

  const existujuci = stav.projekty.find((p) => p.zakazkaId === z.id)
  if (existujuci) {
    return { ok: true, navrh: existujuci, poradiePouzite: null, existujuciProjektId: existujuci.id }
  }

  const dnes = dnesIsoDiktator()
  const aktualnyRok = Number(dnes.slice(0, 4)) || 2026
  const firma = stav.firmy.find((f) => f.id === z.firmaId) ?? stav.firmy[0] ?? null
  const cislovanie = normalizujCislovanieFirmy(stav.nastavenia.cislovaniePodlaFirmy[z.firmaId], firma)
  const sablonaFirmy = stav.nastavenia.sablonyPodlaFirmy[z.firmaId]

  const zodpovednaOsoba =
    stav.osoby.find((o) => o.id === z.zodpovednyId) ??
    stav.osoby.find((o) => o.id === pouzivatel.id) ??
    stav.osoby[0] ??
    null

  let harmonogramZakazky =
    z.harmonogram && Array.isArray(z.harmonogram.etapy) && z.harmonogram.etapy.length > 0 ? z.harmonogram : null

  if (!harmonogramZakazky) {
    const [poslednaVerzia] = await db()
      .select({ id: verziaRozpoctu.id })
      .from(verziaRozpoctu)
      .where(eq(verziaRozpoctu.zakazkaId, z.id))
      .orderBy(desc(verziaRozpoctu.cislo))
      .limit(1)
    if (poslednaVerzia) {
      const nacitana = await nacitajVerziu(db(), poslednaVerzia.id)
      if (nacitana && nacitana.rozpocet.moduly.some((m) => m.zapnuty)) {
        harmonogramZakazky = navrhniHarmonogramZRozpoctu(nacitana.rozpocet, harmSablona, dnes, true)
      }
    }
  }

  let kroky = harmonogramZakazky ? vytvorKrokyZHarmonogramuZakazky(harmonogramZakazky, zodpovednaOsoba) : []
  if (kroky.length === 0 && sablonaFirmy) {
    kroky = vytvorKrokyZoSablony(sablonaFirmy, stav.osoby, zodpovednaOsoba?.id ?? '')
  }

  let startIso = dnes
  let terminIso = pridajKalendarneDni(dnes, 24)
  if (harmonogramZakazky) {
    const vyp = vypocitajHarmonogram(harmonogramZakazky, harmSablona.profesie)
    startIso = vyp.zaciatok
    terminIso = vyp.koniec
  }

  const pouzitCisloZakazky = Boolean(z.cislo.trim())
  const poradie = cislovanie.nulovatRocne && aktualnyRok > cislovanie.rokSerie ? 1 : cislovanie.dalsieCislo
  const cisloProjektu = pouzitCisloZakazky
    ? z.cislo.trim()
    : formatujCisloProjektuDiktatora(cislovanie, poradie, aktualnyRok)

  const terazIso = new Date().toISOString()
  const navrh: ProjektDiktatora = {
    id: `dproj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    firmaId: z.firmaId,
    zakazkaId: z.id,
    cislo: cisloProjektu,
    nazov: z.nazov,
    terminIso,
    startIso,
    smerOverride: harmonogramZakazky ? 'forward' : undefined,
    poznamka: harmonogramZakazky?.poznamka ?? '',
    archivovany: false,
    kroky,
    vytvorilId: pouzivatel.id,
    vytvorilMeno: pouzivatel.meno,
    vytvorene: terazIso,
    zmenene: terazIso,
  }

  return {
    ok: true,
    navrh,
    poradiePouzite: pouzitCisloZakazky ? null : poradie,
    existujuciProjektId: null,
  }
}
