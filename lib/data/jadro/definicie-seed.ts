/**
 * Naplnenie definícií konfigurátorov 01 Stavba – práca (docs/KONFIGURATOR-DYNAMICKY.md §8.3) a 02 Stavba – materiál
 * (docs/KONFIGURATOR-MATERIAL.md §8.1) pri nasadení – volá ho `naplnSpravu` na konci, v tej istej transakcii.
 * Idempotentné:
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
 *    verzie vzoru, iba ak nemá žiadnu miestnosť; súčty vzoru sa nemenia (modul 01 vzoru nemá voľby);
 * 4. **definícia 02** – iba ak `stavba-material` ešte nemá žiadnu revíziu a 01 má aktívnu definíciu: skladá sa nad
 *    aktívnou definíciou 01 (skupina, ktorej práca tam nie je, sa vynechá s hlásením), odkazy `kat(…)` v cenníku
 *    `stavba-material` (názov po `trim()`), 5 nových položiek `nova(…)`, ceny „príklad“ iba položkám **bez akejkoľvek
 *    ceny** (nákup = predaj ÷ (1 + predvolená prirážka 02), na centy – cena firmy sa nikdy neprepíše), revízia 1
 *    (`overDefiniciu` so zdrojom 01 musí prejsť) a ukazovateľ `nastavenie_modulu.definicia_id`.
 *
 * Každý zápis ide do AuditLogu so zdrojom `system` (záznamy vracia volajúcemu).
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { dnesnyDatum } from '@/lib/cennik/cena'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, miestnost, nastavenia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { d } from '@/lib/kalkulacia/desatinne'
import type { Cislo } from '@/lib/kalkulacia'
import type { Cena, DefiniciaKonfiguratora, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { norm } from '@/lib/kalkulacia'
import type { ZaznamAuditu } from './audit'
import { aktivneDefinicieDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from './definicie'
import { bezChybajucichPrac, CENY_PRIKLADU_02, definiciaStavbaMaterial, KOD_MODULU_02 } from './definicie/stavba-material'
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
  /** dynamický konfigurátor 02 Stavba – materiál (docs/KONFIGURATOR-MATERIAL.md §8.1) */
  material: VysledokMaterialu
}

export type VysledokMaterialu = {
  /** založená revízia 1 definície 02 */
  definicia: boolean
  /** nové položky cenníka (YTONG 75 …) */
  novePolozky: number
  /** ceny „príklad“ položkám, ktoré nemali žiadnu cenu (vrátane nových) */
  cenyPrikladu: number
  /** položky cenníka bez mernej jednotky, ktorým sa doplnila MJ riadku materiálu (vrece, kanister …) */
  doplneneMj: number
  /** názvy položiek `kat(…)`, ktoré cenník 02 nemá (riadky ostali bez ceny) */
  chybajucePolozky: string[]
  /** skupiny, ktorých práca v aktívnej definícii 01 nie je (vynechané) */
  vynechaneSkupiny: string[]
}

/** Prázdny výsledok naplnenia definícií (aj pre `naplnSpravu`). */
export function prazdnyVysledokDefinicii(): VysledokDefinicii {
  return {
    definicia: false,
    novePolozky: 0,
    chybajucePolozky: [],
    sablonyMiestnosti: { nove: 0, doplnene: 0 },
    miestnostiVzoru: 0,
    material: { definicia: false, novePolozky: 0, cenyPrikladu: 0, doplneneMj: 0, chybajucePolozky: [], vynechaneSkupiny: [] },
  }
}

export type Zaznam = (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown, z?: { zakazkaId: string; verziaId: string }) => ZaznamAuditu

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

