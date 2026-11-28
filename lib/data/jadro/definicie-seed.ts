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
 *    (`overDefiniciu` so zdrojom 01 musí prejsť) a ukazovateľ `nastavenie_modulu.definicia_id`;
 * 5. **definícia 03 Zdravotechnika** (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §7.1) – iba ak `zdravotechnika` ešte nemá
 *    žiadnu revíziu: odkazy `kat(…)` v cenníku `zdravotechnika` (aktívne, názov po `trim()`), sekcie riadkov = sekcie
 *    použitých položiek cenníka, 3 nové položky `nova(…)` s cenou „príklad“ (nákup na 4 desatinné miesta – predaj presne
 *    ako v ukážke) iba ak položka nemá žiadny záznam ceny, MJ iba položkám bez MJ, šablóne „WC“ značka `wc` (iba
 *    pridať), revízia 1 (`overDefiniciu` s aktívnymi definíciami ostatných konfigurátorov; odporúčanie z iného
 *    konfigurátora, ktoré neprejde – Admin zmenil 01 –, sa vynechá s hlásením) a `nastavenie_modulu.definicia_id`.
 *    Existujúcu cenu, položku, MJ ani iné nastavenie firmy nikdy neprepíše;
 * 6. **definícia 04 Elektroinštalácia** (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §7.1) – iba ak `elektroinstalacia` ešte
 *    nemá žiadnu revíziu: odkazy `kat(…)` v cenníku `elektroinstalacia` (aktívne, názov po `trim()`), sekcie a MJ riadkov
 *    = sekcie a MJ použitých položiek cenníka, 5 nových položiek `nova(…)` s vlastnou prirážkou 0,38 a cenou „príklad“
 *    (nákup zo vzorového Excelu a predaj × 1,38 na 4 desatinné miesta) iba ak položka nemá žiadny záznam ceny,
 *    vlastná prirážka položkám cenníka 04 bez nej, ktorých platný predaj sa líši od prirážky konfigurátora (najkratšia
 *    prirážka, ktorá dá ich predaj – rozhodnutie koordinátora k15), MJ iba položkám bez MJ, šablóne „Chodba“ značka
 *    `chodba` (iba pridať), revízia 1 a `nastavenie_modulu.definicia_id`. Existujúcu cenu, položku, názov, MJ ani iné
 *    nastavenie firmy nikdy neprepíše (záznamy cien sa nemenia);
 * 7. **definícia 05 Podlaha** (docs/KONFIGURATOR-PODLAHA.md §7.1) – iba ak `podlaha` ešte nemá žiadnu revíziu: vlastná
 *    prirážka položkám cenníka 05 bez nej, ktorých platný predaj sa líši od prirážky konfigurátora (spoločný pomocník
 *    `doplnVlastnePrirazky` s 04 – beží pred založením nových položiek), odkazy `kat(…)` v cenníku `podlaha` (aktívne,
 *    názov po `trim()`), 2 nové položky `nova(…)` v sekcii „Materiál“ s údajmi z ukážky a cenou „príklad“ (nákup aj
 *    predaj pri prirážke 20 %) iba ak položka nemá žiadny záznam ceny, MJ iba položkám bez MJ, revízia 1 (`overDefiniciu`
 *    s aktívnymi definíciami – prepojenie na 01, ktoré neprejde, sa vynechá s hlásením spolu s návrhom a štartom „ako
 *    pokládka“) a `nastavenie_modulu.definicia_id`. Existujúcu cenu, položku, názov, MJ, údaje ani iné nastavenie firmy
 *    nikdy neprepíše; šablóny miestností a miestnosti vzoru sa nemenia.
 *
 * Každý zápis ide do AuditLogu so zdrojom `system` (záznamy vracia volajúcemu).
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik/cena'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, miestnost, nastavenia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { Cislo } from '@/lib/kalkulacia'
import type { Cena, DefiniciaKonfiguratora, Dlazdica, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { norm } from '@/lib/kalkulacia'
import type { ZaznamAuditu } from './audit'
import { aktivneDefinicieDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from './definicie'
import { bezChybajucichPrac, CENY_PRIKLADU_02, definiciaStavbaMaterial, KOD_MODULU_02 } from './definicie/stavba-material'
import { definiciaZdravotechnika, KOD_MODULU_03, NOVE_POLOZKY_03, ZNACKA_WC } from './definicie/zdravotechnika'
import { definiciaElektroinstalacia, KOD_MODULU_04, NOVE_POLOZKY_04, PRIRAZKA_PRIKLADU_04, ZNACKA_CHODBA, type NovaPolozka04 } from './definicie/elektroinstalacia'
import { definiciaPodlaha, KOD_MODULU_05, NOVE_POLOZKY_05, SEKCIA_05, type NovaPolozka05 } from './definicie/podlaha'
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
  /** dynamický konfigurátor 03 Zdravotechnika (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §7.1) */
  zdravotechnika: VysledokZdravotechniky
  /** dynamický konfigurátor 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §7.1) */
  elektroinstalacia: VysledokElektroinstalacie
  /** dynamický konfigurátor 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §7.1) */
  podlaha: VysledokPodlahy
}

export type VysledokPodlahy = {
  /** založená revízia 1 definície 05 */
  definicia: boolean
  /** nové položky cenníka (Podlaha vinylová SPC, Podlaha drevená trojvrstvová) */
  novePolozky: number
  /** ceny „príklad“ položkám bez akejkoľvek ceny (iba nové položky z `nova(…)`) */
  cenyPrikladu: number
  /** existujúce položky cenníka 05, ktoré dostali vlastnú prirážku podľa svojho predaja (vo firme 4) */
  vlastnePrirazky: number
  /** položky cenníka bez mernej jednotky, ktorým sa doplnila MJ riadku */
  doplneneMj: number
  /** názvy položiek `kat(…)`, ktoré cenník 05 nemá (voľby / riadky ostali bez ceny) */
  chybajucePolozky: string[]
  /** prepojenie na konfigurátor 01 sa vynechalo (v jeho aktívnej definícii nesedí) – aj návrh a štart „ako pokládka“ */
  vynechanePrepojenie: boolean
}

export type VysledokElektroinstalacie = {
  /** založená revízia 1 definície 04 */
  definicia: boolean
  /** nové položky cenníka (Rámček 1-násobný, Prístroj spínača č. 1 / 5 / 6, Kryt spínača 1-tlačidlový) */
  novePolozky: number
  /** ceny „príklad“ (nákup a predaj × 1,38) položkám bez akejkoľvek ceny (iba nové položky z `nova(…)`) */
  cenyPrikladu: number
  /** existujúce položky cenníka 04, ktoré dostali vlastnú prirážku podľa svojho predaja (7 × 0,38 a hrebeň 1,2) */
  vlastnePrirazky: number
  /** položky cenníka bez mernej jednotky, ktorým sa doplnila MJ riadku */
  doplneneMj: number
  /** názvy položiek `kat(…)`, ktoré cenník 04 nemá (riadky ostali bez ceny) */
  chybajucePolozky: string[]
  /** šablóne miestnosti „Chodba“ sa pridala značka `chodba` */
  znackaChodba: boolean
  /** odporúčania z iného konfigurátora, ktoré sa vynechali (text) – ich podmienka v aktívnej definícii neplatí */
  vynechaneOdporucania: string[]
}

export type VysledokZdravotechniky = {
  /** založená revízia 1 definície 03 */
  definicia: boolean
  /** nové položky cenníka (Rozvod k pripojeniu, Montáž vane, Montáž batérie vaňovej) */
  novePolozky: number
  /** ceny „príklad“ položkám bez akejkoľvek ceny (iba nové položky z `nova(…)`) */
  cenyPrikladu: number
  /** položky cenníka bez mernej jednotky, ktorým sa doplnila MJ riadku (Prerobenie prípojky k radiátoru) */
  doplneneMj: number
  /** názvy položiek `kat(…)`, ktoré cenník 03 nemá (riadky ostali bez ceny) */
  chybajucePolozky: string[]
  /** šablóne miestnosti „WC“ sa pridala značka `wc` */
  znackaWc: boolean
  /** odporúčania z iného konfigurátora, ktoré sa vynechali (text) – ich podmienka v aktívnej definícii neplatí */
  vynechaneOdporucania: string[]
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
    zdravotechnika: { definicia: false, novePolozky: 0, cenyPrikladu: 0, doplneneMj: 0, chybajucePolozky: [], znackaWc: false, vynechaneOdporucania: [] },
    elektroinstalacia: { definicia: false, novePolozky: 0, cenyPrikladu: 0, vlastnePrirazky: 0, doplneneMj: 0, chybajucePolozky: [], znackaChodba: false, vynechaneOdporucania: [] },
    podlaha: { definicia: false, novePolozky: 0, cenyPrikladu: 0, vlastnePrirazky: 0, doplneneMj: 0, chybajucePolozky: [], vynechanePrepojenie: false },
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

/** Odporúčania s podmienkou nad iným konfigurátorom, na ktoré ukazujú chyby overenia (cesta `kroky.N.odporucania.M`). */
function odporucaniaSChybou(def: DefiniciaKonfiguratora, cesty: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const c of cesty) {
    const m = /^kroky\.(\d+)\.odporucania\.(\d+)/.exec(c)
    const o = m ? def.kroky[Number(m[1])]?.odporucania[Number(m[2])] : undefined
    if (o?.zKonfiguratora) out.add(`${m?.[1]}.${m?.[2]}`)
  }
  return out
}

async function naplnDefiniciu03(tx: DbAleboTransakcia, v: VysledokZdravotechniky, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const [ma] = await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD_MODULU_03)).limit(1)
  if (ma) return

  const cennik = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, poradie: katalogPolozka.poradie, sekcia: katalogPolozka.sekcia })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, KOD_MODULU_03), eq(katalogPolozka.aktivna, true)))
  const podlaNazvu = new Map<string, { id: Uuid; sekcia: string }>()
  for (const p of [...cennik].sort((a, b) => (a.id < b.id ? -1 : 1))) if (!podlaNazvu.has(p.nazov.trim())) podlaNazvu.set(p.nazov.trim(), { id: p.id, sekcia: p.sekcia })
  let poradie = cennik.reduce((m, p) => Math.max(m, p.poradie), 0)
  const chybajuce = new Set<string>()
  const nove = new Map<string, NovaPolozkaCennika>()
  const zNovych = new Set<string>()
  const sekcia = (nazov: string) => podlaNazvu.get(nazov)?.sekcia ?? null
  // 1. prechod: odkazy a nové položky (definícia sa skladá dvakrát – po založení nových položiek s ich id)
  definiciaZdravotechnika({
    kat: (nazov) => podlaNazvu.get(nazov)?.id ?? (chybajuce.add(nazov), null),
    nova: (p) => {
      zNovych.add(p.nazov)
      return podlaNazvu.get(p.nazov)?.id ?? (nove.set(p.nazov, p), null)
    },
    sekcia,
  })
  for (const p of nove.values()) {
    const [r] = await tx
      .insert(katalogPolozka)
      .values({ nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_03, sekcia: p.sekcia, poradie: ++poradie, zmenilId: ktoId })
      .returning({ id: katalogPolozka.id })
    const id = (r as { id: string }).id
    podlaNazvu.set(p.nazov, { id, sekcia: p.sekcia })
    audit.push(zaznam('katalog_polozka', id, null, null, { nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_03, sekcia: p.sekcia, poradie }))
  }
  v.novePolozky = nove.size
  v.chybajucePolozky = [...chybajuce].sort((a, b) => a.localeCompare(b, 'sk'))

  // ceny „príklad“ iba položkám z `nova(…)` bez akéhokoľvek záznamu ceny – cena firmy sa nikdy neprepíše; nákup na
  // 4 desatinné miesta, aby predaj pri prirážke modulu vyšiel presne ako v ukážke (145,00 · 95,00 · 38,50 €)
  const prirazka = await prirazkaModulu(tx, KOD_MODULU_03)
  const dnes = dnesnyDatum()
  const priklady = [...zNovych].map((n) => ({ nazov: n, id: (podlaNazvu.get(n) as { id: Uuid }).id }))
  const sCenou = new Set(
    (await tx.selectDistinct({ id: katalogCena.katalogPolozkaId }).from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, priklady.map((p) => p.id)))).map((r) => r.id),
  )
  for (const p of priklady.sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))) {
    if (sCenou.has(p.id)) continue
    const predaj = NOVE_POLOZKY_03.find((x) => x.nazov === p.nazov) as NovaPolozkaCennika
    const nakupMj = nakupPrikladu(predaj.prikladPredaj, prirazka, 4)
    await tx.insert(katalogCena).values({ katalogPolozkaId: p.id, platnostOd: dnes, nakupMj, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU, vytvorilId: ktoId })
    audit.push(zaznam('katalog_polozka', p.id, 'cena', null, { platnostOd: dnes, nakupMj, cennikovaCena: null, rabat: null, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU }))
    v.cenyPrikladu++
  }

  // definícia nad aktívnymi definíciami ostatných konfigurátorov (odporúčanie „V Stavbe – práca sa stierkuje …“)
  const aktivne = Object.entries(await aktivneDefinicieDb(tx)).filter(([kod]) => kod !== KOD_MODULU_03)
  const nacitane = await nacitajDefinicie(tx, aktivne.map(([, id]) => id))
  const zdroje = Object.fromEntries(aktivne.flatMap(([kod, id]) => (nacitane[id] ? [[kod, nacitane[id]]] : [])))
  let definicia = definiciaZdravotechnika({ kat: (nazov) => podlaNazvu.get(nazov)?.id ?? null, nova: (p) => podlaNazvu.get(p.nazov)?.id ?? null, sekcia })
  let overenie = overDefiniciu(definicia, { zdroje })
  if (!overenie.ok) {
    const zle = odporucaniaSChybou(definicia, overenie.chyby.map((c) => c.cesta))
    v.vynechaneOdporucania = definicia.kroky.flatMap((k, ki) => k.odporucania.filter((_, oi) => zle.has(`${ki}.${oi}`)).map((o) => o.text))
    definicia = { ...definicia, kroky: definicia.kroky.map((k, ki) => ({ ...k, odporucania: k.odporucania.filter((_, oi) => !zle.has(`${ki}.${oi}`)) })) }
    overenie = overDefiniciu(definicia, { zdroje })
  }
  if (!overenie.ok) throw new Error(`Definícia 03 neprešla overením: ${overenie.chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; ')}`)
  v.doplneneMj = await doplnMjPoloziek(tx, overenie.definicia, audit, zaznam, ktoId)

  // značka `wc` šablóne „WC“ (iba pridať; premenovaná šablóna = nič – prvý kus WC ide do kúpeľne)
  const sablony = await tx.select({ id: sablonaMiestnosti.id, nazov: sablonaMiestnosti.nazov, znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti)
  for (const s of sablony.filter((x) => x.nazov.trim().toLowerCase() === 'wc' && !x.znacky.includes(ZNACKA_WC))) {
    const znacky = [...s.znacky, ZNACKA_WC]
    await tx.update(sablonaMiestnosti).set({ znacky, zmenilId: ktoId }).where(eq(sablonaMiestnosti.id, s.id))
    audit.push(zaznam('sablona_miestnosti', s.id, 'znacky', s.znacky, znacky))
    v.znackaWc = true
  }

  const [zalozena] = await tx
    .insert(konfiguratorDefinicia)
    .values({ modulKod: KOD_MODULU_03, revizia: 1, format: 1, dokument: overenie.definicia as unknown as Record<string, unknown>, vytvorilId: ktoId, zmenilId: ktoId })
    .returning({ id: konfiguratorDefinicia.id })
  const definiciaId = (zalozena as { id: string }).id
  audit.push(zaznam('konfigurator_definicia', definiciaId, null, null, { modulKod: KOD_MODULU_03, revizia: 1, zdrojovaRevizia: null }))
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD_MODULU_03))
  if (n) await tx.update(nastavenieModulu).set({ definiciaId, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, KOD_MODULU_03))
  else await tx.insert(nastavenieModulu).values({ modulKod: KOD_MODULU_03, definiciaId, zmenilId: ktoId })
  audit.push(zaznam('nastavenie_modulu', KOD_MODULU_03, 'definiciaId', n?.definiciaId ?? null, definiciaId))
  v.definicia = true
}

