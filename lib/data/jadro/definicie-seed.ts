/**
 * Naplnenie definície konfigurátora 01 Stavba – práca pri nasadení (docs/KONFIGURATOR-DYNAMICKY.md §8.3) – volá ho
 * `naplnSpravu` na konci, v tej istej transakcii. Idempotentné:
 *
 * 1. **definícia a cenník** – iba ak `stavba-praca` ešte nemá žiadnu revíziu (aj keby ju Admin medzičasom zmenil):
 *    - odkazy `kat(…)` sa dohľadajú v cenníku modulu (presná zhoda názvu, aktívna položka); chýbajúca sa nezaloží
 *      znova – hlásenie do výstupu a voľba ostane bez ceny;
 *    - 16 nových položiek `nova(…)` (§8.3) sa založí s cenou z ukážky prepočítanou na nákup (prirážka 20 %, centy),
 *      zdroj `rucne`, popis „Príklad z ukážky konfigurátora – overte“ (rozhodnutie 2);
 *    - revízia 1 (`overDefiniciu` musí prejsť) a ukazovateľ `nastavenie_modulu.definicia_id`;
 * 2. **šablóny miestností** – prázdnym značkám a chýbajúcim rozmerom šablón s názvom z ukážky doplní hodnoty,
 *    chýbajúce šablóny Obývačka … Balkón (`MI_RYCHLE`) založí, „v novej zákazke“ = nie;
 * 3. **miestnosti vzorovej zákazky** (rozhodnutie 4) – 7 miestností ukážky (kódy m1 – m7) do poslednej rozpracovanej
 *    verzie vzoru, iba ak nemá žiadnu miestnosť; súčty vzoru sa nemenia (modul 01 vzoru nemá voľby).
 *
 * Každý zápis ide do AuditLogu so zdrojom `system` (záznamy vracia volajúcemu).
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { dnesnyDatum } from '@/lib/cennik/cena'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, miestnost, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import type { Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { norm } from '@/lib/kalkulacia'
import type { ZaznamAuditu } from './audit'
import { POPIS_PRIKLADU_CENY } from './definicie'
import {
  definiciaStavbaPraca,
  KOD_MODULU_01,
  MIESTNOSTI_VZORU_01,
  nakupPrikladu,
  SABLONY_MIESTNOSTI_01,
  ZNACKY_MIESTNOSTI,
  type NovaPolozkaCennika,
} from './definicie/stavba-praca'
import { poslednaVerzia, VZOR_ZAKAZKA_ID } from './zakazky'

/** Popis ceny „príklad“ – rozhranie podľa neho ukáže štítok „príklad – overte“, kým Admin nezadá novú cenu. */
export const POPIS_PRIKLADU = POPIS_PRIKLADU_CENY

export type VysledokDefinicii = {
  /** založená revízia 1 definície 01 */
  definicia: boolean
  /** nové položky cenníka (príklady z ukážky) */
  novePolozky: number
  /** názvy položiek `kat(…)`, ktoré cenník nemá (voľby ostali bez ceny) */
  chybajucePolozky: string[]
  /** šablóny miestností: nové a doplnené (značky, rozmery) */
  sablonyMiestnosti: { nove: number; doplnene: number }
  /** miestnosti vložené do vzorovej zákazky */
  miestnostiVzoru: number
}

type Zaznam = (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown, z?: { zakazkaId: string; verziaId: string }) => ZaznamAuditu

/** Kód novej šablóny miestnosti z názvu („Detská izba“ → „detska-izba“), jedinečný bez ohľadu na veľkosť písmen. */
function kodSablony(nazov: string, obsadene: Set<string>): string {
  const zaklad = norm(nazov).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 16) || 'miestnost'
  let kod = zaklad
  for (let i = 2; obsadene.has(kod.toLowerCase()); i++) kod = `${zaklad}-${i}`
  obsadene.add(kod.toLowerCase())
  return kod
}

