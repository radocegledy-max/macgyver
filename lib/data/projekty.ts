/**
 * Databázová vrstva pre Archív rozsiahlych projektov (`rozsiahly_projekt`).
 *
 * - Pri prvom čítaní automaticky a idempotentne natiahne kanonické projekty **Heksov roh** a **Poliklinika Lučenec**
 *   (`ON CONFLICT ("slug") DO NOTHING`) a spáruje ich so živým cenníkom MacGyvera (`katalog_polozka` + `katalog_cena`).
 * - Ak na databáze ešte neprebehla migrácia `0020_rozsiahle_projekty.sql` (kód PG `42P01`), vráti kanonické projekty
 *   z pamäte bez pádu aplikácie.
 */
import { randomUUID } from 'node:crypto'
import { desc, eq, or } from 'drizzle-orm'
import { db } from '@/lib/db/klient'
import { dodavatel, firma, katalogCena, katalogPolozka, rozsiahlyProjekt } from '@/lib/db/schema'
import {
  naPrehladProjektu,
  vygenerujRozpocetZPodkladov,
  vytvorPredvoleneRozsiahleProjekty,
  vytvorSlugProjektu,
  vytvorStrukturuZPodkladov,
  zosuladRozpocetSoZivymCennikom,
  type NovyProjektVstup,
  type PodkladProjektu,
  type PrehladRozsiahlehoProjektu,
  type RozpocetProjektu,
  type RozsiahlyProjekt,
  type StavProjektu,
  type ZaznamAgentaProjektu,
  type ZivaPolozkaCennikaDb,
} from '@/lib/projekty'

function jeChybajucaTabulka(e: unknown): boolean {
  const kod = (e as { code?: string; cause?: { code?: string } } | null)?.code ?? (e as { cause?: { code?: string } } | null)?.cause?.code
  return kod === '42P01'
}

function naDomenu(r: typeof rozsiahlyProjekt.$inferSelect): RozsiahlyProjekt {
  return {
    id: r.id,
    slug: r.slug,
    cislo: r.cislo,
    nazov: r.nazov,
    podtitul: r.podtitul,
    lokalita: r.lokalita,
    typStavby: r.typStavby,
    stav: r.stav,
    firmaId: r.firmaId,
    firmaNazov: r.firmaNazov,
    repozitar: r.repozitar,
    prehliadkaUrl: r.prehliadkaUrl,
    struktura: r.struktura,
    podklady: r.podklady ?? [],
    rozpocet: r.rozpocet,
    historiaAgenta: r.historiaAgenta ?? [],
    poznamka: r.poznamka,
    vytvorene: r.vytvorene.toISOString(),
    zmenene: r.zmenene.toISOString(),
  }
}

/** Načíta platné nákupné ceny všetkých aktívnych položiek z cenníka MacGyvera v PostgreSQL. */
export async function nacitajZiveCenyCennikaMacGyverDb(): Promise<ZivaPolozkaCennikaDb[]> {
  try {
    const [polozky, ceny] = await Promise.all([
      db()
        .select({
          id: katalogPolozka.id,
          nazov: katalogPolozka.nazov,
          mj: katalogPolozka.mj,
          modulKod: katalogPolozka.modulKod,
          dodavatelNazov: dodavatel.nazov,
        })
        .from(katalogPolozka)
        .leftJoin(dodavatel, eq(katalogPolozka.dodavatelId, dodavatel.id))
        .where(eq(katalogPolozka.aktivna, true)),
      db()
        .select({
          katalogPolozkaId: katalogCena.katalogPolozkaId,
          nakupMj: katalogCena.nakupMj,
          platnostOd: katalogCena.platnostOd,
        })
        .from(katalogCena)
        .orderBy(desc(katalogCena.platnostOd), desc(katalogCena.vytvorene)),
    ])

    const poslednaCena = new Map<string, string | null>()
    for (const c of ceny) {
      if (!poslednaCena.has(c.katalogPolozkaId) && c.nakupMj !== null) {
        poslednaCena.set(c.katalogPolozkaId, c.nakupMj)
      }
    }

    return polozky.map((p) => ({
      id: p.id,
      nazov: p.nazov,
      mj: p.mj,
      modulKod: p.modulKod,
      nakupMj: poslednaCena.get(p.id) ?? null,
      dodavatelNazov: p.dodavatelNazov ?? null,
    }))
  } catch {
    return []
  }
}