async function naplnDefiniciu04(tx: DbAleboTransakcia, v: VysledokElektroinstalacie, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const [ma] = await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD_MODULU_04)).limit(1)
  if (ma) return

  const cennik = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, poradie: katalogPolozka.poradie, sekcia: katalogPolozka.sekcia, mj: katalogPolozka.mj, vlastnaPrirazka: katalogPolozka.vlastnaPrirazka })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, KOD_MODULU_04), eq(katalogPolozka.aktivna, true)))

  // vlastná prirážka existujúcim položkám (rozhodnutie koordinátora k15): platný predaj ≠ round4(nákup × (1 + prirážka
  // konfigurátora)) → najkratšia prirážka, ktorá ho dá; ceny ani položky s prirážkou sa nemenia
  v.vlastnePrirazky = await doplnVlastnePrirazky(tx, KOD_MODULU_04, audit, zaznam, ktoId)
  const podlaNazvu = new Map<string, { id: Uuid; sekcia: string; mj: string }>()
  for (const p of [...cennik].sort((a, b) => (a.id < b.id ? -1 : 1))) if (!podlaNazvu.has(p.nazov.trim())) podlaNazvu.set(p.nazov.trim(), { id: p.id, sekcia: p.sekcia, mj: p.mj })
  let poradie = cennik.reduce((m, p) => Math.max(m, p.poradie), 0)
  const chybajuce = new Set<string>()
  const nove = new Map<string, NovaPolozka04>()
  const zNovych = new Set<string>()
  const sekcia = (nazov: string) => podlaNazvu.get(nazov)?.sekcia ?? null
  const mj = (nazov: string) => podlaNazvu.get(nazov)?.mj ?? null
  // 1. prechod: odkazy a nové položky (definícia sa skladá dvakrát – po založení nových položiek s ich id)
  definiciaElektroinstalacia({
    kat: (nazov) => podlaNazvu.get(nazov)?.id ?? (chybajuce.add(nazov), null),
    nova: (p) => {
      zNovych.add(p.nazov)
      return podlaNazvu.get(p.nazov)?.id ?? (nove.set(p.nazov, p), null)
    },
    sekcia,
    mj,
  })
  for (const p of nove.values()) {
    // nová položka má vlastnú prirážku sekcie (38 %) – predaj „príkladu“ = nákup × 1,38 aj po zmene prirážky konfigurátora
    const [r] = await tx
      .insert(katalogPolozka)
      .values({ nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_04, sekcia: p.sekcia, poradie: ++poradie, vlastnaPrirazka: PRIRAZKA_PRIKLADU_04, zmenilId: ktoId })
      .returning({ id: katalogPolozka.id })
    const id = (r as { id: string }).id
    podlaNazvu.set(p.nazov, { id, sekcia: p.sekcia, mj: p.mj })
    audit.push(zaznam('katalog_polozka', id, null, null, { nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_04, sekcia: p.sekcia, poradie, vlastnaPrirazka: PRIRAZKA_PRIKLADU_04 }))
  }
  v.novePolozky = nove.size
  v.chybajucePolozky = [...chybajuce].sort((a, b) => a.localeCompare(b, 'sk'))

  // ceny „príklad“ iba položkám z `nova(…)` bez akéhokoľvek záznamu ceny – cena firmy sa nikdy neprepíše; nákup zo
  // vzorového Excelu a predaj s prirážkou sekcie 38 % (riadok `own` – štítok „príklad“ aj upozornenie pred odoslaním)
  const dnes = dnesnyDatum()
  const priklady = [...zNovych].map((n) => ({ nazov: n, id: (podlaNazvu.get(n) as { id: Uuid }).id }))
  const sCenou = new Set(
    (await tx.selectDistinct({ id: katalogCena.katalogPolozkaId }).from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, priklady.map((p) => p.id)))).map((r) => r.id),
  )
  for (const p of priklady.sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))) {
    if (sCenou.has(p.id)) continue
    const x = NOVE_POLOZKY_04.find((n) => n.nazov === p.nazov) as NovaPolozka04
    const cena = { platnostOd: dnes, nakupMj: x.prikladNakup, predajMj: x.prikladPredaj, zdroj: 'rucne' as const, zdrojPopis: POPIS_PRIKLADU }
    await tx.insert(katalogCena).values({ katalogPolozkaId: p.id, ...cena, vytvorilId: ktoId })
    audit.push(zaznam('katalog_polozka', p.id, 'cena', null, { platnostOd: dnes, nakupMj: x.prikladNakup, predajMj: x.prikladPredaj, cennikovaCena: null, rabat: null, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU }))
    v.cenyPrikladu++
  }

  // definícia nad aktívnymi definíciami ostatných konfigurátorov (rovnako ako 03 – 04 dnes z iného konfigurátora nečíta)
  const aktivne = Object.entries(await aktivneDefinicieDb(tx)).filter(([kod]) => kod !== KOD_MODULU_04)
  const nacitane = await nacitajDefinicie(tx, aktivne.map(([, id]) => id))
  const zdroje = Object.fromEntries(aktivne.flatMap(([kod, id]) => (nacitane[id] ? [[kod, nacitane[id]]] : [])))
  let definicia = definiciaElektroinstalacia({ kat: (nazov) => podlaNazvu.get(nazov)?.id ?? null, nova: (p) => podlaNazvu.get(p.nazov)?.id ?? null, sekcia, mj })
  let overenie = overDefiniciu(definicia, { zdroje })
  if (!overenie.ok) {
    const zle = odporucaniaSChybou(definicia, overenie.chyby.map((c) => c.cesta))
    v.vynechaneOdporucania = definicia.kroky.flatMap((k, ki) => k.odporucania.filter((_, oi) => zle.has(`${ki}.${oi}`)).map((o) => o.text))
    definicia = { ...definicia, kroky: definicia.kroky.map((k, ki) => ({ ...k, odporucania: k.odporucania.filter((_, oi) => !zle.has(`${ki}.${oi}`)) })) }
    overenie = overDefiniciu(definicia, { zdroje })
  }
  if (!overenie.ok) throw new Error(`Definícia 04 neprešla overením: ${overenie.chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; ')}`)
  v.doplneneMj = await doplnMjPoloziek(tx, overenie.definicia, audit, zaznam, ktoId)

  // značka `chodba` šablóne „Chodba“ (iba pridať; premenovaná šablóna = nič – Chodba ráta „inak“); zákazky sa nemenia
  const sablony = await tx.select({ id: sablonaMiestnosti.id, nazov: sablonaMiestnosti.nazov, znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti)
  for (const s of sablony.filter((x) => x.nazov.trim().toLowerCase() === 'chodba' && !x.znacky.includes(ZNACKA_CHODBA))) {
    const znacky = [...s.znacky, ZNACKA_CHODBA]
    await tx.update(sablonaMiestnosti).set({ znacky, zmenilId: ktoId }).where(eq(sablonaMiestnosti.id, s.id))
    audit.push(zaznam('sablona_miestnosti', s.id, 'znacky', s.znacky, znacky))
    v.znackaChodba = true
  }

  const [zalozena] = await tx
    .insert(konfiguratorDefinicia)
    .values({ modulKod: KOD_MODULU_04, revizia: 1, format: 1, dokument: overenie.definicia as unknown as Record<string, unknown>, vytvorilId: ktoId, zmenilId: ktoId })
    .returning({ id: konfiguratorDefinicia.id })
  const definiciaId = (zalozena as { id: string }).id
  audit.push(zaznam('konfigurator_definicia', definiciaId, null, null, { modulKod: KOD_MODULU_04, revizia: 1, zdrojovaRevizia: null }))
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD_MODULU_04))
  if (n) await tx.update(nastavenieModulu).set({ definiciaId, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, KOD_MODULU_04))
  else await tx.insert(nastavenieModulu).values({ modulKod: KOD_MODULU_04, definiciaId, zmenilId: ktoId })
  audit.push(zaznam('nastavenie_modulu', KOD_MODULU_04, 'definiciaId', n?.definiciaId ?? null, definiciaId))
  v.definicia = true
}