async function naplnDefiniciu01(tx: DbAleboTransakcia, v: VysledokDefinicii, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const [ma] = await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD_MODULU_01)).limit(1)
  if (ma) return

  const cennik = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, poradie: katalogPolozka.poradie })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, KOD_MODULU_01), eq(katalogPolozka.aktivna, true)))
  const podlaNazvu = new Map<string, Uuid>()
  for (const p of [...cennik].sort((a, b) => (a.id < b.id ? -1 : 1))) if (!podlaNazvu.has(p.nazov)) podlaNazvu.set(p.nazov, p.id)
  let poradie = cennik.reduce((m, p) => Math.max(m, p.poradie), 0)
  const chybajuce = new Set<string>()
  const nove = new Map<string, NovaPolozkaCennika>()

  // 1. prechod: odkazy a nové položky (definícia sa skladá dvakrát – po založení nových položiek s ich id)
  definiciaStavbaPraca({
    kat: (nazov) => podlaNazvu.get(nazov) ?? (chybajuce.add(nazov), null),
    nova: (p) => podlaNazvu.get(p.nazov) ?? (nove.set(p.nazov, p), null),
  })
  const dnes = dnesnyDatum()
  for (const p of nove.values()) {
    const [r] = await tx
      .insert(katalogPolozka)
      .values({ nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_01, sekcia: p.sekcia, poradie: ++poradie, zmenilId: ktoId })
      .returning({ id: katalogPolozka.id })
    const id = (r as { id: string }).id
    const nakupMj = nakupPrikladu(p.prikladPredaj)
    await tx.insert(katalogCena).values({ katalogPolozkaId: id, platnostOd: dnes, nakupMj, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU, vytvorilId: ktoId })
    podlaNazvu.set(p.nazov, id)
    audit.push(zaznam('katalog_polozka', id, null, null, { nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_01, sekcia: p.sekcia, poradie }))
    audit.push(zaznam('katalog_polozka', id, 'cena', null, { platnostOd: dnes, nakupMj, cennikovaCena: null, rabat: null, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU }))
  }
  v.novePolozky = nove.size
  v.chybajucePolozky = [...chybajuce].sort((a, b) => a.localeCompare(b, 'sk'))

  const definicia = definiciaStavbaPraca({ kat: (nazov) => podlaNazvu.get(nazov) ?? null, nova: (p) => podlaNazvu.get(p.nazov) ?? null })
  const overenie = overDefiniciu(definicia)
  if (!overenie.ok) throw new Error(`Definícia 01 neprešla overením: ${overenie.chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; ')}`)
  const [d] = await tx
    .insert(konfiguratorDefinicia)
    .values({ modulKod: KOD_MODULU_01, revizia: 1, format: 1, dokument: overenie.definicia as unknown as Record<string, unknown>, vytvorilId: ktoId, zmenilId: ktoId })
    .returning({ id: konfiguratorDefinicia.id })
  const definiciaId = (d as { id: string }).id
  audit.push(zaznam('konfigurator_definicia', definiciaId, null, null, { modulKod: KOD_MODULU_01, revizia: 1, zdrojovaRevizia: null }))
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD_MODULU_01))
  if (n) await tx.update(nastavenieModulu).set({ definiciaId, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, KOD_MODULU_01))
  else await tx.insert(nastavenieModulu).values({ modulKod: KOD_MODULU_01, definiciaId, zmenilId: ktoId })
  audit.push(zaznam('nastavenie_modulu', KOD_MODULU_01, 'definiciaId', n?.definiciaId ?? null, definiciaId))
  v.definicia = true
}

async function naplnSablonyMiestnosti(tx: DbAleboTransakcia, v: VysledokDefinicii, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const sablony = await tx.select().from(sablonaMiestnosti)
  const obsadene = new Set(sablony.map((s) => s.kod.toLowerCase()))
  let poradie = sablony.reduce((m, s) => Math.max(m, s.poradie), 0)
  for (const vzor of SABLONY_MIESTNOSTI_01) {
    const znacky = [...(ZNACKY_MIESTNOSTI[vzor.nazov] ?? [])]
    const existujuca = sablony.find((s) => s.nazov.trim().toLowerCase() === vzor.nazov.toLowerCase())
    if (!existujuca) {
      const nova = { kod: kodSablony(vzor.nazov, obsadene), nazov: vzor.nazov, poradie: ++poradie, dlzka: vzor.dlzka, sirka: vzor.sirka, dvere: vzor.dvere, okna: vzor.okna, znacky, vNovejZakazke: false }
      const [r] = await tx.insert(sablonaMiestnosti).values({ ...nova, zmenilId: ktoId }).returning({ id: sablonaMiestnosti.id })
      audit.push(zaznam('sablona_miestnosti', (r as { id: string }).id, null, null, { ...nova, aktivna: true }))
      v.sablonyMiestnosti.nove++
      continue
    }
    const zmeny: Partial<typeof sablonaMiestnosti.$inferInsert> = {}
    if (existujuca.znacky.length === 0 && znacky.length > 0) zmeny.znacky = znacky
    if (existujuca.dlzka === null && existujuca.sirka === null) Object.assign(zmeny, { dlzka: vzor.dlzka, sirka: vzor.sirka })
    if (Object.keys(zmeny).length === 0) continue
    await tx.update(sablonaMiestnosti).set({ ...zmeny, zmenilId: ktoId }).where(eq(sablonaMiestnosti.id, existujuca.id))
    for (const [pole, hodnota] of Object.entries(zmeny)) {
      audit.push(zaznam('sablona_miestnosti', existujuca.id, pole, existujuca[pole as keyof typeof existujuca], hodnota))
    }
    v.sablonyMiestnosti.doplnene++
  }
}

