/**
 * Databázová vrstva pre nástroj Diktátor (čítanie/zápis `diktator_projekt` a `nastavenia.diktator_nastavenia`).
 * Iba server.
 */
import { asc, desc, eq, isNull } from 'drizzle-orm'
import { db } from '@/lib/db/klient'
import { diktatorProjekt, firma, nastavenia, pouzivatel, zakazka } from '@/lib/db/schema'
import {
  normalizujCislovanieFirmy,
  normalizujKrokProjektu,
  normalizujNastaveniaDiktatora,
  type FirmaDiktatora,
  type KrokProjektuDiktatora,
  type NastaveniaDiktatora,
  type OsobaDiktatora,
  type ProjektDiktatora,
  type StavKrokuDiktatora,
  type ZakazkaPreDiktator,
} from '@/lib/diktator'

export type StavDiktatoraDb = {
  nastavenia: NastaveniaDiktatora
  projekty: ProjektDiktatora[]
  firmy: FirmaDiktatora[]
  osoby: OsobaDiktatora[]
  zakazky: ZakazkaPreDiktator[]
}

const NAZOV_ROLY: Record<string, string> = {
  admin: 'Správca',
  rozpoctar: 'Rozpočtár',
  citatel: 'Len na čítanie',
}

function mapujRiadokProjektu(r: typeof diktatorProjekt.$inferSelect): ProjektDiktatora {
  const kroky: KrokProjektuDiktatora[] = Array.isArray(r.kroky)
    ? r.kroky
        .map((k, idx) => normalizujKrokProjektu(k, idx))
        .filter((k): k is KrokProjektuDiktatora => k !== null)
    : []
  return {
    id: r.id,
    firmaId: r.firmaId,
    zakazkaId: r.zakazkaId ?? null,
    cislo: r.cislo,
    nazov: r.nazov,
    terminIso: r.terminIso,
    startIso: r.startIso,
    smerOverride: r.smer ?? undefined,
    rezimDniOverride: r.rezimDni ?? undefined,
    poznamka: r.poznamka,
    archivovany: r.archivovany,
    kroky,
    vytvorilId: r.vytvorilId ?? '',
    vytvorilMeno: r.vytvorilMeno,
    vytvorene: r.vytvorene.toISOString(),
    zmenene: r.zmenene.toISOString(),
  }
}

/** Načíta kompletný stav Diktátora (nastavenia, projekty, firmy, používatelia + externé osoby, aktívne zákazky). */
export async function nacitajStavDiktatoraDb(): Promise<StavDiktatoraDb> {
  const [nastaveniaRiadky, firmyRiadky, pouzivateliaRiadky, projektyRiadky, zakazkyRiadky] = await Promise.all([
    db()
      .select({ diktatorNastavenia: nastavenia.diktatorNastavenia })
      .from(nastavenia)
      .where(eq(nastavenia.id, 1))
      .limit(1),
    db()
      .select({
        id: firma.id,
        nazov: firma.nazov,
        predponaCisla: firma.predponaCisla,
        aktivna: firma.aktivna,
        predvolena: firma.predvolena,
      })
      .from(firma)
      .orderBy(asc(firma.poradie), asc(firma.nazov)),
    db()
      .select({
        id: pouzivatel.id,
        meno: pouzivatel.name,
        email: pouzivatel.email,
        rola: pouzivatel.role,
        deaktivovany: pouzivatel.banned,
      })
      .from(pouzivatel)
      .where(eq(pouzivatel.banned, false))
      .orderBy(asc(pouzivatel.name)),
    db().select().from(diktatorProjekt).orderBy(desc(diktatorProjekt.zmenene)),
    db()
      .select({
        id: zakazka.id,
        cislo: zakazka.cislo,
        nazov: zakazka.nazov,
        firmaId: zakazka.firmaId,
        stav: zakazka.stav,
        harmonogram: zakazka.harmonogram,
      })
      .from(zakazka)
      .where(isNull(zakazka.archivovanaKedy))
      .orderBy(desc(zakazka.zmenene))
      .limit(150),
  ])

  const firmy: FirmaDiktatora[] = firmyRiadky.map((f) => ({
    id: f.id,
    nazov: f.nazov || 'Predvolená firma',
    predponaCisla: f.predponaCisla,
    aktivna: f.aktivna,
    predvolena: f.predvolena,
  }))

  const normNastavenia = normalizujNastaveniaDiktatora(nastaveniaRiadky[0]?.diktatorNastavenia, firmy)

  const interniPouzivatelia: OsobaDiktatora[] = pouzivateliaRiadky.map((p) => ({
    id: p.id,
    meno: p.meno,
    email: p.email,
    funkcia: NAZOV_ROLY[p.rola] ?? p.rola,
    externe: false,
  }))

  const osoby: OsobaDiktatora[] = [...interniPouzivatelia, ...normNastavenia.externeOsoby]

  const projekty = projektyRiadky.map(mapujRiadokProjektu)

  const zakazky: ZakazkaPreDiktator[] = zakazkyRiadky.map((z) => ({
    id: z.id,
    cislo: z.cislo,
    nazov: z.nazov,
    firmaId: z.firmaId,
    stav: z.stav,
    maHarmonogram: Boolean(z.harmonogram && Array.isArray(z.harmonogram.etapy) && z.harmonogram.etapy.length > 0),
  }))

  return {
    nastavenia: normNastavenia,
    projekty,
    firmy,
    osoby,
    zakazky,
  }
}

