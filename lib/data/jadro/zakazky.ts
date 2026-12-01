/**
 * Zákazky a verzie nad databázou (bez kontroly oprávnení – tú robia verejné funkcie v lib/data).
 * Každá funkcia beží v transakcii, ktorú dostane, a zapisuje AuditLog.
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, max, sql } from 'drizzle-orm'
import type { Cislo, Miestnost, Platba, Polozka, Rozpocet, Termin, VypocetMiestnosti } from '@/lib/kalkulacia'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import {
  auditLog,
  firma,
  modul,
  nastavenia,
  nastavenieModulu,
  polozka,
  pouzivatel,
  sablonaMiestnosti,
  sablonaSekcie,
  sekcia,
  verziaRozpoctu,
  vykres,
  vymera,
  zakazka,
  zakazkaKlient,
} from '@/lib/db/schema'
import type { StavZakazky, VerziaRozpoctuRiadok, ZakazkaKlientRiadok, ZakazkaRiadok, ZdrojZmeny } from '@/lib/db/typy'
import type { VysledokImportu, ZdrojPolozky } from '@/lib/import'
import { cisloPonukyZakazky } from '@/lib/klient/zostav'
import { MODULY } from '@/lib/moduly'
import type { ViesJson } from '@/lib/vies/typy'
import { viesPreIcDph } from '@/lib/vies/vstupy'
import { hodnotaAuditu, zapisAudit, type ZaznamAuditu } from './audit'
import { hlavickaZRozpoctu, kanonicke, kanonickeN, riadkyZRozpoctu, vypocetZJson, type MoznostiZapisu, type RiadkyNaZapis } from './prevod'
import { nacitajRiadkyVerzii, vlozRiadky } from './riadky'
import { vytvorSnimkuPonukyDb } from './snimka-ponuky'
import { VZOR_ZAKAZKA_ID } from '../vzor'

/** Pevné id vzorovej zákazky – seed ju podľa neho spozná a druhý raz nezaloží (`lib/data/vzor.ts` – číta ho aj prehliadač). */
export { VZOR_ZAKAZKA_ID }
export const NAZOV_VZORU = 'VZOR – s klimatizáciami'

/**
 * Druh konfliktu: `duplicita` = taký záznam už je (názov, kód, značka), `subezna` = záznam medzitým zmenil niekto iný
 * (obrazovka ponúkne „Načítať znova“).
 */
export type DruhKonfliktu = 'duplicita' | 'subezna'

/** Podrobnosti chyby pre obrazovku: `pole` = vstup, ku ktorému hláška patrí (napr. `kod`, `cena.nakupMj`). */
export type DetailChyby = { pole?: string; konflikt?: DruhKonfliktu }

/** Kto naposledy zmenil záznam bez používateľa (naplnenie Správy, import, migrácia). */
export const KTO_SYSTEM = 'systém (naplnenie / import)'

/** Chyba, ktorú má vidieť používateľ (slovenská hláška bez vnútorných detailov), voliteľne s poľom a druhom konfliktu. */
export class ChybaDat extends Error {
  constructor(
    readonly dovod: 'neexistuje' | 'zamknute' | 'neplatne' | 'konflikt',
    sprava: string,
    readonly detail: DetailChyby = {},
  ) {
    super(sprava)
    this.name = 'ChybaDat'
  }
}

/** Údaje klienta zákazky; IČO, DIČ a IČ DPH iba pri firemnom odberateľovi (kolo k9), `vies` = overenie IČ DPH. */
export type UdajeKlienta = {
  meno: string
  adresa: string
  email: string
  telefon: string
  poznamka: string
  ico: string
  dic: string
  icDph: string
  vies: ViesJson | null
}

export type UdajeZakazky = {
  nazov: string
  stav?: StavZakazky
  /** zodpovedný rozpočtár; predvolene ten, kto zákazku zakladá */
  zodpovednyId?: string | null
  /** firma, ktorá ponuku vystavuje (kolo k9); vynechaná = predvolená */
  firmaId?: string
  klient?: Partial<UdajeKlienta>
}

const POLIA_KLIENTA = ['meno', 'adresa', 'email', 'telefon', 'poznamka', 'ico', 'dic', 'icDph'] as const

/** Rovnaký výsledok VIES (jsonb z DB má iné poradie kľúčov než objekt z formulára). */
export function rovnakeVies(a: ViesJson | null, b: ViesJson | null): boolean {
  if (a === null || b === null) return a === b
  return a.stav === b.stav && a.icDph === b.icDph && a.kedy === b.kedy && a.nazov === b.nazov && a.adresa === b.adresa
}

/**
 * Firma pre zákazku (založenie, zmena v zákazke): musí existovať; neaktívna iba vtedy, keď ju zákazka už má
 * (`aktualnaId`). Vráti riadok (id, názov).
 */
export async function overFirmuZakazkyDb(tx: DbAleboTransakcia, id: string, aktualnaId?: string | null): Promise<{ id: string; nazov: string }> {
  const [r] = await tx.select({ id: firma.id, aktivna: firma.aktivna, nazov: firma.nazov }).from(firma).where(eq(firma.id, id))
  if (!r) throw new ChybaDat('neexistuje', 'Vybraná firma medzitým zanikla. Načítajte stránku znova.', { pole: 'firmaId' })
  const nazov = r.nazov.trim() || 'Firma bez názvu'
  if (!r.aktivna && r.id !== aktualnaId) throw new ChybaDat('neplatne', `Firma „${nazov}“ je neaktívna – novým zákazkám sa neponúka.`, { pole: 'firmaId' })
  return { id: r.id, nazov: r.nazov }
}

// ---------------------------------------------------------------------------------------------------------------
// Audit založenia
// ---------------------------------------------------------------------------------------------------------------

type KontextAuditu = { ktoId: string | null; zakazkaId: string; verziaId: string | null; zdroj: ZdrojZmeny; operacia: string }