async function naplnMiestnostiVzoru(tx: DbAleboTransakcia, v: VysledokDefinicii, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const verzia = await poslednaVerzia(tx, VZOR_ZAKAZKA_ID)
  if (!verzia || verzia.uzamknutaKedy !== null) return
  const [ma] = await tx.select({ id: miestnost.id }).from(miestnost).where(eq(miestnost.verziaId, verzia.id)).limit(1)
  if (ma) return
  const nove = MIESTNOSTI_VZORU_01.map((m, i) => ({
    kod: `m${i + 1}`,
    nazov: m.nazov,
    poradie: i + 1,
    dlzka: m.dlzka,
    sirka: m.sirka,
    vyska: null,
    dvere: m.dvere,
    okna: m.okna,
    znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])],
  }))
  await tx.insert(miestnost).values(nove.map((m) => ({ ...m, verziaId: verzia.id, zmenilId: ktoId })))
  for (const m of nove) audit.push(zaznam('miestnost', m.kod, null, null, m, { zakazkaId: VZOR_ZAKAZKA_ID, verziaId: verzia.id }))
  v.miestnostiVzoru = nove.length
}

/** Naplní definíciu 01, šablóny miestností a miestnosti vzoru (v transakcii volajúceho). */
export async function naplnDefinicie(tx: DbAleboTransakcia, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<VysledokDefinicii> {
  const v: VysledokDefinicii = { definicia: false, novePolozky: 0, chybajucePolozky: [], sablonyMiestnosti: { nove: 0, doplnene: 0 }, miestnostiVzoru: 0 }
  await naplnDefiniciu01(tx, v, audit, zaznam, ktoId)
  await naplnSablonyMiestnosti(tx, v, audit, zaznam, ktoId)
  await naplnMiestnostiVzoru(tx, v, audit, zaznam, ktoId)
  return v
}

/** Riadky výstupu `db:napln-spravu` (hlásenia o chýbajúcich položkách cenníka). */
export function popisDefinicii(v: VysledokDefinicii): string[] {
  const riadky: string[] = []
  if (v.definicia) riadky.push(`definícia konfigurátora 01 Stavba – práca: revízia 1 (nové položky cenníka – príklady z ukážky: ${v.novePolozky})`)
  for (const n of v.chybajucePolozky) riadky.push(`POZOR: položka cenníka „${n}“ v module 01 nie je – voľba ostala bez ceny (doplňte ju v cenníku)`)
  if (v.sablonyMiestnosti.nove + v.sablonyMiestnosti.doplnene > 0) {
    riadky.push(`šablóny miestností z ukážky: nové ${v.sablonyMiestnosti.nove}, doplnené značky a rozmery ${v.sablonyMiestnosti.doplnene}`)
  }
  if (v.miestnostiVzoru > 0) riadky.push(`miestnosti vzorovej zákazky: ${v.miestnostiVzoru}`)
  return riadky
}

/** Pre testy: id položiek cenníka modulu 01 podľa názvu. */
export async function katalog01PodlaNazvu(tx: DbAleboTransakcia, nazvy: readonly string[]): Promise<Map<string, Uuid>> {
  if (nazvy.length === 0) return new Map()
  const r = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, KOD_MODULU_01), inArray(katalogPolozka.nazov, [...nazvy])))
    .orderBy(sql`${katalogPolozka.id}`)
  const out = new Map<string, Uuid>()
  for (const x of r) if (!out.has(x.nazov)) out.set(x.nazov, x.id)
  return out
}