/**
 * Vlastná prirážka položkám cenníka modulu (spoločné pre 04 a 05, rozhodnutie koordinátora k15): aktívnym položkám bez
 * vlastnej prirážky, ktorých platný predaj / MJ (bez cenníkovej ceny, s nákupom > 0) sa líši od round4(nákup × (1 +
 * prirážka konfigurátora)), zapíše najkratšiu prirážku, ktorá ich predaj dá (`najkratsiaPrirazka`). Záznamy cien ani
 * položky s prirážkou sa nemenia. Vráti počet označených položiek.
 */
export async function doplnVlastnePrirazky(tx: DbAleboTransakcia, kodModulu: string, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<number> {
  const bezPrirazky = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, kodModulu), eq(katalogPolozka.aktivna, true), sql`${katalogPolozka.vlastnaPrirazka} is null`))
  if (bezPrirazky.length === 0) return 0
  const prirazka = await prirazkaModulu(tx, kodModulu)
  const zaznamy = await tx.select().from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, bezPrirazky.map((p) => p.id)))
  let pocet = 0
  for (const p of [...bezPrirazky].sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk') || (a.id < b.id ? -1 : 1))) {
    const c = aktualnaCena(zaznamy.filter((x) => x.katalogPolozkaId === p.id).map((x) => ({ ...x, vytvorene: x.vytvorene.toISOString() })), dnesnyDatum())
    if (!c || c.cennikovaCena !== null || c.nakupMj === null || c.predajMj === null || !d(c.nakupMj).gt(0)) continue
    if (r4(d(c.nakupMj).times(d(prirazka).plus(1))).eq(d(c.predajMj))) continue
    const vlastna = najkratsiaPrirazka(d(c.nakupMj).toFixed(), d(c.predajMj).toFixed())
    await tx.update(katalogPolozka).set({ vlastnaPrirazka: vlastna, zmenilId: ktoId }).where(eq(katalogPolozka.id, p.id))
    audit.push(zaznam('katalog_polozka', p.id, 'vlastnaPrirazka', null, vlastna))
    pocet++
  }
  return pocet
}