function zaznam(k: KontextAuditu, entita: string, entitaId: string, nova: unknown, pole: string | null = null): ZaznamAuditu {
  return {
    ktoId: k.ktoId,
    zakazkaId: k.zakazkaId,
    verziaId: k.verziaId,
    entita,
    entitaId,
    pole,
    staraHodnota: null,
    novaHodnota: hodnotaAuditu(nova),
    zdroj: k.zdroj,
    operacia: k.operacia,
  }
}

/**
 * Záznamy auditu o založení všetkých entít verzie; pri importe aj pôvod v Exceli. Id entity v AuditLogu je rovnaké
 * ako v kľúčoch entít (lib/operacie): položka a sekcia = UUID riadku, modul a výmera = kód (jedinečný vo verzii).
 */
function auditEntitVerzie(
  k: KontextAuditu,
  rozpocet: Rozpocet,
  riadky: RiadkyNaZapis,
  povod?: Readonly<Record<string, ZdrojPolozky>>,
): ZaznamAuditu[] {
  const zaznamy: ZaznamAuditu[] = []
  for (const m of rozpocet.moduly) {
    const { sekcie, polozky, ...hlavicka } = m
    zaznamy.push(zaznam(k, 'modul', m.kod, hlavicka))
    for (const s of sekcie) {
      const id = riadky.idSekcii.get(s.id) as string
      zaznamy.push(zaznam(k, 'sekcia', id, { ...s, id, modul: m.kod }))
    }
    for (const p of polozky) {
      const id = riadky.idPoloziek.get(p.id) as string
      const novaPolozka: Polozka & { modul: string; povod?: ZdrojPolozky } = {
        ...p,
        id,
        sekciaId: riadky.idSekcii.get(p.sekciaId) as string,
        modul: m.kod,
      }
      const odkial = povod?.[p.id]
      if (odkial) novaPolozka.povod = odkial
      zaznamy.push(zaznam(k, 'polozka', id, novaPolozka))
    }
  }
  for (const v of rozpocet.vymery) zaznamy.push(zaznam(k, 'vymera', v.kod, v))
  for (const m of rozpocet.miestnosti) zaznamy.push(zaznam(k, 'miestnost', m.kod, m))
  return zaznamy
}

// ---------------------------------------------------------------------------------------------------------------
// Založenie zákazky
// ---------------------------------------------------------------------------------------------------------------

export type ZalozenaZakazka = { zakazkaId: string; verziaId: string; riadky: RiadkyNaZapis | null }

async function vlozZakazku(
  tx: DbAleboTransakcia,
  udaje: UdajeZakazky,
  ktoId: string | null,
  id?: string,
): Promise<ZakazkaRiadok> {
  const nazov = udaje.nazov.trim()
  if (!nazov) throw new ChybaDat('neplatne', 'Zadajte názov zákazky.')
  // bez firmy dostane zákazka predvolenú (DEFAULT predvolena_firma_id() v DB)
  const firmaId = udaje.firmaId ? (await overFirmuZakazkyDb(tx, udaje.firmaId)).id : undefined
  const [z] = await tx
    .insert(zakazka)
    .values({
      ...(id ? { id } : {}),
      ...(firmaId ? { firmaId } : {}),
      nazov,
      stav: udaje.stav ?? 'rozpracovane',
      zodpovednyId: udaje.zodpovednyId === undefined ? ktoId : udaje.zodpovednyId,
      vytvorilId: ktoId,
      zmenilId: ktoId,
    })
    .returning()
  const klient = udaje.klient ?? {}
  await tx.insert(zakazkaKlient).values({
    zakazkaId: (z as ZakazkaRiadok).id,
    ...Object.fromEntries(POLIA_KLIENTA.map((p) => [p, (klient[p] ?? '').trim()])),
    vies: viesPreIcDph(klient.vies ?? null, (klient.icDph ?? '').trim()),
    zmenilId: ktoId,
  })
  return z as ZakazkaRiadok
}

async function vlozVerziu(
  tx: DbAleboTransakcia,
  hodnoty: {
    zakazkaId: string
    cislo: number
    rozpocet: Pick<Rozpocet, 'sadzbaDph' | 'prenesenieDanovejPovinnosti' | 'vypocetMiestnosti'>
    ktoId: string | null
    zdrojovaVerziaId?: string | null
    poznamka?: string
  },
): Promise<VerziaRozpoctuRiadok> {
  const [v] = await tx
    .insert(verziaRozpoctu)
    .values({
      zakazkaId: hodnoty.zakazkaId,
      cislo: hodnoty.cislo,
      ...hlavickaZRozpoctu(hodnoty.rozpocet),
      zdrojovaVerziaId: hodnoty.zdrojovaVerziaId ?? null,
      poznamka: hodnoty.poznamka ?? '',
      vytvorilId: hodnoty.ktoId,
      zmenilId: hodnoty.ktoId,
    })
    .returning()
  return v as VerziaRozpoctuRiadok
}

/** Výkresy zákazky z kódov v položkách (bez súboru); existujúce kódy ostanú. */
export async function doplnVykresy(tx: DbAleboTransakcia, zakazkaId: string, ktoId: string | null): Promise<string[]> {
  const kody = await tx.execute<{ kod: string }>(sql`
    select distinct trim(p.vykres) as kod
    from ${polozka} p
    join ${modul} m on m.id = p.modul_id
    join ${verziaRozpoctu} v on v.id = m.verzia_id
    where v.zakazka_id = ${zakazkaId} and trim(p.vykres) <> ''
    order by 1`)
  const zoznam = kody.rows.map((r) => r.kod)
  if (zoznam.length === 0) return []
  const vlozene = await tx
    .insert(vykres)
    .values(zoznam.map((kod) => ({ zakazkaId, kod, vytvorilId: ktoId, zmenilId: ktoId })))
    .onConflictDoNothing()
    .returning({ kod: vykres.kod })
  return vlozene.map((r) => r.kod)
}

/** Konštanty výpočtu plôch zo Správy (Nastavenia) – snímka do novej zákazky. */
export async function vypocetZNastaveni(tx: DbAleboTransakcia): Promise<VypocetMiestnosti> {
  const [n] = await tx.select({ v: nastavenia.vypocetMiestnosti }).from(nastavenia).where(eq(nastavenia.id, 1))
  return vypocetZJson(n?.v)
}