/** Predvolená prirážka konfigurátora (Správa → Konfigurátory), inak z Nastavení. */
async function prirazkaModulu(tx: DbAleboTransakcia, kod: string): Promise<Cislo> {
  const [n] = await tx.select({ p: nastavenieModulu.predvolenaPrirazka }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
  if (n?.p != null) return d(n.p).toFixed()
  const [z] = await tx.select({ p: nastavenia.predvolenaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  return z ? d(z.p).toFixed() : '0.2'
}

/** Cesty chýb overenia → id dlaždíc skupín, ktoré chybu spôsobili (vynechajú sa a overí sa znova). */
function skupinySChybou(def: DefiniciaKonfiguratora, cesty: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const c of cesty) {
    const m = /^kroky\.(\d+)\.dlazdice\.(\d+)/.exec(c)
    const dl = m ? def.kroky[Number(m[1])]?.dlazdice[Number(m[2])] : undefined
    if (dl?.mnozstvo.druh === 'zPrace') out.add(dl.id)
  }
  return out
}

/**
 * Merná jednotka, v ktorej definícia položku cenníka počíta: MJ riadku materiálu (súčasť skupiny – „vrece“,
 * „kanister“ …) alebo MJ dlaždice (hlavný riadok Ostatného materiálu). Prvé použitie v poradí definície vyhráva.
 */
export function mjPoloziekDefinicie(def: DefiniciaKonfiguratora): Map<Uuid, string> {
  const out = new Map<Uuid, string>()
  const pridaj = (id: Uuid | null, mj: string) => {
    if (id !== null && mj.trim() !== '' && !out.has(id)) out.set(id, mj)
  }
  const cena = (c: Cena, mj: string) => {
    if (c.druh === 'katalog') pridaj(c.katalog, mj)
    if (c.druh === 'podlaParametra') {
      Object.values(c.volby).forEach((x) => pridaj(x, mj))
      pridaj(c.inak, mj)
      c.pravidlo?.pasma.forEach((x) => pridaj(x.katalog, mj))
    }
  }
  for (const krok of def.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      for (const s of dl.sucasti) cena(s.cena, s.mj ?? dl.mj)
      // skupina materiálu nemá hlavný riadok – jej cena ani voľby parametrov MJ neurčujú
      if (dl.mnozstvo.druh === 'zPrace') continue
      cena(dl.cena, dl.mj)
      for (const p of dl.parametre) {
        if (p.typ !== 'cena') continue
        p.volby.forEach((o) => pridaj(o.katalog, dl.mj))
        p.pravidlo?.pasma.forEach((x) => pridaj(x.katalog, dl.mj))
      }
    }
  }
  return out
}

/**
 * Cena položky cenníka platí za mernú jednotku riadku materiálu (vrece, kanister …): položkám cenníka BEZ mernej
 * jednotky, ktoré definícia používa, sa doplní, aby ju bolo v cenníku vidno. Vyplnená merná jednotka firmy sa nikdy
 * neprepíše. Vráti počet doplnených položiek.
 */
export async function doplnMjPoloziek(tx: DbAleboTransakcia, def: DefiniciaKonfiguratora, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<number> {
  const mjRiadkov = mjPoloziekDefinicie(def)
  if (mjRiadkov.size === 0) return 0
  const polozky = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj })
    .from(katalogPolozka)
    .where(inArray(katalogPolozka.id, [...mjRiadkov.keys()]))
  let pocet = 0
  for (const p of polozky.filter((x) => x.mj.trim() === '').sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))) {
    const mj = mjRiadkov.get(p.id) as string
    await tx.update(katalogPolozka).set({ mj, zmenilId: ktoId }).where(eq(katalogPolozka.id, p.id))
    audit.push(zaznam('katalog_polozka', p.id, 'mj', p.mj, mj))
    pocet++
  }
  return pocet
}