/**
 * Definícia bez prepojenia na iný konfigurátor: bez `prepojenie`, návrhov „podľa prepojenia“ a štartov s takým výskytom.
 * `dlazdice` = iba prepojenia týchto dlaždíc (naplnenie 06 – 18 – `naplnenie/pomocnik.ts`); chýba = všetky (05).
 */
export function bezPrepojenia(def: DefiniciaKonfiguratora, dlazdice?: ReadonlySet<string>): DefiniciaKonfiguratora {
  const vynechat = (id: string) => dlazdice === undefined || dlazdice.has(id)
  const dlazdica = (dl: Dlazdica): Dlazdica => {
    if (!dl.prepojenie || !vynechat(dl.id)) return dl
    const x: Dlazdica = { ...dl }
    delete x.prepojenie
    if (x.navrhyMiestnosti) x.navrhyMiestnosti = x.navrhyMiestnosti.filter((n) => n.vyber.druh !== 'podlaPrepojenia')
    return x
  }
  const sPrepojenim = (vs: { dlazdica: string; podlaPrepojenia?: true }) => vs.podlaPrepojenia === true && vynechat(vs.dlazdica)
  return {
    ...def,
    kroky: def.kroky.map((k) => ({
      ...k,
      dlazdice: k.dlazdice.map(dlazdica),
      detaily: k.detaily && { ...k.detaily, dlazdice: k.detaily.dlazdice.map(dlazdica) },
      odporucania: k.odporucania.filter((o) => !(o.vyskyt && sPrepojenim(o.vyskyt)) && !(o.aj ?? []).some(sPrepojenim)),
    })),
    rychleStarty: def.rychleStarty.filter((r) => !r.vyskyty.some(sPrepojenim)),
  }
}