/**
 * Založí zákazku s prvou verziou z `Rozpocet` (importér, prázdny rozpočet). Id domény sa premapujú na UUID.
 * Konštanty výpočtu plôch verzie sú snímka z Nastavení v čase založenia (nie z `rozpocet.vypocetMiestnosti`).
 * Audit: zákazka, klient (bez hodnôt), verzia a každá entita verzie (pri importe aj pôvod v Exceli).
 */
export async function zalozZakazkuSRozpoctom(
  tx: DbAleboTransakcia,
  vstup: {
    udaje: UdajeZakazky
    rozpocet: Rozpocet
    ktoId: string | null
    zdroj: ZdrojZmeny
    operacia: string
    id?: string
    povod?: Readonly<Record<string, ZdrojPolozky>>
    katalog?: MoznostiZapisu['katalog']
    /** doplňujúce údaje do auditu založenia zákazky (napr. názov súboru importu) */
    poznamkaAuditu?: Record<string, unknown>
  },
): Promise<ZalozenaZakazka> {
  const z = await vlozZakazku(tx, vstup.udaje, vstup.ktoId, vstup.id)
  const vypocetMiestnosti = await vypocetZNastaveni(tx)
  const v = await vlozVerziu(tx, { zakazkaId: z.id, cislo: 1, rozpocet: { ...vstup.rozpocet, vypocetMiestnosti }, ktoId: vstup.ktoId })
  const riadky = riadkyZRozpoctu(vstup.rozpocet, v.id, { ktoId: vstup.ktoId, katalog: vstup.katalog })
  await vlozRiadky(tx, riadky)
  await doplnVykresy(tx, z.id, vstup.ktoId)
  const k: KontextAuditu = { ktoId: vstup.ktoId, zakazkaId: z.id, verziaId: v.id, zdroj: vstup.zdroj, operacia: vstup.operacia }
  await zapisAudit(tx, [
    zaznam(k, 'zakazka', z.id, { nazov: z.nazov, stav: z.stav, ...vstup.poznamkaAuditu }),
    zaznam(k, 'zakazka_klient', z.id, null),
    zaznam(k, 'verzia', v.id, { cislo: v.cislo, sadzbaDph: v.sadzbaDph, prenesenieDanovejPovinnosti: v.prenesenieDanovejPovinnosti }),
    ...auditEntitVerzie(k, vstup.rozpocet, riadky, vstup.povod),
  ])
  return { zakazkaId: z.id, verziaId: v.id, riadky }
}

/** Predvolené texty modulu novej zákazky zo Správy (poznámky, termín, platobné podmienky). */
export type PredvoleneTextyModulu = { poznamky: readonly string[]; termin: Termin; platby: readonly Platba[] }

/**
 * Šablóna novej zákazky zo Správy (Konfigurátory a Číselníky → Sekcie konfigurátorov). Šablóna z databázy má všetkých
 * 18 modulov (chýbajúci riadok nastavenia = nepredvybraný, prirážka z Nastavení); modul, ktorý v `moduly` nie je
 * (šablóna bez Správy – testy, evaluácie), je zapnutý s prirážkou z Nastavení a bez poznámok, termínu a splátok;
 * modul bez `sekcie` nemá sekcie.
 */
export type SablonaNovejZakazky = {
  /**
   * kód modulu → predvybraný (zapnutý) v novej zákazke, predvolená prirážka (null = z Nastavení) a predvolené texty (vynechané =
   * bez poznámok, termín dohodou, bez splátok)
   */
  moduly: Readonly<Record<string, { zapnuty: boolean; prirazka: Cislo | null; texty?: PredvoleneTextyModulu }>>
  /** kód modulu → názvy aktívnych šablón sekcií v poradí */
  sekcie: Readonly<Record<string, readonly string[]>>
  /**
   * Miestnosti, ktoré dostane nová prázdna zákazka (šablóny miestností s príznakom „v novej zákazke“, v poradí;
   * vynechané = žiadne). Kódy m1, m2 … a výšku (null = predvolená) doplní `prazdnyRozpocet`.
   */
  miestnosti?: readonly Omit<Miestnost, 'kod' | 'poradie' | 'vyska'>[]
}

/** Bez šablóny: všetky moduly zapnuté s prirážkou z Nastavení, bez sekcií a miestností (stav pred Správou). */
export const BEZ_SABLONY: SablonaNovejZakazky = { moduly: {}, sekcie: {} }

/**
 * Nastavenia konfigurátorov, aktívne šablóny sekcií a miestnosti „v novej zákazke“ (3 dotazy). Modul bez riadku
 * nastavenia je nepredvybraný (Koncept 3: nová prázdna zákazka začína s ničím vybraným), s prirážkou z Nastavení
 * a bez predvolených textov.
 */
export async function sablonaNovejZakazkyDb(tx: DbAleboTransakcia): Promise<SablonaNovejZakazky> {
  const nastaveniaModulov = await tx.select().from(nastavenieModulu)
  const sablony = await tx
    .select({ modulKod: sablonaSekcie.modulKod, nazov: sablonaSekcie.nazov })
    .from(sablonaSekcie)
    .where(eq(sablonaSekcie.aktivna, true))
    .orderBy(asc(sablonaSekcie.modulKod), asc(sablonaSekcie.poradie), sql`${sablonaSekcie.nazov} collate "sk-x-icu"`)
  const sekcie: Record<string, string[]> = {}
  for (const s of sablony) (sekcie[s.modulKod] ??= []).push(s.nazov)
  const bezRiadku = MODULY.filter((m) => !nastaveniaModulov.some((n) => n.modulKod === m.kod)).map((m) => [m.kod, { zapnuty: false, prirazka: null }] as const)
  const miestnosti = await tx
    .select()
    .from(sablonaMiestnosti)
    .where(and(eq(sablonaMiestnosti.aktivna, true), eq(sablonaMiestnosti.vNovejZakazke, true)))
    .orderBy(asc(sablonaMiestnosti.poradie), sql`${sablonaMiestnosti.nazov} collate "sk-x-icu"`, asc(sablonaMiestnosti.kod))
  return {
    moduly: Object.fromEntries([
      ...bezRiadku,
      ...nastaveniaModulov.map((n) => [
        n.modulKod,
        {
          zapnuty: n.predvoleneZapnuty,
          prirazka: n.predvolenaPrirazka === null ? null : kanonicke(n.predvolenaPrirazka),
          texty: {
            poznamky: [...n.predvolenePoznamky],
            termin: { ...n.predvolenyTermin },
            platby: n.predvolenePlatby.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost })),
          },
        },
      ]),
    ]),
    sekcie,
    miestnosti: miestnosti.map((m) => ({
      nazov: m.nazov.trim() || m.kod,
      dlzka: kanonickeN(m.dlzka),
      sirka: kanonickeN(m.sirka),
      dvere: m.dvere,
      okna: m.okna,
      znacky: [...m.znacky],
    })),
  }
}