/** Načíta jeden projekt Diktátora podľa ID (napr. pre PDF export). */
export async function nacitajProjektDiktatoraDb(id: string): Promise<{
  projekt: ProjektDiktatora
  firma: FirmaDiktatora | null
  nastavenia: NastaveniaDiktatora
  osoby: OsobaDiktatora[]
} | null> {
  const stav = await nacitajStavDiktatoraDb()
  const projekt = stav.projekty.find((p) => p.id === id)
  if (!projekt) return null
  return {
    projekt,
    firma: stav.firmy.find((f) => f.id === projekt.firmaId) ?? null,
    nastavenia: stav.nastavenia,
    osoby: stav.osoby,
  }
}

/** Rýchly počet aktívnych projektov Diktátora pre Dashboard a Správu (odolný voči chýbajúcej tabuľke). */
export async function pocetAktivnychProjektovDiktatoraDb(): Promise<{ aktivne: number; vsetky: number }> {
  try {
    const riadky = await db()
      .select({ archivovany: diktatorProjekt.archivovany })
      .from(diktatorProjekt)
    const aktivne = riadky.filter((r) => !r.archivovany).length
    return { aktivne, vsetky: riadky.length }
  } catch {
    return { aktivne: 0, vsetky: 0 }
  }
}

/** Uloží konfiguráciu Diktátora do `nastavenia.diktator_nastavenia`. */
export async function ulozNastaveniaDiktatoraDb(
  vstup: NastaveniaDiktatora,
  pouzivatelId: string,
): Promise<void> {
  await db()
    .update(nastavenia)
    .set({
      diktatorNastavenia: vstup,
      zmenilId: pouzivatelId,
      zmenene: new Date(),
    })
    .where(eq(nastavenia.id, 1))
}