async function naplnDefiniciu05(tx: DbAleboTransakcia, v: VysledokPodlahy, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<void> {
  const [ma] = await tx.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD_MODULU_05)).limit(1)
  if (ma) return

  // vlastná prirážka položkám firmy pred založením nových (tie predaj pri prirážke modulu majú)
  v.vlastnePrirazky = await doplnVlastnePrirazky(tx, KOD_MODULU_05, audit, zaznam, ktoId)

  const cennik = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, poradie: katalogPolozka.poradie, sekcia: katalogPolozka.sekcia })
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.modulKod, KOD_MODULU_05), eq(katalogPolozka.aktivna, true)))
  const podlaNazvu = new Map<string, { id: Uuid; sekcia: string }>()
  for (const p of [...cennik].sort((a, b) => (a.id < b.id ? -1 : 1))) if (!podlaNazvu.has(p.nazov.trim())) podlaNazvu.set(p.nazov.trim(), { id: p.id, sekcia: p.sekcia })
  let poradie = cennik.reduce((m, p) => Math.max(m, p.poradie), 0)
  const chybajuce = new Set<string>()
  const nove = new Map<string, NovaPolozka05>()
  const zNovych = new Set<string>()
  const sekcia = (nazov: string) => podlaNazvu.get(nazov)?.sekcia ?? null
  // 1. prechod: odkazy a nové položky (definícia sa skladá dvakrát – po založení nových položiek s ich id)
  definiciaPodlaha({
    kat: (nazov) => podlaNazvu.get(nazov)?.id ?? (chybajuce.add(nazov), null),
    nova: (p) => {
      zNovych.add(p.nazov)
      return podlaNazvu.get(p.nazov)?.id ?? (nove.set(p.nazov, p), null)
    },
    sekcia,
  })
  for (const p of nove.values()) {
    // údaje iba novým položkám (dekor a rozmer z ukážky); bez vlastnej prirážky – predaj pri prirážke modulu
    const udaje = { ...p.udaje }
    const [r] = await tx
      .insert(katalogPolozka)
      .values({ nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_05, sekcia: p.sekcia, poradie: ++poradie, udaje, zmenilId: ktoId })
      .returning({ id: katalogPolozka.id })
    const id = (r as { id: string }).id
    podlaNazvu.set(p.nazov, { id, sekcia: p.sekcia })
    audit.push(zaznam('katalog_polozka', id, null, null, { nazov: p.nazov, mj: p.mj, modulKod: KOD_MODULU_05, sekcia: p.sekcia, poradie, udaje }))
  }
  v.novePolozky = nove.size
  v.chybajucePolozky = [...chybajuce].sort((a, b) => a.localeCompare(b, 'sk'))

  // ceny „príklad“ iba položkám z `nova(…)` bez akéhokoľvek záznamu ceny – cena firmy sa nikdy neprepíše; nákup a predaj
  // pri prirážke modulu 20 % (riadok `inherit` – štítok „príklad“ aj upozornenie pred odoslaním)
  const dnes = dnesnyDatum()
  const priklady = [...zNovych].map((n) => ({ nazov: n, id: (podlaNazvu.get(n) as { id: Uuid }).id }))
  const sCenou = new Set(
    (await tx.selectDistinct({ id: katalogCena.katalogPolozkaId }).from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, priklady.map((p) => p.id)))).map((r) => r.id),
  )
  for (const p of priklady.sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))) {
    if (sCenou.has(p.id)) continue
    const x = NOVE_POLOZKY_05.find((n) => n.nazov === p.nazov) as NovaPolozka05
    await tx.insert(katalogCena).values({ katalogPolozkaId: p.id, platnostOd: dnes, nakupMj: x.prikladNakup, predajMj: x.prikladPredaj, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU, vytvorilId: ktoId })
    audit.push(zaznam('katalog_polozka', p.id, 'cena', null, { platnostOd: dnes, nakupMj: x.prikladNakup, predajMj: x.prikladPredaj, cennikovaCena: null, rabat: null, zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU }))
    v.cenyPrikladu++
  }

  // definícia nad aktívnymi definíciami ostatných konfigurátorov (prepojenie na plávajúcu podlahu 01)
  const aktivne = Object.entries(await aktivneDefinicieDb(tx)).filter(([kod]) => kod !== KOD_MODULU_05)
  const nacitane = await nacitajDefinicie(tx, aktivne.map(([, id]) => id))
  const zdroje = Object.fromEntries(aktivne.flatMap(([kod, id]) => (nacitane[id] ? [[kod, nacitane[id]]] : [])))
  let definicia = definiciaPodlaha({ kat: (nazov) => podlaNazvu.get(nazov)?.id ?? null, nova: (p) => podlaNazvu.get(p.nazov)?.id ?? null, sekcia: (n) => sekcia(n) ?? SEKCIA_05 })
  let overenie = overDefiniciu(definicia, { zdroje })
  if (!overenie.ok && overenie.chyby.some((c) => /\.prepojenie$/.test(c.cesta))) {
    definicia = bezPrepojenia(definicia)
    v.vynechanePrepojenie = true
    overenie = overDefiniciu(definicia, { zdroje })
  }
  if (!overenie.ok) throw new Error(`Definícia 05 neprešla overením: ${overenie.chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; ')}`)
  v.doplneneMj = await doplnMjPoloziek(tx, overenie.definicia, audit, zaznam, ktoId)

  const [zalozena] = await tx
    .insert(konfiguratorDefinicia)
    .values({ modulKod: KOD_MODULU_05, revizia: 1, format: 1, dokument: overenie.definicia as unknown as Record<string, unknown>, vytvorilId: ktoId, zmenilId: ktoId })
    .returning({ id: konfiguratorDefinicia.id })
  const definiciaId = (zalozena as { id: string }).id
  audit.push(zaznam('konfigurator_definicia', definiciaId, null, null, { modulKod: KOD_MODULU_05, revizia: 1, zdrojovaRevizia: null }))
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD_MODULU_05))
  if (n) await tx.update(nastavenieModulu).set({ definiciaId, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, KOD_MODULU_05))
  else await tx.insert(nastavenieModulu).values({ modulKod: KOD_MODULU_05, definiciaId, zmenilId: ktoId })
  audit.push(zaznam('nastavenie_modulu', KOD_MODULU_05, 'definiciaId', n?.definiciaId ?? null, definiciaId))
  v.definicia = true
}