/** Zabezpečí, že v tabuľke `rozsiahly_projekt` sú natiahnuté Heksov roh aj Poliklinika Lučenec. */
export async function zabezpechPredvoleneProjektyDb(ktoId: string | null = null): Promise<void> {
  const existujuce = await db().select({ slug: rozsiahlyProjekt.slug }).from(rozsiahlyProjekt)
  const slugy = new Set(existujuce.map((x) => x.slug))
  const predvolene = vytvorPredvoleneRozsiahleProjekty()
  const chybajuce = predvolene.filter((p) => !slugy.has(p.slug))
  if (chybajuce.length === 0) return

  const ziveCeny = await nacitajZiveCenyCennikaMacGyverDb()
  for (const p of chybajuce) {
    const zosuladene = zosuladRozpocetSoZivymCennikom(p.rozpocet, ziveCeny)
    await db()
      .insert(rozsiahlyProjekt)
      .values({
        id: p.id,
        slug: p.slug,
        cislo: p.cislo,
        nazov: p.nazov,
        podtitul: p.podtitul,
        lokalita: p.lokalita,
        typStavby: p.typStavby,
        stav: p.stav,
        firmaId: p.firmaId,
        firmaNazov: p.firmaNazov,
        repozitar: p.repozitar,
        prehliadkaUrl: p.prehliadkaUrl,
        struktura: p.struktura,
        podklady: p.podklady,
        rozpocet: zosuladene.rozpocet,
        historiaAgenta: p.historiaAgenta,
        poznamka: p.poznamka,
        vytvorilId: ktoId,
        zmenilId: ktoId,
      })
      .onConflictDoNothing()
  }
}

/** Načíta zoznam všetkých rozsiahlych projektov v archíve (prehľadové karty). */
export async function zoznamRozsiahlychProjektovDb(): Promise<PrehladRozsiahlehoProjektu[]> {
  try {
    await zabezpechPredvoleneProjektyDb()
    const riadky = await db().select().from(rozsiahlyProjekt).orderBy(rozsiahlyProjekt.cislo)
    return riadky.map((r) => naPrehladProjektu(naDomenu(r)))
  } catch (e) {
    if (jeChybajucaTabulka(e)) {
      return vytvorPredvoleneRozsiahleProjekty().map(naPrehladProjektu)
    }
    throw e
  }
}

/** Načíta kompletný detail rozsiahleho projektu podľa `slug` alebo `id`. */
export async function detailRozsiahlehoProjektuDb(slugAleboId: string): Promise<RozsiahlyProjekt | null> {
  try {
    await zabezpechPredvoleneProjektyDb()
    const jeUuidTvar = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugAleboId)
    const podmienka = jeUuidTvar
      ? or(eq(rozsiahlyProjekt.id, slugAleboId), eq(rozsiahlyProjekt.slug, slugAleboId))
      : eq(rozsiahlyProjekt.slug, slugAleboId)

    const [riadok] = await db().select().from(rozsiahlyProjekt).where(podmienka).limit(1)
    return riadok ? naDomenu(riadok) : null
  } catch (e) {
    if (jeChybajucaTabulka(e)) {
      return vytvorPredvoleneRozsiahleProjekty().find((p) => p.slug === slugAleboId || p.id === slugAleboId) ?? null
    }
    throw e
  }
}