async function naplnDefiniciu02(tx: DbAleboTransakcia, v: VysledokMaterialu, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const [ma] = await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD_MODULU_02)).limit(1)
  if (ma) return
  // materiál sa ráta z prác 01 – bez aktívnej definície 01 nie je z čoho
  const id01 = (await aktivneDefinicieDb(tx, [KOD_MODULU_01]))[KOD_MODULU_01]
  const def01 = id01 ? (await nacitajDefinicie(tx, [id01]))[id01] : undefined
  if (!def01) return

  const cennik = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, poradie: katalogPolozka.poradie })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, KOD_MODULU_02), eq(katalogPolozka.aktivna, true)))
  const podlaNazvu = new Map<string, Uuid>()
  for (const p of [...cennik].sort((a, b) => (a.id < b.id ? -1 : 1))) if (!podlaNazvu.has(p.nazov.trim())) podlaNazvu.set(p.nazov.trim(), p.id)
  let poradie = cennik.reduce((m, p) => Math.max(m, p.poradie), 0)
  const chybajuce = new Set<string>()
  const nove = new Map<string, NovaPolozkaCennika>()
  const pouzite = new Set<string>()
  definiciaStavbaMaterial({
    kat: (nazov) => {
      const id = podlaNazvu.get(nazov) ?? null
      if (id) pouzite.add(nazov)
      else chybajuce.add(nazov)
      return id
    },
    nova: (p) => podlaNazvu.get(p.nazov) ?? (nove.set(p.nazov, p), null),
  })

  const prirazka = await prirazkaModulu(tx, KOD_MODULU_02)
  const dnes = dnesnyDatum()
  const cenaPrikladu = async (id: Uuid, predaj: Cislo) => {
    const nakupMj = nakupPrikladu(predaj, prirazka, 1)
    await tx.insert(katalogCena).values({ katalogPolozkaId: id, platnostOd: dnes, nakupMj, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU, vytvorilId: ktoId })
    audit.push(zaznam('katalog_polozka', id, 'cena', null, { platnostOd: dnes, nakupMj, cennikovaCena: null, rabat: null, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU }))
    v.cenyPrikladu++
  }
  for (const p of nove.values()) {
    const [r] = await tx
      .insert(katalogPolozka)
      .values({ nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_02, sekcia: p.sekcia, poradie: ++poradie, zmenilId: ktoId })
      .returning({ id: katalogPolozka.id })
    const id = (r as { id: string }).id
    podlaNazvu.set(p.nazov, id)
    audit.push(zaznam('katalog_polozka', id, null, null, { nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_02, sekcia: p.sekcia, poradie }))
    await cenaPrikladu(id, p.prikladPredaj)
  }
  v.novePolozky = nove.size
  // ceny „príklad“ iba položkám bez akejkoľvek ceny – cena firmy sa nikdy neprepíše (rozhodnutie k bodu 13)
  const sPrikladom = [...pouzite].filter((n) => Object.hasOwn(CENY_PRIKLADU_02, n))
  const ids = sPrikladom.map((n) => podlaNazvu.get(n) as Uuid)
  const sCenou = new Set(
    ids.length === 0 ? [] : (await tx.selectDistinct({ id: katalogCena.katalogPolozkaId }).from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, ids))).map((r) => r.id),
  )
  for (const n of sPrikladom.sort((a, b) => a.localeCompare(b, 'sk'))) {
    const id = podlaNazvu.get(n) as Uuid
    if (!sCenou.has(id)) await cenaPrikladu(id, CENY_PRIKLADU_02[n] as Cislo)
  }
  v.chybajucePolozky = [...chybajuce].sort((a, b) => a.localeCompare(b, 'sk'))

  // definícia nad aktívnou 01: skupiny bez práce (aj s odkazom na voľbu, ktorú Admin v 01 zmenil) sa vynechajú
  const uplna = definiciaStavbaMaterial({ kat: (nazov) => podlaNazvu.get(nazov) ?? null, nova: (p) => podlaNazvu.get(p.nazov) ?? null })
  let vysledok = bezChybajucichPrac(uplna, def01)
  let overenie = overDefiniciu(vysledok.definicia, { zdroje: { [KOD_MODULU_01]: def01 } })
  if (!overenie.ok) {
    const zle = skupinySChybou(vysledok.definicia, overenie.chyby.map((c) => c.cesta))
    vysledok = bezChybajucichPrac(uplna, def01, zle)
    overenie = overDefiniciu(vysledok.definicia, { zdroje: { [KOD_MODULU_01]: def01 } })
  }
  if (!overenie.ok) throw new Error(`Definícia 02 neprešla overením: ${overenie.chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; ')}`)
  v.vynechaneSkupiny = vysledok.vynechane
  v.doplneneMj = await doplnMjPoloziek(tx, overenie.definicia, audit, zaznam, ktoId)
  const [zalozena] = await tx
    .insert(konfiguratorDefinicia)
    .values({ modulKod: KOD_MODULU_02, revizia: 1, format: 1, dokument: overenie.definicia as unknown as Record<string, unknown>, vytvorilId: ktoId, zmenilId: ktoId })
    .returning({ id: konfiguratorDefinicia.id })
  const definiciaId = (zalozena as { id: string }).id
  audit.push(zaznam('konfigurator_definicia', definiciaId, null, null, { modulKod: KOD_MODULU_02, revizia: 1, zdrojovaRevizia: null }))
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD_MODULU_02))
  if (n) await tx.update(nastavenieModulu).set({ definiciaId, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, KOD_MODULU_02))
  else await tx.insert(nastavenieModulu).values({ modulKod: KOD_MODULU_02, definiciaId, zmenilId: ktoId })
  audit.push(zaznam('nastavenie_modulu', KOD_MODULU_02, 'definiciaId', n?.definiciaId ?? null, definiciaId))
  v.definicia = true
}

/** Naplní definíciu 01, šablóny miestností, miestnosti vzoru a definíciu 02 (v transakcii volajúceho). */
export async function naplnDefinicie(tx: DbAleboTransakcia, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<VysledokDefinicii> {
  const v = prazdnyVysledokDefinicii()
  await naplnDefiniciu01(tx, v, audit, zaznam, ktoId)
  await naplnSablonyMiestnosti(tx, v, audit, zaznam, ktoId)
  await naplnMiestnostiVzoru(tx, v, audit, zaznam, ktoId)
  await naplnDefiniciu02(tx, v.material, audit, zaznam, ktoId)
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
  const m = v.material
  if (m.definicia) {
    riadky.push(`definícia konfigurátora 02 Stavba – materiál: revízia 1 (nové položky cenníka: ${m.novePolozky}, ceny „príklad“ položkám bez ceny: ${m.cenyPrikladu}, doplnené merné jednotky položkám cenníka: ${m.doplneneMj})`)
  }
  for (const n of m.chybajucePolozky) riadky.push(`POZOR: položka cenníka „${n}“ v module 02 nie je – riadok materiálu ostal bez ceny (doplňte ju v cenníku)`)
  for (const n of m.vynechaneSkupiny) riadky.push(`POZOR: „${n}“ – práca v konfigurátore 01 nie je, skupina materiálu sa vynechala`)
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