/** Naplní definíciu 01, šablóny miestností, miestnosti vzoru, definíciu 02, 03, 04 a 05 (v transakcii volajúceho). */
export async function naplnDefinicie(tx: DbAleboTransakcia, audit: ZaznamAuditu[], zaznam: Zaznam, ktoId: string | null): Promise<VysledokDefinicii> {
  const v = prazdnyVysledokDefinicii()
  await naplnDefiniciu01(tx, v, audit, zaznam, ktoId)
  await naplnSablonyMiestnosti(tx, v, audit, zaznam, ktoId)
  await naplnMiestnostiVzoru(tx, v, audit, zaznam, ktoId)
  await naplnDefiniciu02(tx, v.material, audit, zaznam, ktoId)
  await naplnDefiniciu03(tx, v.zdravotechnika, audit, zaznam, ktoId)
  await naplnDefiniciu04(tx, v.elektroinstalacia, audit, zaznam, ktoId)
  await naplnDefiniciu05(tx, v.podlaha, audit, zaznam, ktoId)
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
  const z = v.zdravotechnika
  if (z.definicia) {
    riadky.push(
      `definícia konfigurátora 03 Zdravotechnika: revízia 1 (nové položky cenníka: ${z.novePolozky}, ceny „príklad“ položkám bez ceny: ${z.cenyPrikladu}, doplnené merné jednotky položkám cenníka: ${z.doplneneMj}${z.znackaWc ? ', šablóna miestnosti „WC“ dostala značku wc' : ''})`,
    )
  }
  for (const n of z.chybajucePolozky) riadky.push(`POZOR: položka cenníka „${n}“ v module 03 nie je – riadok montáže ostal bez ceny (doplňte ju v cenníku)`)
  for (const n of z.vynechaneOdporucania) riadky.push(`POZOR: odporúčanie „${n}“ sa v konfigurátore 03 vynechalo – v konfigurátore, na ktorý odkazuje, jeho podmienka nesedí`)
  const e = v.elektroinstalacia
  if (e.definicia) {
    riadky.push(
      `definícia konfigurátora 04 Elektroinštalácia: revízia 1 (nové položky cenníka: ${e.novePolozky}, ceny „príklad“ položkám bez ceny: ${e.cenyPrikladu}, vlastná prirážka položkám cenníka: ${e.vlastnePrirazky}, doplnené merné jednotky položkám cenníka: ${e.doplneneMj}${e.znackaChodba ? ', šablóna miestnosti „Chodba“ dostala značku chodba' : ''})`,
    )
  }
  for (const n of e.chybajucePolozky) riadky.push(`POZOR: položka cenníka „${n}“ v module 04 nie je – riadok ostal bez ceny (doplňte ju v cenníku)`)
  for (const n of e.vynechaneOdporucania) riadky.push(`POZOR: odporúčanie „${n}“ sa v konfigurátore 04 vynechalo – v konfigurátore, na ktorý odkazuje, jeho podmienka nesedí`)
  const p = v.podlaha
  if (p.definicia) {
    riadky.push(
      `definícia konfigurátora 05 Podlaha: revízia 1 (nové položky cenníka: ${p.novePolozky}, ceny „príklad“ položkám bez ceny: ${p.cenyPrikladu}, vlastná prirážka položkám cenníka: ${p.vlastnePrirazky}, doplnené merné jednotky položkám cenníka: ${p.doplneneMj})`,
    )
  }
  for (const n of p.chybajucePolozky) riadky.push(`POZOR: položka cenníka „${n}“ v module 05 nie je – voľba alebo riadok ostali bez ceny (doplňte ju v cenníku)`)
  if (p.vynechanePrepojenie) riadky.push('POZOR: návrh podláh zo Stavby – práca sa v konfigurátore 05 vynechal – jeho plávajúca podlaha v aktívnej definícii nesedí')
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