/** Založí nový rozsiahly projekt v archíve, spracuje podklady a hneď vygeneruje kompletný rozpočet. */
export async function zalozRozsiahlyProjektDb(
  vstup: NovyProjektVstup,
  ktoId: string,
): Promise<RozsiahlyProjekt> {
  await zabezpechPredvoleneProjektyDb(ktoId)
  const existujuce = await db()
    .select({ slug: rozsiahlyProjekt.slug, cislo: rozsiahlyProjekt.cislo })
    .from(rozsiahlyProjekt)

  const slug = vytvorSlugProjektu(
    vstup.nazov,
    existujuce.map((x) => x.slug),
  )

  const rok = new Date().getFullYear()
  const maxPoradie = existujuce.reduce((m, x) => {
    const zh = x.cislo.match(/(\d+)$/)
    const c = zh?.[1] ? Number(zh[1]) : 0
    return Math.max(m, c)
  }, 0)
  const cislo = `PROJ-${rok}-${String(maxPoradie + 1).padStart(3, '0')}`

  let firmaNazov: string | null = null
  if (vstup.firmaId) {
    const [f] = await db().select({ nazov: firma.nazov }).from(firma).where(eq(firma.id, vstup.firmaId)).limit(1)
    firmaNazov = f?.nazov ?? null
  }

  const { struktura, podklady } = vytvorStrukturuZPodkladov(vstup)
  const zakladnyRozpocet = vygenerujRozpocetZPodkladov(struktura, {
    standard: vstup.standard,
    rozsah: vstup.rozsah,
  })
  const ziveCeny = await nacitajZiveCenyCennikaMacGyverDb()
  const { rozpocet } = zosuladRozpocetSoZivymCennikom(zakladnyRozpocet, ziveCeny)

  const id = randomUUID()
  const historia: ZaznamAgentaProjektu[] = [
    {
      id: `hist-${Date.now()}`,
      kedy: new Date().toISOString(),
      rezim: 'bez_ai',
      prikaz: 'Založenie projektu a automatické vygenerovanie výkazu výmer a rozpočtu z podkladov',
      odpoved: `Projekt ${cislo} (${vstup.nazov}) bol zaradený do archívu: ${struktura.podlazia.length} podlažia, ${struktura.miestnosti.length} priestorov, rozpočet zostavený a spárovaný s cenníkom MacGyver.`,
      zmenaPredajaBezDph: null,
    },
  ]

  const [vlozeny] = await db()
    .insert(rozsiahlyProjekt)
    .values({
      id,
      slug,
      cislo,
      nazov: vstup.nazov.trim(),
      podtitul: vstup.podtitul?.trim() ?? '',
      lokalita: vstup.lokalita?.trim() ?? '',
      typStavby: vstup.typStavby,
      stav: 'nacenovanie',
      firmaId: vstup.firmaId ?? null,
      firmaNazov,
      repozitar: vstup.repozitar?.trim() || null,
      prehliadkaUrl: vstup.prehliadkaUrl?.trim() || null,
      struktura,
      podklady,
      rozpocet,
      historiaAgenta: historia,
      poznamka: '',
      vytvorilId: ktoId,
      zmenilId: ktoId,
    })
    .returning()

  return naDomenu(vlozeny!)
}

/** Uloží zmenený rozpočet projektu (a voliteľne nový záznam do histórie agenta Milana). */
export async function ulozRozpocetProjektuDb(
  id: string,
  rozpocet: RozpocetProjektu,
  ktoId: string,
  novyZaznamAgenta?: ZaznamAgentaProjektu,
): Promise<RozsiahlyProjekt | null> {
  const [aktualny] = await db().select().from(rozsiahlyProjekt).where(eq(rozsiahlyProjekt.id, id)).limit(1)
  if (!aktualny) return null

  const historia = novyZaznamAgenta
    ? [novyZaznamAgenta, ...(aktualny.historiaAgenta ?? [])].slice(0, 50)
    : aktualny.historiaAgenta ?? []

  const [upraveny] = await db()
    .update(rozsiahlyProjekt)
    .set({
      rozpocet,
      historiaAgenta: historia,
      zmenilId: ktoId,
      zmenene: new Date(),
    })
    .where(eq(rozsiahlyProjekt.id, id))
    .returning()

  return upraveny ? naDomenu(upraveny) : null
}

/** Upraví metadáta rozsiahleho projektu (stav, poznámka, firma, URL 3D prehliadky) alebo pridá podklad. */
export async function upravMetaProjektuDb(
  id: string,
  zmeny: {
    stav?: StavProjektu
    poznamka?: string
    prehliadkaUrl?: string | null
    novyPodklad?: PodkladProjektu
  },
  ktoId: string,
): Promise<RozsiahlyProjekt | null> {
  const [aktualny] = await db().select().from(rozsiahlyProjekt).where(eq(rozsiahlyProjekt.id, id)).limit(1)
  if (!aktualny) return null

  const podklady = zmeny.novyPodklad ? [...(aktualny.podklady ?? []), zmeny.novyPodklad] : aktualny.podklady

  const [upraveny] = await db()
    .update(rozsiahlyProjekt)
    .set({
      ...(zmeny.stav !== undefined ? { stav: zmeny.stav } : {}),
      ...(zmeny.poznamka !== undefined ? { poznamka: zmeny.poznamka } : {}),
      ...(zmeny.prehliadkaUrl !== undefined ? { prehliadkaUrl: zmeny.prehliadkaUrl } : {}),
      podklady,
      zmenilId: ktoId,
      zmenene: new Date(),
    })
    .where(eq(rozsiahlyProjekt.id, id))
    .returning()

  return upraveny ? naDomenu(upraveny) : null
}