/** Uloží (vloží alebo aktualizuje) projekt Diktátora a voliteľne posunie poradové číslo firmy. */
export async function ulozProjektDiktatoraDb(vstup: {
  projekt: Omit<ProjektDiktatora, 'vytvorilId' | 'vytvorilMeno' | 'vytvorene' | 'zmenene'>
  pouzivatelId: string
  pouzivatelMeno: string
  posunCisla?: { dalsieCislo: number; rokSerie: number }
}): Promise<{ projekt: ProjektDiktatora; nastavenia?: NastaveniaDiktatora }> {
  const teraz = new Date()
  const { projekt: p, pouzivatelId, pouzivatelMeno, posunCisla } = vstup

  return db().transaction(async (tx) => {
    const [ulozene] = await tx
      .insert(diktatorProjekt)
      .values({
        id: p.id,
        firmaId: p.firmaId,
        zakazkaId: p.zakazkaId ?? null,
        cislo: p.cislo,
        nazov: p.nazov,
        terminIso: p.terminIso,
        startIso: p.startIso,
        smer: p.smerOverride ?? null,
        rezimDni: p.rezimDniOverride ?? null,
        poznamka: p.poznamka,
        archivovany: p.archivovany,
        kroky: p.kroky,
        vytvorilId: pouzivatelId,
        vytvorilMeno: pouzivatelMeno,
        vytvorene: teraz,
        zmenene: teraz,
        zmenilId: pouzivatelId,
      })
      .onConflictDoUpdate({
        target: diktatorProjekt.id,
        set: {
          firmaId: p.firmaId,
          zakazkaId: p.zakazkaId ?? null,
          cislo: p.cislo,
          nazov: p.nazov,
          terminIso: p.terminIso,
          startIso: p.startIso,
          smer: p.smerOverride ?? null,
          rezimDni: p.rezimDniOverride ?? null,
          poznamka: p.poznamka,
          archivovany: p.archivovany,
          kroky: p.kroky,
          zmenene: teraz,
          zmenilId: pouzivatelId,
        },
      })
      .returning()

    let aktualizovaneNastavenia: NastaveniaDiktatora | undefined
    if (posunCisla) {
      const [nastRiadok] = await tx
        .select({ diktatorNastavenia: nastavenia.diktatorNastavenia })
        .from(nastavenia)
        .where(eq(nastavenia.id, 1))
        .limit(1)
      const firmyRiadky = await tx
        .select({
          id: firma.id,
          nazov: firma.nazov,
          predponaCisla: firma.predponaCisla,
          aktivna: firma.aktivna,
          predvolena: firma.predvolena,
        })
        .from(firma)
      const firmyList: FirmaDiktatora[] = firmyRiadky.map((f) => ({
        id: f.id,
        nazov: f.nazov || 'Predvolená firma',
        predponaCisla: f.predponaCisla,
        aktivna: f.aktivna,
        predvolena: f.predvolena,
      }))
      const norm = normalizujNastaveniaDiktatora(nastRiadok?.diktatorNastavenia, firmyList)
      const cielFirma = firmyList.find((f) => f.id === p.firmaId) ?? null
      const aktCislo = normalizujCislovanieFirmy(norm.cislovaniePodlaFirmy[p.firmaId], cielFirma)
      aktualizovaneNastavenia = {
        ...norm,
        cislovaniePodlaFirmy: {
          ...norm.cislovaniePodlaFirmy,
          [p.firmaId]: {
            ...aktCislo,
            rokSerie: posunCisla.rokSerie,
            dalsieCislo:
              posunCisla.rokSerie > aktCislo.rokSerie
                ? posunCisla.dalsieCislo
                : Math.max(aktCislo.dalsieCislo, posunCisla.dalsieCislo),
          },
        },
      }
      await tx
        .update(nastavenia)
        .set({
          diktatorNastavenia: aktualizovaneNastavenia,
          zmenilId: pouzivatelId,
          zmenene: teraz,
        })
        .where(eq(nastavenia.id, 1))
    }

    return {
      projekt: mapujRiadokProjektu(ulozene!),
      nastavenia: aktualizovaneNastavenia,
    }
  })
}

/** Rýchle prepnutie stavu jedného kroku (úlohy) projektu Diktátora. */
export async function prepniStavKrokuDiktatoraDb(vstup: {
  projektId: string
  krokId: string
  novyStav: StavKrokuDiktatora
  pouzivatelId: string
}): Promise<ProjektDiktatora | null> {
  const [riadok] = await db()
    .select()
    .from(diktatorProjekt)
    .where(eq(diktatorProjekt.id, vstup.projektId))
    .limit(1)
  if (!riadok) return null

  const teraz = new Date()
  const terazIso = teraz.toISOString()
  const povodneKroky = Array.isArray(riadok.kroky) ? riadok.kroky : []
  const dalsieKroky: KrokProjektuDiktatora[] = povodneKroky.map((k) =>
    k.id === vstup.krokId
      ? {
          ...k,
          stav: vstup.novyStav,
          dokonceneKedy: vstup.novyStav === 'splnena' ? terazIso : undefined,
        }
      : k,
  )

  const [ulozene] = await db()
    .update(diktatorProjekt)
    .set({
      kroky: dalsieKroky,
      zmenene: teraz,
      zmenilId: vstup.pouzivatelId,
    })
    .where(eq(diktatorProjekt.id, vstup.projektId))
    .returning()

  return ulozene ? mapujRiadokProjektu(ulozene) : null
}

/** Odstráni projekt Diktátora podľa ID. */
export async function zmazProjektDiktatoraDb(projektId: string): Promise<boolean> {
  const vysledok = await db()
    .delete(diktatorProjekt)
    .where(eq(diktatorProjekt.id, projektId))
    .returning({ id: diktatorProjekt.id })
  return vysledok.length > 0
}