/**
 * Šablóna pre plán sprievodcu: prirážky zo Správy áno, zapnutie modulov rozhoduje sprievodca podľa zadania
 * („Predvybraný v novej zákazke“ zo Správy sa naň nevzťahuje – `zakladPlanu`) a sekcie pridá plán zo vzoru; chýbajúce
 * sekcie šablóny sa doplnia až pri použití plánu.
 */
export function sablonaPreSprievodcu(s: SablonaNovejZakazky): SablonaNovejZakazky {
  return {
    moduly: Object.fromEntries(Object.entries(s.moduly).map(([kod, m]) => [kod, { ...m, zapnuty: true }])),
    sekcie: {},
    miestnosti: s.miestnosti,
  }
}

/**
 * Prázdny rozpočet: 18 modulov podľa katalógu modulov, DPH z Nastavení; zapnutie, prirážka a predvolené poznámky,
 * termín a splátky modulu zo šablóny (Správa → Konfigurátory, prirážka `null` = z Nastavení), sekcie zo šablóny
 * sekcií, bez položiek a bez volieb konfigurátorov; miestnosti „v novej zákazke“ zo šablóny miestností (kódy m1, m2 …).
 */
export function prazdnyRozpocet(
  predvolene: { sadzbaDph: string; prirazka: string; vypocetMiestnosti?: VypocetMiestnosti },
  sablona: SablonaNovejZakazky = BEZ_SABLONY,
): Rozpocet {
  return {
    sadzbaDph: kanonicke(predvolene.sadzbaDph),
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti: (sablona.miestnosti ?? []).map((m, i) => ({
      kod: `m${i + 1}`,
      nazov: m.nazov,
      poradie: i + 1,
      dlzka: m.dlzka,
      sirka: m.sirka,
      vyska: null,
      dvere: m.dvere,
      okna: m.okna,
      znacky: [...m.znacky],
    })),
    vypocetMiestnosti: vypocetZJson(predvolene.vypocetMiestnosti),
    moduly: MODULY.map((m) => {
      const nastavenie = sablona.moduly[m.kod]
      return {
        kod: m.kod,
        poradie: m.cislo,
        nazov: m.nazov,
        skupina: m.skupina,
        zapnuty: nastavenie?.zapnuty ?? true,
        prirazka: kanonicke(nastavenie?.prirazka ?? predvolene.prirazka),
        sekcie: (sablona.sekcie[m.kod] ?? []).map((nazov, i) => ({ id: `${m.kod}-s${i + 1}`, nazov, poradie: i + 1 })),
        polozky: [],
        poznamky: [...(nastavenie?.texty?.poznamky ?? [])],
        termin: { ...(nastavenie?.texty?.termin ?? { rezim: 'dohoda', od: null, do: null, text: '' }) },
        platby: (nastavenie?.texty?.platby ?? []).map((p) => ({ ...p })),
        konfig: null,
      }
    }),
  }
}

export async function predvoleneZNastaveni(
  tx: DbAleboTransakcia,
): Promise<{ sadzbaDph: string; prirazka: string; vypocetMiestnosti: VypocetMiestnosti }> {
  const [n] = await tx
    .select({ sadzbaDph: nastavenia.predvolenaSadzbaDph, prirazka: nastavenia.predvolenaPrirazka, vypocet: nastavenia.vypocetMiestnosti })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  return n
    ? { sadzbaDph: n.sadzbaDph, prirazka: n.prirazka, vypocetMiestnosti: vypocetZJson(n.vypocet) }
    : { sadzbaDph: '0.23', prirazka: '0.2', vypocetMiestnosti: vypocetZJson(null) }
}

/**
 * Prázdna zákazka podľa Správy: moduly zapnuté a s prirážkou podľa nastavení konfigurátorov, sekcie zo šablóny
 * (konfigurátor tak nie je prázdny). `sablona` = vlastná šablóna (sprievodca), `null` = bez šablóny (všetko zapnuté,
 * prirážka z Nastavení, bez sekcií); vynechaná = zo Správy v databáze.
 */
export async function zalozPrazdnuZakazkuDb(
  tx: DbAleboTransakcia,
  udaje: UdajeZakazky,
  ktoId: string | null,
  sablona?: SablonaNovejZakazky | null,
): Promise<ZalozenaZakazka> {
  const sablonaZakazky = sablona === undefined ? await sablonaNovejZakazkyDb(tx) : (sablona ?? BEZ_SABLONY)
  const rozpocet = prazdnyRozpocet(await predvoleneZNastaveni(tx), sablonaZakazky)
  return zalozZakazkuSRozpoctom(tx, { udaje, rozpocet, ktoId, zdroj: 'rucne', operacia: 'zakazka.zaloz' })
}

/** Zákazka z výsledku importéra Excelu (problémy importu vráti volajúci na náhľad). */
export async function zalozZakazkuZImportuDb(
  tx: DbAleboTransakcia,
  vysledok: Pick<VysledokImportu, 'rozpocet' | 'zdroj'>,
  udaje: UdajeZakazky,
  ktoId: string | null,
  nazovSuboru?: string,
): Promise<ZalozenaZakazka> {
  return zalozZakazkuSRozpoctom(tx, {
    udaje,
    rozpocet: vysledok.rozpocet,
    ktoId,
    zdroj: 'import',
    operacia: 'zakazka.import',
    povod: vysledok.zdroj,
    poznamkaAuditu: nazovSuboru ? { subor: nazovSuboru } : undefined,
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Kópia verzie (nová verzia, zákazka zo vzoru)
// ---------------------------------------------------------------------------------------------------------------

const SLEDOVANIE = new Set(['verziaRiadku', 'vytvorene', 'zmenene'])

/**
 * Hlboká kópia riadkov verzie do inej (prázdnej) verzie: miestnosti, moduly, sekcie, položky, výmery.
 * Nové id, zachované väzby (sekcia ↔ položka, výmera ↔ miestnosť, odkaz na katalóg), `kluc` sekcií a položiek,
 * `konfig_kluc` generovaných riadkov, voľby konfigurátora (`definicia_id`, `volby`) a kódy miestností – voľby na
 * miestnosti odkazujú kódom, preto sa nič nepremapúva. Konštanty výpočtu plôch prenesie volajúci (`vlozVerziu`).
 */
export async function kopirujRiadkyVerzie(
  tx: DbAleboTransakcia,
  zdrojId: string,
  cielId: string,
  ktoId: string | null,
): Promise<{ poloziek: number }> {
  const riadky = (await nacitajRiadkyVerzii(tx, [zdrojId])).get(zdrojId)
  if (!riadky) return { poloziek: 0 }
  const nove = new Map<string, string>()
  const noveId = (stare: string) => {
    const id = crypto.randomUUID()
    nove.set(stare, id)
    return id
  }
  // kópia začína s verziou riadku 1 a novým časom vzniku a zmeny
  const bez = <T extends { verziaRiadku: number; vytvorene: Date; zmenene: Date }>(r: T) =>
    Object.fromEntries(Object.entries(r).filter(([k]) => !SLEDOVANIE.has(k))) as Omit<T, 'verziaRiadku' | 'vytvorene' | 'zmenene'>
  await vlozRiadky(tx, {
    miestnosti: riadky.miestnosti.map((m) => ({ ...bez(m), id: noveId(m.id), verziaId: cielId, zmenilId: ktoId })),
    moduly: riadky.moduly.map((m) => ({ ...bez(m), id: noveId(m.id), verziaId: cielId, zmenilId: ktoId })),
    sekcie: riadky.sekcie.map((s) => ({ ...bez(s), id: noveId(s.id), modulId: nove.get(s.modulId) as string, zmenilId: ktoId })),
    polozky: riadky.polozky.map((p) => ({
      ...bez(p),
      id: noveId(p.id),
      modulId: nove.get(p.modulId) as string,
      sekciaId: nove.get(p.sekciaId) as string,
      zmenilId: ktoId,
    })),
    vymery: riadky.vymery.map((v) => ({
      ...bez(v),
      id: noveId(v.id),
      verziaId: cielId,
      miestnostId: v.miestnostId ? (nove.get(v.miestnostId) ?? null) : null,
      zmenilId: ktoId,
    })),
  })
  return { poloziek: riadky.polozky.length }
}

/** Najnovšia verzia zákazky (najvyššie číslo). */
export async function poslednaVerzia(tx: DbAleboTransakcia, zakazkaId: string): Promise<VerziaRozpoctuRiadok | null> {
  const [v] = await tx
    .select()
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.zakazkaId, zakazkaId))
    .orderBy(desc(verziaRozpoctu.cislo))
    .limit(1)
  return v ?? null
}

/** Nová verzia zákazky ako hlboká kópia poslednej (číslo + 1, `zdrojova_verzia_id`, rozpracovaná). */
export async function novaVerziaDb(tx: DbAleboTransakcia, zakazkaId: string, ktoId: string | null): Promise<VerziaRozpoctuRiadok> {
  // zámok zákazky: dve súbežné „nová verzia“ nedostanú rovnaké číslo
  const [z] = await tx.select().from(zakazka).where(eq(zakazka.id, zakazkaId)).for('update')
  if (!z) throw new ChybaDat('neexistuje', 'Zákazka neexistuje.')
  if (z.archivovanaKedy) throw new ChybaDat('neplatne', 'Zákazka je archivovaná.')
  const zdroj = await poslednaVerzia(tx, zakazkaId)
  if (!zdroj) throw new ChybaDat('neexistuje', 'Zákazka nemá žiadnu verziu.')
  const v = await vlozVerziu(tx, {
    zakazkaId,
    cislo: zdroj.cislo + 1,
    rozpocet: { sadzbaDph: zdroj.sadzbaDph, prenesenieDanovejPovinnosti: zdroj.prenesenieDanovejPovinnosti, vypocetMiestnosti: zdroj.vypocetMiestnosti },
    ktoId,
    zdrojovaVerziaId: zdroj.id,
    poznamka: zdroj.poznamka,
  })
  await kopirujRiadkyVerzie(tx, zdroj.id, v.id, ktoId)
  const k: KontextAuditu = { ktoId, zakazkaId, verziaId: v.id, zdroj: 'rucne', operacia: 'verzia.nova' }
  await zapisAudit(tx, [zaznam(k, 'verzia', v.id, { cislo: v.cislo, zdrojovaVerziaId: zdroj.id, zdrojoveCislo: zdroj.cislo })])
  return v
}

/** Zákazka zo vzoru: kópia poslednej verzie vzorovej zákazky ako verzia 1 novej zákazky. */
export async function zalozZakazkuZoVzoruDb(tx: DbAleboTransakcia, udaje: UdajeZakazky, ktoId: string | null): Promise<ZalozenaZakazka> {
  const zdroj = await poslednaVerzia(tx, VZOR_ZAKAZKA_ID)
  if (!zdroj) throw new ChybaDat('neexistuje', 'Vzorová zákazka v databáze nie je (pri nasadení ju založí db:seed).')
  const z = await vlozZakazku(tx, udaje, ktoId)
  const v = await vlozVerziu(tx, {
    zakazkaId: z.id,
    cislo: 1,
    rozpocet: { sadzbaDph: zdroj.sadzbaDph, prenesenieDanovejPovinnosti: zdroj.prenesenieDanovejPovinnosti, vypocetMiestnosti: zdroj.vypocetMiestnosti },
    ktoId,
  })
  await kopirujRiadkyVerzie(tx, zdroj.id, v.id, ktoId)
  await doplnVykresy(tx, z.id, ktoId)
  const k: KontextAuditu = { ktoId, zakazkaId: z.id, verziaId: v.id, zdroj: 'rucne', operacia: 'zakazka.zoVzoru' }
  await zapisAudit(tx, [
    zaznam(k, 'zakazka', z.id, { nazov: z.nazov, stav: z.stav, vzorZakazkaId: VZOR_ZAKAZKA_ID, vzorVerziaId: zdroj.id }),
    zaznam(k, 'zakazka_klient', z.id, null),
    zaznam(k, 'verzia', v.id, { cislo: 1, zdrojovaZakazkaId: VZOR_ZAKAZKA_ID, zdrojovaVerziaId: zdroj.id }),
  ])
  return { zakazkaId: z.id, verziaId: v.id, riadky: null }
}

// ---------------------------------------------------------------------------------------------------------------
// Úprava, archivácia, odoslanie
// ---------------------------------------------------------------------------------------------------------------

export type ZmenyZakazky = {
  nazov?: string
  stav?: StavZakazky
  zodpovednyId?: string | null
  aiPovolene?: boolean
  /** firma, ktorá ponuku vystavuje (týka sa neodoslaných verzií – odoslaná má firmu v snímke) */
  firmaId?: string
  klient?: Partial<UdajeKlienta>
}

/**
 * Úprava údajov zákazky a klienta. S `ocakavanaVerzia` (verzia riadku zákazky, ktorú používateľ videl) kontroluje
 * súbežnú úpravu. Audit: zmeny polí zákazky so starou a novou hodnotou (firma ako id a názov), pri klientovi iba názov
 * poľa. Zmena IČ DPH klienta zruší uložený výsledok VIES, ak neprišiel výsledok pre nové číslo. Zmena firmy dá zákazke
 * číslo z radu novej firmy (trigger `pridel_cislo`, kolo k10 – pri návrate k firme to isté číslo ako predtým); nové
 * číslo ide do auditu ako pole `cislo`.
 */
export async function upravZakazkuDb(
  tx: DbAleboTransakcia,
  zakazkaId: string,
  zmeny: ZmenyZakazky,
  ktoId: string | null,
  ocakavanaVerzia?: number,
): Promise<{ zakazka: ZakazkaRiadok; klient: ZakazkaKlientRiadok }> {
  const [z] = await tx.select().from(zakazka).where(eq(zakazka.id, zakazkaId)).for('update')
  if (!z) throw new ChybaDat('neexistuje', 'Zákazka neexistuje.')
  if (ocakavanaVerzia !== undefined && z.verziaRiadku !== ocakavanaVerzia) {
    throw new ChybaDat('konflikt', 'Zákazku medzitým zmenil niekto iný. Načítajte ju znova.', { konflikt: 'subezna' })
  }
  const k: KontextAuditu = { ktoId, zakazkaId, verziaId: null, zdroj: 'rucne', operacia: 'zakazka.uprav' }
  const zaznamy: ZaznamAuditu[] = []
  const nove: Partial<ZakazkaRiadok> = {}
  if (zmeny.nazov !== undefined) {
    const nazov = zmeny.nazov.trim()
    if (!nazov) throw new ChybaDat('neplatne', 'Zadajte názov zákazky.')
    if (nazov !== z.nazov) nove.nazov = nazov
  }
  if (zmeny.stav !== undefined && zmeny.stav !== z.stav) nove.stav = zmeny.stav
  if (zmeny.zodpovednyId !== undefined && zmeny.zodpovednyId !== z.zodpovednyId) nove.zodpovednyId = zmeny.zodpovednyId
  if (zmeny.aiPovolene !== undefined && zmeny.aiPovolene !== z.aiPovolene) nove.aiPovolene = zmeny.aiPovolene
  for (const [pole, hodnota] of Object.entries(nove)) {
    zaznamy.push({ ...zaznam(k, 'zakazka', zakazkaId, hodnota, pole), staraHodnota: hodnotaAuditu(z[pole as keyof ZakazkaRiadok]) })
  }
  if (zmeny.firmaId !== undefined && zmeny.firmaId !== z.firmaId) {
    const nova = await overFirmuZakazkyDb(tx, zmeny.firmaId, z.firmaId)
    const [stara] = await tx.select({ id: firma.id, nazov: firma.nazov }).from(firma).where(eq(firma.id, z.firmaId))
    nove.firmaId = nova.id
    zaznamy.push({ ...zaznam(k, 'zakazka', zakazkaId, { id: nova.id, nazov: nova.nazov }, 'firmaId'), staraHodnota: hodnotaAuditu(stara ?? { id: z.firmaId }) })
  }
  let upravena = z
  if (Object.keys(nove).length > 0) {
    const [u] = await tx.update(zakazka).set({ ...nove, zmenilId: ktoId }).where(eq(zakazka.id, zakazkaId)).returning()
    upravena = u as ZakazkaRiadok
    // číslo zákazky z radu novej firmy (trigger) – do Histórie zmien
    if (upravena.cislo !== z.cislo) zaznamy.push({ ...zaznam(k, 'zakazka', zakazkaId, upravena.cislo, 'cislo'), staraHodnota: z.cislo })
  }

  const [povodnyKlient] = await tx.select().from(zakazkaKlient).where(eq(zakazkaKlient.zakazkaId, zakazkaId))
  let klient = povodnyKlient
  if (zmeny.klient) {
    const noveKlienta: Partial<UdajeKlienta> = {}
    for (const pole of POLIA_KLIENTA) {
      const h = zmeny.klient[pole]
      if (h !== undefined && h.trim() !== (povodnyKlient?.[pole] ?? '')) noveKlienta[pole] = h.trim()
    }
    const icDph = noveKlienta.icDph ?? povodnyKlient?.icDph ?? ''
    const poslane = viesPreIcDph(zmeny.klient.vies, icDph)
    const vies = poslane !== undefined ? poslane : viesPreIcDph(povodnyKlient?.vies ?? null, icDph)
    if (!rovnakeVies(vies, povodnyKlient?.vies ?? null)) noveKlienta.vies = vies
    if (Object.keys(noveKlienta).length > 0) {
      const [u] = await tx
        .insert(zakazkaKlient)
        .values({ zakazkaId, ...noveKlienta, zmenilId: ktoId })
        .onConflictDoUpdate({ target: zakazkaKlient.zakazkaId, set: { ...noveKlienta, zmenilId: ktoId } })
        .returning()
      klient = u
      // osobné údaje do auditu nejdú – iba ktoré pole sa zmenilo
      for (const pole of Object.keys(noveKlienta)) zaznamy.push(zaznam(k, 'zakazka_klient', zakazkaId, null, pole))
    }
  }
  await zapisAudit(tx, zaznamy)
  return { zakazka: upravena, klient: klient as ZakazkaKlientRiadok }
}

export async function archivujZakazkuDb(tx: DbAleboTransakcia, zakazkaId: string, ktoId: string | null, archivovat = true): Promise<void> {
  const [z] = await tx.select().from(zakazka).where(eq(zakazka.id, zakazkaId)).for('update')
  if (!z) throw new ChybaDat('neexistuje', 'Zákazka neexistuje.')
  if (Boolean(z.archivovanaKedy) === archivovat) return
  const kedy = archivovat ? new Date() : null
  await tx
    .update(zakazka)
    .set({ archivovanaKedy: kedy, archivovalId: archivovat ? ktoId : null, zmenilId: ktoId })
    .where(eq(zakazka.id, zakazkaId))
  const k: KontextAuditu = {
    ktoId,
    zakazkaId,
    verziaId: null,
    zdroj: 'rucne',
    operacia: archivovat ? 'zakazka.archivuj' : 'zakazka.obnov',
  }
  await zapisAudit(tx, [
    { ...zaznam(k, 'zakazka', zakazkaId, kedy?.toISOString() ?? null, 'archivovanaKedy'), staraHodnota: z.archivovanaKedy?.toISOString() ?? null },
  ])
}

/**
 * Odoslanie verzie = uzamknutie (kto, kedy) a pridelenie čísla ponuky `<číslo zákazky>/<číslo verzie>` (uložené, aby
 * sa vydaná ponuka už nikdy neprečíslovala; dovtedy sa odvodzuje). V tom istom zápise sa uloží snímka hlavičky
 * a textov ponuky a logo (`snimka-ponuky.ts`) – PDF a náhľad odoslanej verzie sa potom kreslia z nej. Uzamknutú
 * verziu triggery v DB nedovolia meniť (RZ001). Zákazka v stave Rozpracované prejde do stavu Odoslané.
 */
export async function odosliVerziuDb(tx: DbAleboTransakcia, verziaId: string, ktoId: string | null): Promise<VerziaRozpoctuRiadok> {
  const [v] = await tx.select().from(verziaRozpoctu).where(eq(verziaRozpoctu.id, verziaId)).for('update')
  if (!v) throw new ChybaDat('neexistuje', 'Verzia rozpočtu neexistuje.')
  if (v.uzamknutaKedy) throw new ChybaDat('zamknute', 'Verzia je už odoslaná (uzamknutá).')
  const [z] = await tx.select().from(zakazka).where(eq(zakazka.id, v.zakazkaId)).for('update')
  const kedy = new Date()
  const cisloPonuky = v.cisloPonuky ?? (z ? cisloPonukyZakazky(z.cislo, v.cislo) : null)
  // osobné údaje klienta zo snímky do auditu nejdú (ako pri úprave klienta) – snímka je súčasť odoslania
  const { snimka, logoId } = await vytvorSnimkuPonukyDb(tx, v.zakazkaId)
  const [u] = await tx
    .update(verziaRozpoctu)
    .set({ stav: 'odoslana', uzamknutaKedy: kedy, uzamkolId: ktoId, zmenilId: ktoId, cisloPonuky, snimkaPonuky: snimka, snimkaLogoId: logoId })
    .where(eq(verziaRozpoctu.id, verziaId))
    .returning()
  const k: KontextAuditu = { ktoId, zakazkaId: v.zakazkaId, verziaId, zdroj: 'rucne', operacia: 'verzia.odosli' }
  const zaznamy: ZaznamAuditu[] = [
    { ...zaznam(k, 'verzia', verziaId, 'odoslana', 'stav'), staraHodnota: v.stav },
    { ...zaznam(k, 'verzia', verziaId, kedy.toISOString(), 'uzamknutaKedy'), staraHodnota: null },
    ...(cisloPonuky !== v.cisloPonuky ? [{ ...zaznam(k, 'verzia', verziaId, cisloPonuky, 'cisloPonuky'), staraHodnota: v.cisloPonuky }] : []),
  ]
  if (z?.stav === 'rozpracovane') {
    await tx.update(zakazka).set({ stav: 'odoslane', zmenilId: ktoId }).where(eq(zakazka.id, v.zakazkaId))
    zaznamy.push({ ...zaznam({ ...k, verziaId: null }, 'zakazka', v.zakazkaId, 'odoslane', 'stav'), staraHodnota: 'rozpracovane' })
  }
  await zapisAudit(tx, zaznamy)
  return u as VerziaRozpoctuRiadok
}

// ---------------------------------------------------------------------------------------------------------------
// Zoznamy
// ---------------------------------------------------------------------------------------------------------------

/** Posledná zmena zákazky: najnovší záznam AuditLogu alebo zmena riadku zákazky (čo je neskôr). */
export async function posledneZmeny(
  tx: DbAleboTransakcia,
  zakazkaIds: readonly string[],
): Promise<Map<string, { kedy: Date; ktoId: string | null; ktoMeno: string | null }>> {
  const mapa = new Map<string, { kedy: Date; ktoId: string | null; ktoMeno: string | null }>()
  if (zakazkaIds.length === 0) return mapa
  const riadky = await tx.execute<{ zakazka_id: string; kedy: Date | string; kto_id: string | null; meno: string | null }>(sql`
    select distinct on (a.zakazka_id) a.zakazka_id, a.kedy, a.kto_id, u.meno
    from ${auditLog} a left join ${pouzivatel} u on u.id = a.kto_id
    where a.zakazka_id in (${sql.join(
      zakazkaIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    order by a.zakazka_id, a.kedy desc, a.id desc`)
  for (const r of riadky.rows) mapa.set(r.zakazka_id, { kedy: new Date(r.kedy), ktoId: r.kto_id, ktoMeno: r.meno })
  return mapa
}

/**
 * Aktívne (nearchivované) zákazky s klientom, poslednou verziou a poslednou zmenou; najnovšie zmenené prvé.
 * S `archivovane` naopak iba archivované (Prehľad zákaziek – obnovenie).
 */
export async function aktivneZakazky(tx: DbAleboTransakcia, { archivovane = false }: { archivovane?: boolean } = {}): Promise<
  {
    zakazka: ZakazkaRiadok
    klient: ZakazkaKlientRiadok | null
    verzia: VerziaRozpoctuRiadok | null
    pocetVerzii: number
    zmena: { kedy: Date; ktoId: string | null; ktoMeno: string | null }
  }[]
> {
  const zakazky = await tx
    .select()
    .from(zakazka)
    .where(archivovane ? isNotNull(zakazka.archivovanaKedy) : isNull(zakazka.archivovanaKedy))
  if (zakazky.length === 0) return []
  const ids = zakazky.map((z) => z.id)
  const klienti = await tx.select().from(zakazkaKlient).where(inArray(zakazkaKlient.zakazkaId, ids))
  const cisla = await tx
    .select({ zakazkaId: verziaRozpoctu.zakazkaId, cislo: max(verziaRozpoctu.cislo), pocet: sql<number>`count(*)::int` })
    .from(verziaRozpoctu)
    .where(inArray(verziaRozpoctu.zakazkaId, ids))
    .groupBy(verziaRozpoctu.zakazkaId)
  const zmeny = await posledneZmeny(tx, ids)
  const menaZakaziek = await tx
    .select({ id: zakazka.id, meno: pouzivatel.name })
    .from(zakazka)
    .leftJoin(pouzivatel, eq(pouzivatel.id, zakazka.zmenilId))
    .where(inArray(zakazka.id, ids))
  const verzie = cisla.length
    ? await tx
        .select()
        .from(verziaRozpoctu)
        .where(
          sql`(${verziaRozpoctu.zakazkaId}, ${verziaRozpoctu.cislo}) in (${sql.join(
            cisla.map((c) => sql`(${c.zakazkaId}::uuid, ${c.cislo})`),
            sql`, `,
          )})`,
        )
    : []
  const klientPodla = new Map(klienti.map((k) => [k.zakazkaId, k]))
  const verziaPodla = new Map(verzie.map((v) => [v.zakazkaId, v]))
  const pocetPodla = new Map(cisla.map((c) => [c.zakazkaId, c.pocet]))
  const menoPodla = new Map(menaZakaziek.map((m) => [m.id, m.meno]))
  return zakazky
    .map((z) => {
      const audit = zmeny.get(z.id)
      const zmena =
        audit && audit.kedy >= z.zmenene
          ? audit
          : { kedy: z.zmenene, ktoId: z.zmenilId, ktoMeno: menoPodla.get(z.id) ?? null }
      return {
        zakazka: z,
        klient: klientPodla.get(z.id) ?? null,
        verzia: verziaPodla.get(z.id) ?? null,
        pocetVerzii: pocetPodla.get(z.id) ?? 0,
        zmena,
      }
    })
    .sort((a, b) => b.zmena.kedy.getTime() - a.zmena.kedy.getTime())
}

export async function verzieZakazky(tx: DbAleboTransakcia, zakazkaId: string) {
  const vytvoril = sql<string | null>`(select meno from pouzivatel where id = ${verziaRozpoctu.vytvorilId})`
  const uzamkol = sql<string | null>`(select meno from pouzivatel where id = ${verziaRozpoctu.uzamkolId})`
  return tx
    .select({ verzia: verziaRozpoctu, vytvorilMeno: vytvoril, uzamkolMeno: uzamkol })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.zakazkaId, zakazkaId))
    .orderBy(desc(verziaRozpoctu.cislo))
}

/** Verzia patrí zákazke? (pri aktivovaní z cookie / URL) */
export async function verziaZakazky(tx: DbAleboTransakcia, zakazkaId: string, verziaId: string): Promise<VerziaRozpoctuRiadok | null> {
  const [v] = await tx
    .select()
    .from(verziaRozpoctu)
    .where(and(eq(verziaRozpoctu.id, verziaId), eq(verziaRozpoctu.zakazkaId, zakazkaId)))
  return v ?? null
}

/** Pre testy a seed: id všetkých sekcií a položiek verzie (počty). */
export async function pocetRiadkovVerzie(tx: DbAleboTransakcia, verziaId: string) {
  const [r] = await tx.execute<{ moduly: number; sekcie: number; polozky: number; vymery: number }>(sql`
    select
      (select count(*)::int from ${modul} where verzia_id = ${verziaId}) as moduly,
      (select count(*)::int from ${sekcia} s join ${modul} m on m.id = s.modul_id where m.verzia_id = ${verziaId}) as sekcie,
      (select count(*)::int from ${polozka} p join ${modul} m on m.id = p.modul_id where m.verzia_id = ${verziaId}) as polozky,
      (select count(*)::int from ${vymera} where verzia_id = ${verziaId}) as vymery`).then((x) => x.rows)
  return r as { moduly: number; sekcie: number; polozky: number; vymery: number }
}
