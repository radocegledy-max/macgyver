/**
 * Definícia dynamického konfigurátora v Správe (docs/KONFIGURATOR-DYNAMICKY.md §7): načítanie pre editor (záložka
 * „Dlaždice a voľby“), uloženie s overením, zamykaním a revíziami (copy-on-write, §7.2) a „Uložiť do Správy“ zo
 * zákazky (§7.4). Bez kontroly oprávnení – volá ich lib/sprava/akcie-definicie.ts (iba Admin).
 *
 * Revízie: aktívnu revíziu (`nastavenie_modulu.definicia_id`), ktorú nepoužíva žiadny modul zákazky, uloženie upraví
 * na mieste; použitú nemení (trigger `strazit_pouzitu` by to aj tak nedovolil) – vznikne revízia + 1 a ukazovateľ sa
 * presunie. Zákazky ostávajú na svojej revízii (rozhodnutie 5). Riadok revízie sa pred kontrolou použitia zamkne
 * (`FOR UPDATE`) – modul zákazky, ktorý by ju práve pripínal, počká (kontrola cudzieho kľúča berie `KEY SHARE`).
 *
 * Audit: entita `konfigurator_definicia`, `entita_id` = id revízie, `pole` = časť (`texty`, `poradie`, `krok:<id>`,
 * `dlazdica:<id>`, `rychlyStart:<id>`) s hodnotami tej časti; nová revízia navyše `pole = null` s `{ modulKod, revizia,
 * zdrojovaRevizia }` a presun ukazovateľa ako `nastavenie_modulu.definiciaId`.
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { dnesnyDatum, predajCennika, rovnakaCena } from '@/lib/cennik'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, mernaJednotka, modul, nastavenieModulu, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import type { Cislo, VypocetMiestnosti } from '@/lib/kalkulacia'
import { cenaPodlaVolby, nakupZPredaja, pasmoPravidla, zdrojeDefinicie } from '@/lib/kalkulacia/konfigurator'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  Id,
  ParameterCeny,
  ParameterSVolbami,
  SablonaMiestnosti,
  SnimkaCeny,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaPriplatku,
  VolbaVysky,
} from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaSchema, katalogyDefinicie, mjDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { MODULY } from '@/lib/moduly'
import { RE_KLUC_POLOZKY } from '@/lib/operacie'
import { chybaEditora, textChyby } from '@/lib/sprava/definicia/chyby'
import { polozkyZhod } from '@/lib/sprava/definicia/k17'
import { nahladNazvu, nazovPolozkySucasti, nazovPolozkyVolby } from '@/lib/sprava/definicia/sablona'
import {
  dlazdicaKariet,
  idZNazvu,
  miestoDlazdice,
  nahradDlazdicu,
  nahradParameter,
  novaDlazdica,
  pridajDlazdicu,
  pridajVolbu,
  nastavPolozkuVariantu,
  novaSucastVeci,
  riadkyVariantu,
  ulozPravidloDoDefinicie,
  ulozSpotrebuDoDefinicie,
  vsetkyDlazdice,
  type MiestoDlazdice,
  premenujSekciu,
} from '@/lib/sprava/definicia/upravy'
import type { ZdrojDefinicieSpravy } from '@/lib/sprava/definicia/zdroje'
import type { Zmenene } from '@/lib/sprava/typy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, sablonaMiestnostiDb } from '../jadro/definicie'
import { nacitajVerziuVTransakcii } from '../jadro/riadky'
import { ChybaDat, vypocetZNastaveni } from '../jadro/zakazky'
import { predajSVlastnouPrirazkouDb, vlozCenuDb, zalozPolozkuCennikaDb, type KontextZapisu, type ZaznamCeny } from './cennik'
import { zoznamMernychJednotiekDb, zoznamSablonSekciiDb } from './ciselniky'
import { kanon, menaPouzivatelov, overVerziu, prirazkyModulov, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

// ---------------------------------------------------------------------------------------------------------------
// Typy
// ---------------------------------------------------------------------------------------------------------------

/** Položka cenníka, na ktorú definícia odkazuje: názov, MJ, sekcia a cena na čítanie (predaj pri prirážke konfigurátora). */
export type PolozkaDefinicieSpravy = {
  id: Uuid
  nazov: string
  mj: string
  sekcia: string
  /** konfigurátor položky v cenníku (odkaz „Upraviť v cenníku“ vedie do jeho cenníka); null = všeobecná */
  modulKod: string | null
  aktivna: boolean
  /** efektívny nákup / MJ (cenník × (1 − rabat) pri cenníkovej cene) */
  nakupMj: Cislo | null
  /** predaj / MJ pri predvolenej prirážke konfigurátora */
  predajMj: Cislo | null
  platnostOd: string | null
  /** cena je príklad zo seedu („príklad – overte“) */
  priklad: boolean
  /** druhý riadok karty výrobku (výrobca, dekor, rozmer – docs/KONFIGURATOR-PODLAHA.md §6.2 bod 13); chýba = nič */
  udaje?: { vyrobca?: string; popis?: string; rozmer?: string }
  /** obrázok položky (`/api/cennik/obrazok/<id>`); chýba = bez obrázka */
  obrazok?: string | null
}

/** Údaje editora definície (záložka „Dlaždice a voľby“). */
export type DataDefinicieSpravy = {
  modulKod: string
  /** aktívna revízia; null = konfigurátor bez definície (skladá sa z cenníka) */
  definicia: DefiniciaKonfiguratora | null
  definiciaId: Uuid | null
  revizia: number | null
  /** posledná zmena aktívnej revízie */
  zmenene: Zmenene | null
  /** verzia riadku nastavenia konfigurátora (súbežná úprava); null = riadok ešte nie je */
  verziaRiadku: number | null
  /** počet zákaziek, ktoré aktívnu revíziu používajú (zmena vytvorí novú revíziu) */
  pouziva: number
  polozky: Record<Uuid, PolozkaDefinicieSpravy>
  /** snímka cien položiek (pre náhľady cez engine – rovnaká ako v zákazke) */
  ceny: Record<Uuid, SnimkaCeny>
  jednotky: { znacka: string; nazov: string; aktivna: boolean }[]
  /** sekcie konfigurátora (šablóna) – predvolená sekcia kroku a dlaždice */
  sekcie: string[]
  /** šablóna miestností (značky; náhľad rýchlych štartov nad miestnosťami s rozmermi) */
  sablonaMiestnosti: SablonaMiestnosti[]
  vypocet: VypocetMiestnosti
  /** predvolená prirážka konfigurátora (podiel) */
  prirazka: Cislo
  /**
   * zdroje materiálu k práci (docs/KONFIGURATOR-MATERIAL.md §7): aktívne definície iných konfigurátorov, z ktorých
   * prác smie tento počítať – výber práce, jej voľby a súčasti, náhľad vety; prázdne = „Materiál k práci“ sa neponúka
   * (z tohto konfigurátora už počíta iný alebo zdroj nemá dlaždice)
   */
  zdroje: ZdrojDefinicieSpravy[]
  /**
   * aktívne definície všetkých ostatných konfigurátorov (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6 bod 6) – odporúčanie
   * „Iba keď v inom konfigurátore“ (výber konfigurátora a podmienka nad jeho dlaždicami) a overenie definície v editore
   * rovnako ako na serveri (`overDefiniciu(…, { zdroje })`); bez obmedzenia hĺbky
   */
  ine: ZdrojDefinicieSpravy[]
}

export type VysledokUlozeniaDefinicie = {
  definiciaId: Uuid
  revizia: number
  /** vznikla nová revízia (pôvodnú používala zákazka, pri doplnení k25 aj staršia revízia – `zachovatStarsiuReviziu`) */
  novaRevizia: boolean
  /** počet zmenených častí (0 = nič sa nezmenilo) */
  zmeny: number
  verziaRiadku: number
  zmenene: Zmenene
  definicia: DefiniciaKonfiguratora
  /** archivované položky cenníka (uloží sa, ale upozorní) */
  varovania: string[]
}

export type VysledokUlozeniaDoSpravy = {
  definiciaId: Uuid | null
  revizia: number | null
  /** položka cenníka, do ktorej išla cena (nová alebo existujúca) */
  katalogPolozkaId: Uuid | null
  novaPolozka: boolean
  /** nový záznam ceny (null = cena bola rovnaká) */
  cenaId: string | null
  sprava: string
}

// ---------------------------------------------------------------------------------------------------------------
// Čítanie
// ---------------------------------------------------------------------------------------------------------------

/**
 * Položky cenníka definície s cenou na čítanie (predaj pri prirážke konfigurátora; pri definícii s predajom z cenníka
 * položka s vlastnou prirážkou jej predaj – docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.3) a snímkou pre engine.
 */
export async function polozkyDefinicieDb(
  tx: DbAleboTransakcia,
  ids: readonly string[],
  prirazka: Cislo,
  predajZCennika = false,
): Promise<{ polozky: Record<Uuid, PolozkaDefinicieSpravy>; ceny: Record<Uuid, SnimkaCeny> }> {
  const jedinecne = [...new Set(ids)]
  if (jedinecne.length === 0) return { polozky: {}, ceny: {} }
  const { ceny, polozky: zaklad } = await cenyKatalogovDb(tx, jedinecne)
  const doplnky = await tx.select({ id: katalogPolozka.id, sekcia: katalogPolozka.sekcia, modulKod: katalogPolozka.modulKod }).from(katalogPolozka).where(inArray(katalogPolozka.id, jedinecne))
  const polozky: Record<Uuid, PolozkaDefinicieSpravy> = {}
  for (const x of doplnky) {
    const z = zaklad[x.id]
    const c = ceny[x.id]
    if (!z || !c) continue
    const predaj = predajCennika({ nakupMj: c.nakupMj, cennikovaCena: c.cennikovaCena, rabat: c.rabat }, prirazka)
    polozky[x.id] = {
      id: x.id,
      nazov: z.nazov,
      mj: z.mj,
      sekcia: x.sekcia,
      modulKod: x.modulKod,
      aktivna: z.aktivna,
      nakupMj: predaj.nakupMj,
      predajMj: predajZCennika && c.predaj !== undefined ? c.predaj : predaj.predajMj,
      platnostOd: c.platnostOd,
      priklad: c.priklad,
      ...(z.udaje ? { udaje: z.udaje } : {}),
      ...(z.obrazok ? { obrazok: z.obrazok } : {}),
    }
  }
  return { polozky, ceny }
}

/** Prirážka konfigurátora (predvolená zo Správy, inak spoločná). */
async function prirazkaModuluDb(tx: DbAleboTransakcia, kod: string): Promise<Cislo> {
  const p = await prirazkyModulov(tx)
  return p.moduly.get(kod) ?? p.globalna
}

/** Počet zákaziek, ktorých niektorá verzia používa revíziu. */
async function pocetZakaziekDb(tx: DbAleboTransakcia, definiciaId: string): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(distinct ${verziaRozpoctu.zakazkaId})::int` })
    .from(modul)
    .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
    .where(eq(modul.definiciaId, definiciaId))
  return r?.n ?? 0
}

/**
 * Zdroje materiálu k práci pre editor konfigurátora `kod` (hĺbka 1): aktívne definície iných konfigurátorov, ktoré
 * samy z ničoho nepočítajú; ak z `kod` už počíta iný konfigurátor, žiadne (sám závislý byť nemôže).
 */
function zdrojeSpravy(kod: string, ine: Readonly<Record<string, DefiniciaKonfiguratora>>): ZdrojDefinicieSpravy[] {
  if (Object.values(ine).some((d) => zdrojeDefinicie(d).includes(kod))) return []
  return MODULY.filter((m) => m.kod !== kod && ine[m.kod] && zdrojeDefinicie(ine[m.kod]!).length === 0).map((m) => ({ kod: m.kod, nazov: m.nazov, definicia: ine[m.kod]! }))
}

/** Údaje editora definície konfigurátora `kod` (aktívna revízia, cenník, číselníky, šablóna miestností, zdroje). */
export async function nacitajDefiniciuSpravyDb(tx: DbAleboTransakcia, kod: string): Promise<DataDefinicieSpravy> {
  if (!MODULY.some((m) => m.kod === kod)) throw new ChybaDat('neexistuje', 'Konfigurátor neexistuje.')
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId, verziaRiadku: nastavenieModulu.verziaRiadku }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
  const prirazka = await prirazkaModuluDb(tx, kod)
  const [jednotky, sekcie, sablonaMiestnosti, vypocet, ine] = [
    await zoznamMernychJednotiekDb(tx),
    await zoznamSablonSekciiDb(tx, kod),
    await sablonaMiestnostiDb(tx),
    await vypocetZNastaveni(tx),
    await ineAktivneDefinicieDb(tx, kod),
  ]
  const zaklad = {
    modulKod: kod,
    verziaRiadku: n?.verziaRiadku ?? null,
    jednotky: jednotky.map((j) => ({ znacka: j.znacka, nazov: j.nazov, aktivna: j.aktivna })),
    sekcie: sekcie.filter((s) => s.aktivna).map((s) => s.nazov),
    sablonaMiestnosti,
    vypocet,
    prirazka,
    zdroje: zdrojeSpravy(kod, ine),
    ine: MODULY.filter((m) => m.kod !== kod && ine[m.kod]).map((m) => ({ kod: m.kod, nazov: m.nazov, definicia: ine[m.kod]! })),
  }
  const prazdne: DataDefinicieSpravy = { ...zaklad, definicia: null, definiciaId: null, revizia: null, zmenene: null, pouziva: 0, polozky: {}, ceny: {} }
  if (!n?.definiciaId) return prazdne
  const [r] = await tx.select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, n.definiciaId))
  if (!r) return prazdne
  const v = definiciaSchema.safeParse(r.dokument)
  if (!v.success || v.data.modulKod !== kod) throw new ChybaDat('neplatne', 'Uložená podoba konfigurátora sa nedá načítať. Napíšte správcovi aplikácie.')
  const mena = await menaPouzivatelov(tx, [r.zmenilId])
  // položky zhôd počtov (k17) nie sú v `katalogyDefinicie` – editor potrebuje ich názvy
  const { polozky, ceny } = await polozkyDefinicieDb(tx, [...katalogyDefinicie(v.data), ...polozkyZhod(v.data)], prirazka, v.data.predajZCennika === true)
  return {
    ...zaklad,
    definicia: v.data,
    definiciaId: r.id,
    revizia: r.revizia,
    zmenene: zmenene(r, mena),
    pouziva: await pocetZakaziekDb(tx, r.id),
    polozky,
    ceny,
  }
}

/**
 * Položka cenníka a karty výrobkov jej konfigurátora (Správa → Cenník, odkaz „Ponúknuť v konfigurátore“ –
 * docs/KONFIGURATOR-PODLAHA.md §6.2 bod 13): konfigurátor položky má v aktívnej definícii dlaždicu s kartami → kód,
 * názov parametra kariet („Podlaha“) a karta, ktorá položku už ponúka (null = zatiaľ žiadna); inak null (odkaz sa
 * neukáže). Archivovaná položka sa neponúka.
 */
export async function kartaPolozkyDb(tx: DbAleboTransakcia, polozkaId: string): Promise<{ kod: string; parameter: string; karta: string | null } | null> {
  const [p] = await tx.select({ modulKod: katalogPolozka.modulKod, aktivna: katalogPolozka.aktivna }).from(katalogPolozka).where(eq(katalogPolozka.id, polozkaId))
  if (!p?.modulKod || !p.aktivna) return null
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, p.modulKod))
  if (!n?.definiciaId) return null
  const def = (await nacitajDefinicie(tx, [n.definiciaId]))[n.definiciaId]
  const m = def ? dlazdicaKariet(def) : null
  if (!m) return null
  return { kod: p.modulKod, parameter: m.parameter.nazov, karta: m.parameter.volby.find((v) => v.katalog === polozkaId)?.nazov ?? null }
}

// ---------------------------------------------------------------------------------------------------------------
// Uloženie definície
// ---------------------------------------------------------------------------------------------------------------

/** Časti definície pre audit (pole → hodnota); dlaždice v kroku iba ako zoznam id (dlaždica má vlastnú časť). */
export function castiDefinicie(def: DefiniciaKonfiguratora | null): Map<string, unknown> {
  const m = new Map<string, unknown>()
  if (!def) return m
  m.set('texty', def.texty)
  // voľby cien a riadkov (prepis podľa položky, zlučovanie, predaj z cenníka) – bez nich by sa samotná zmena voľby
  // neuložila (žiadna časť by sa nelíšila); chýbajúca voľba = nie
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 11): rozpočet po sekciách a údaje výrobku do ponuky – iba keď sú
  // zapnuté (časť 01 – 04 má tvar ako doteraz)
  m.set('volby', {
    prepisPodlaPolozky: def.prepisPodlaPolozky === true,
    zlucitRiadky: def.zlucitRiadky === true,
    predajZCennika: def.predajZCennika === true,
    ...(def.rozpocetPoSekciach === true ? { rozpocetPoSekciach: true } : {}),
    ...(def.udajeDoRiadku === true ? { udajeDoRiadku: true } : {}),
    // k17 (J-N6-5): súčty v MJ – iba keď sú (časť 01 – 05 má tvar ako doteraz)
    ...(def.sucetMnozstva ? { sucetMnozstva: def.sucetMnozstva } : {}),
    // k25 (R3): cena z cenníka dodávateľa ako nákup – iba keď je (bez nej by sa samotná voľba neuložila)
    ...(def.cennikAkoNakup === true ? { cennikAkoNakup: true } : {}),
  })
  // k17 (J-N3-2): zhody počtov s iným konfigurátorom – vlastná časť, iba keď sú
  if (def.zhodyPoctov) m.set('zhodyPoctov', def.zhodyPoctov)
  // k25 (R7): potrebný výkon na m³ – vlastná časť, iba keď je
  if (def.vykonNaM3) m.set('vykonNaM3', def.vykonNaM3)
  m.set('poradie', { kroky: def.kroky.map((k) => k.id), rychleStarty: def.rychleStarty.map((r) => r.id) })
  for (const k of def.kroky) {
    m.set(`krok:${k.id}`, { ...k, dlazdice: k.dlazdice.map((d) => d.id), detaily: k.detaily ? { ...k.detaily, dlazdice: k.detaily.dlazdice.map((d) => d.id) } : null })
  }
  for (const { dlazdica } of vsetkyDlazdice(def)) m.set(`dlazdica:${dlazdica.id}`, dlazdica)
  for (const r of def.rychleStarty) m.set(`rychlyStart:${r.id}`, r)
  return m
}

/**
 * Hodnota časti do AuditLogu (kolo k21 B10): poradie a krok nesú iba id krokov, štartov a dlaždíc – História zmien
 * by z uloženého nezistila, ktorý krok sa posunul („posunutý krok Maľovanie“). Do zápisu (nie do porovnania častí)
 * sa preto pridajú ich názvy z tej istej podoby: `nazvyKrokov`, `nazvyStartov`, `nazvyDlazdic`.
 */
export function castDoAuditu(pole: string, x: unknown, def: DefiniciaKonfiguratora | null): unknown {
  if (x === null || typeof x !== 'object' || !def) return x
  if (pole === 'poradie') {
    return { ...x, nazvyKrokov: Object.fromEntries(def.kroky.map((k) => [k.id, k.nazov])), nazvyStartov: Object.fromEntries(def.rychleStarty.map((r) => [r.id, r.nazov])) }
  }
  const k = pole.startsWith('krok:') ? def.kroky.find((y) => `krok:${y.id}` === pole) : undefined
  if (k) return { ...x, nazvyDlazdic: Object.fromEntries([...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].map((d) => [d.id, d.nazov])) }
  return x
}

/** Zmenené časti: [pole, stará, nová] (pridaná = stará null, odstránená = nová null). */
export function zmeneneCasti(stara: DefiniciaKonfiguratora | null, nova: DefiniciaKonfiguratora): [string, unknown, unknown][] {
  const a = castiDefinicie(stara)
  const b = castiDefinicie(nova)
  const out: [string, unknown, unknown][] = []
  for (const kluc of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(kluc) ?? null
    const y = b.get(kluc) ?? null
    if (!rovnakeHodnoty(x, y)) out.push([kluc, x, y])
  }
  return out
}

/** Aktívne definície ostatných konfigurátorov podľa kódu modulu (zdroje skupín materiálu a závislé definície). */
async function ineAktivneDefinicieDb(tx: DbAleboTransakcia, kod: string): Promise<Record<string, DefiniciaKonfiguratora>> {
  const aktivne = Object.entries(await aktivneDefinicieDb(tx)).filter(([k]) => k !== kod)
  const definicie = await nacitajDefinicie(
    tx,
    aktivne.map(([, id]) => id),
  )
  return Object.fromEntries(aktivne.flatMap(([k, id]) => (definicie[id] ? [[k, definicie[id]]] : [])))
}

/** Overí definíciu (zod, krížové odkazy, položky cenníka a MJ v DB); vráti ju a varovania. */
async function overNaServeri(tx: DbAleboTransakcia, kod: string, dokument: unknown, stara: DefiniciaKonfiguratora | null): Promise<{ definicia: DefiniciaKonfiguratora; varovania: string[] }> {
  // materiál z prác (docs/KONFIGURATOR-MATERIAL.md §2.4): odkazy skupín na práce aktívnych definícií zdrojov
  const ine = await ineAktivneDefinicieDb(tx, kod)
  const v = overDefiniciu(dokument, { zdroje: ine })
  if (!v.ok) {
    const c = v.chyby[0] as { cesta: string; sprava: string }
    const p = definiciaSchema.safeParse(dokument)
    throw new ChybaDat('neplatne', p.success ? textChyby(chybaEditora(c, p.data, stara)) : c.sprava)
  }
  const def = v.definicia
  if (def.modulKod !== kod) throw new ChybaDat('neplatne', 'Definícia patrí inému konfigurátoru.')
  const varovania: string[] = []
  // hĺbka 1 opačným smerom: z tohto konfigurátora počíta iný – sám z iného počítať nesmie; závislej definícii, ktorá
  // odkazuje na prácu alebo voľbu, ktorá v novej podobe nie je, sa to povie (varovanie, nie chyba)
  for (const [zavislyKod, zavisla] of Object.entries(ine)) {
    if (!zdrojeDefinicie(zavisla).includes(kod)) continue
    const nazov = MODULY.find((m) => m.kod === zavislyKod)?.nazov ?? zavislyKod
    if (zdrojeDefinicie(def).length > 0) throw new ChybaDat('neplatne', `Z tohto konfigurátora počíta materiál konfigurátor ${nazov} – sám z iného počítať nemôže.`)
    const o = overDefiniciu(zavisla, { zdroje: { ...ine, [kod]: def } })
    if (!o.ok) for (const c of o.chyby) varovania.push(`${nazov}: ${c.sprava}`)
  }
  const ids = katalogyDefinicie(def)
  if (ids.length > 0) {
    const riadky = await tx.select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, aktivna: katalogPolozka.aktivna }).from(katalogPolozka).where(inArray(katalogPolozka.id, ids))
    if (riadky.length !== ids.length) throw new ChybaDat('neplatne', 'Niektorá vybraná položka cenníka už neexistuje – vyberte ju znova.')
    for (const r of riadky.sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))) {
      if (!r.aktivna) varovania.push(`Položka „${r.nazov}“ je v cenníku archivovaná – voľba ju ďalej používa.`)
    }
  }
  // položky zhôd počtov (k17, U19) – v `katalogyDefinicie` nie sú (do snímky cien nepatria); musia existovať a patriť
  // konfigurátoru, s ktorým sa porovnáva
  for (const z of def.zhodyPoctov ?? []) {
    if (z.polozky.length === 0) continue
    const riadky = await tx.select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, modulKod: katalogPolozka.modulKod }).from(katalogPolozka).where(inArray(katalogPolozka.id, z.polozky))
    if (riadky.length !== new Set(z.polozky).size) throw new ChybaDat('neplatne', `Porovnanie „${z.nazov}“: niektorá položka cenníka už neexistuje – vyberte ju znova.`)
    const ina = riadky.find((r) => r.modulKod !== null && r.modulKod !== z.modul)
    if (ina) {
      const nazov = MODULY.find((m) => m.kod === z.modul)?.nazov ?? z.modul
      throw new ChybaDat('neplatne', `Porovnanie „${z.nazov}“: položka „${ina.nazov}“ nie je v cenníku konfigurátora ${nazov} – vyberte položku z neho.`)
    }
  }
  const mj = mjDefinicie(def)
  if (mj.length > 0) {
    const zname = new Set((await tx.select({ z: mernaJednotka.znacka }).from(mernaJednotka).where(inArray(mernaJednotka.znacka, mj))).map((r) => r.z))
    const chyba = mj.find((x) => !zname.has(x))
    if (chyba) throw new ChybaDat('neplatne', `Jednotka „${chyba}“ nie je v Správe › Jednotky a miestnosti – pridajte ju tam alebo vyberte inú.`)
  }
  return { definicia: def, varovania }
}

type RiadokNastavenia = typeof nastavenieModulu.$inferSelect

/** Riadok nastavenia konfigurátora zamknutý na úpravu (založí sa s predvolenými hodnotami, ak chýba). */
async function zamkniNastavenie(tx: DbAleboTransakcia, kod: string, ktoId: string | null): Promise<RiadokNastavenia> {
  const m = MODULY.find((x) => x.kod === kod)
  if (!m) throw new ChybaDat('neexistuje', 'Konfigurátor neexistuje.')
  await tx.insert(nastavenieModulu).values({ modulKod: kod, poradie: m.cislo, zmenilId: ktoId }).onConflictDoNothing()
  const [r] = await tx.select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Konfigurátor neexistuje.')
  return r
}

/** Aktívna revízia zamknutá na úpravu a jej definícia (null = konfigurátor ešte nemá definíciu). */
async function zamknutaRevizia(tx: DbAleboTransakcia, id: string | null): Promise<{ id: Uuid; revizia: number; definicia: DefiniciaKonfiguratora } | null> {
  if (!id) return null
  const [r] = await tx.select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id)).for('update')
  if (!r) return null
  const v = definiciaSchema.safeParse(r.dokument)
  if (!v.success) throw new ChybaDat('neplatne', 'Uložená podoba konfigurátora sa nedá načítať. Napíšte správcovi aplikácie.')
  return { id: r.id, revizia: r.revizia, definicia: v.data }
}

/**
 * Zapíše overenú definíciu ako aktívnu (v transakcii volajúceho, riadok nastavenia už zamknutý): bez zmeny nič, inak
 * úprava revízie na mieste alebo nová revízia (copy-on-write), audit po častiach a posun verzie riadku nastavenia.
 */
async function zapisDefiniciuDb(
  tx: DbAleboTransakcia,
  kod: string,
  n: RiadokNastavenia,
  aktivna: { id: Uuid; revizia: number; definicia: DefiniciaKonfiguratora } | null,
  def: DefiniciaKonfiguratora,
  k: KontextZapisu,
  moznosti: MoznostiUlozeniaDefinicie = {},
): Promise<Omit<VysledokUlozeniaDefinicie, 'varovania'>> {
  const zmeny = zmeneneCasti(aktivna?.definicia ?? null, def)
  const mena = async (r: { zmenene: Date; zmenilId: string | null }) => zmenene(r, await menaPouzivatelov(tx, [r.zmenilId]))
  if (aktivna && zmeny.length === 0) {
    const [r] = await tx.select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, aktivna.id))
    return { definiciaId: aktivna.id, revizia: aktivna.revizia, novaRevizia: false, zmeny: 0, verziaRiadku: n.verziaRiadku, zmenene: await mena(r!), definicia: aktivna.definicia }
  }
  const audit: ZaznamAuditu[] = []
  const pouzita =
    aktivna !== null &&
    ((await tx.select({ id: modul.id }).from(modul).where(eq(modul.definiciaId, aktivna.id)).limit(1)).length > 0 ||
      (moznosti.zachovatStarsiuReviziu === true && (await starsiaAkoTransakcia(tx, aktivna.id))))
  let id: Uuid
  let revizia: number
  if (aktivna && !pouzita) {
    await tx.update(konfiguratorDefinicia).set({ dokument: def as unknown as Record<string, unknown>, zmenilId: k.ktoId }).where(eq(konfiguratorDefinicia.id, aktivna.id))
    id = aktivna.id
    revizia = aktivna.revizia
  } else {
    const [m] = await tx.select({ m: sql<number>`coalesce(max(${konfiguratorDefinicia.revizia}), 0)::int` }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, kod))
    revizia = (m?.m ?? 0) + 1
    const [nova] = await tx
      .insert(konfiguratorDefinicia)
      .values({ modulKod: kod, revizia, format: 1, dokument: def as unknown as Record<string, unknown>, vytvorilId: k.ktoId, zmenilId: k.ktoId })
      .returning({ id: konfiguratorDefinicia.id })
    id = nova!.id
    audit.push(zaznamSpravy(k, 'konfigurator_definicia', id, null, null, { modulKod: kod, revizia, zdrojovaRevizia: aktivna?.revizia ?? null }))
    audit.push(zaznamSpravy(k, 'nastavenie_modulu', kod, 'definiciaId', n.definiciaId, id))
  }
  for (const [pole, stara, nova] of zmeny) audit.push(zaznamSpravy(k, 'konfigurator_definicia', id, pole, castDoAuditu(pole, stara, aktivna?.definicia ?? null), castDoAuditu(pole, nova, def)))
  const [u] = await tx
    .update(nastavenieModulu)
    .set({ definiciaId: id, zmenilId: k.ktoId })
    .where(eq(nastavenieModulu.modulKod, kod))
    .returning({ verziaRiadku: nastavenieModulu.verziaRiadku })
  await zapisAudit(tx, audit)
  const [r] = await tx.select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id))
  return { definiciaId: id, revizia, novaRevizia: id !== aktivna?.id, zmeny: zmeny.length, verziaRiadku: u!.verziaRiadku, zmenene: await mena(r!), definicia: def }
}

/** Revízia vznikla pred touto transakciou (`now()` = začiatok transakcie; revízia z tej istej transakcie má `vytvorene = now()`). */
async function starsiaAkoTransakcia(tx: DbAleboTransakcia, id: Uuid): Promise<boolean> {
  const [r] = await tx
    .select({ starsia: sql<boolean>`${konfiguratorDefinicia.vytvorene} < now()` })
    .from(konfiguratorDefinicia)
    .where(eq(konfiguratorDefinicia.id, id))
  return r?.starsia === true
}

export type MoznostiUlozeniaDefinicie = {
  /**
   * Doplnenie pri nasadení (kolo k25, generálka nad kópiou ostrej): revíziu, ktorá vznikla pred touto transakciou,
   * nezmení ani vtedy, keď ju nepoužíva žiadna zákazka – založí novú. Návrat na staršie vydanie tak vráti aktívnu
   * revíziu na podobu spred doplnenia bez obnovy databázy (`scripts/db/navrat-k25.sql`). Revízia z tej istej
   * transakcie (nová inštalácia: naplnenie a doplnenie naraz) sa upraví na mieste ako doteraz.
   */
  zachovatStarsiuReviziu?: boolean
}

/**
 * Uloží definíciu konfigurátora z editora Správy (overenie aj v DB, zamykanie podľa verzie riadku nastavenia,
 * copy-on-write revízií, audit). `ocakavanaVerzia` = verzia riadku nastavenia, ktorú Admin videl.
 */
export async function ulozDefiniciuDb(
  tx: DbAleboTransakcia,
  kod: string,
  dokument: unknown,
  k: KontextZapisu,
  ocakavanaVerzia?: number,
  moznosti: MoznostiUlozeniaDefinicie = {},
): Promise<VysledokUlozeniaDefinicie> {
  const modulInfo = MODULY.find((m) => m.kod === kod)
  if (!modulInfo) throw new ChybaDat('neexistuje', 'Konfigurátor neexistuje.')
  const n = await zamkniNastavenie(tx, kod, k.ktoId)
  await overVerziu(tx, n, ocakavanaVerzia, `Konfigurátor „${modulInfo.nazov}“`)
  const aktivna = await zamknutaRevizia(tx, n.definiciaId)
  const { definicia, varovania } = await overNaServeri(tx, kod, dokument, aktivna?.definicia ?? null)
  return { ...(await zapisDefiniciuDb(tx, kod, n, aktivna, definicia, k, moznosti)), varovania }
}

/**
 * Premenovanie sekcie ponuky v aktívnej definícii konfigurátora (kolo k23 b-A2): krok, dlaždica a súčasť so sekciou
 * `stara` dostanú `nova` – tou istou cestou ako iná úprava definície v editore (zámok nastavenia, overenie na serveri,
 * nová revízia, keď ju používa zákazka – staré zákazky ostanú na svojej, audit). Konfigurátor bez definície alebo bez
 * tej sekcie = null. Vráti názvy krokov, kde sa sekcia premenovala.
 */
export async function premenujSekciuVDefiniciiDb(tx: DbAleboTransakcia, kod: string, stara: string, nova: string, k: KontextZapisu): Promise<{ kroky: string[] } | null> {
  const n = await zamkniNastavenie(tx, kod, k.ktoId)
  const aktivna = await zamknutaRevizia(tx, n.definiciaId)
  if (!aktivna) return null
  const { definicia, kroky } = premenujSekciu(aktivna.definicia, stara, nova)
  if (kroky.length === 0) return null
  const overena = await overNaServeri(tx, kod, definicia, aktivna.definicia)
  await zapisDefiniciuDb(tx, kod, n, aktivna, overena.definicia, k)
  return { kroky }
}

// ---------------------------------------------------------------------------------------------------------------
// Uložiť do Správy zo zákazky (§7.4)
// ---------------------------------------------------------------------------------------------------------------

const ULOZENE = 'Uložené do Správy – ponúkne sa v ďalších zákazkách.'

/** Rozklad kľúča prepisu: `dlazdica`, `dlazdica.parameter.volba`, `dlazdica/sucast`. */
function rozlozKluc(kluc: string): { dlazdica: Id; parameter: Id | null; volba: Id | null; sucast: Id | null } {
  const [hlavna = '', sucast] = kluc.split('/')
  const [dlazdica = '', parameter, volba] = hlavna.split('.')
  return { dlazdica, parameter: parameter ?? null, volba: volba ?? null, sucast: sucast ?? null }
}

export async function ulozVolbuDoSpravyDb(tx: DbAleboTransakcia, vstup: VstupUlozeniaDoSpravy, ktoId: string): Promise<VysledokUlozeniaDoSpravy> {
  const stav = await nacitajVerziuVTransakcii(tx, vstup.verziaId)
  const m = stav?.rozpocet.moduly.find((x) => x.kod === vstup.modul)
  if (!stav || !m) throw new ChybaDat('neexistuje', 'Konfigurátor zákazky neexistuje – načítajte stránku znova.')
  const [z] = await tx.select({ nazov: zakazka.nazov }).from(zakazka).where(eq(zakazka.id, stav.verzia.zakazkaId))
  const kc: KontextZapisu = { ktoId, zdroj: 'rucne', operacia: 'cennik.zZakazky' }
  const kd: KontextZapisu = { ktoId, zdroj: 'rucne', operacia: 'definicia.zoZakazky' }
  const n = await zamkniNastavenie(tx, vstup.modul, ktoId)
  const aktivna = await zamknutaRevizia(tx, n.definiciaId)
  if (!aktivna) throw new ChybaDat('neplatne', 'Konfigurátor v Správe nemá dlaždice – voľbu nie je kam uložiť.')
  const dnes = dnesnyDatum()
  const zdrojPopis = `zákazka „${z?.nazov ?? ''}“, verzia ${stav.verzia.cislo}`.slice(0, 300)

  /** Cena do cenníka: nákup z prepisu, inak z predaja pri prirážke konfigurátora zákazky (§3.6 – nákup je v cenníku). */
  const zaznam = (predajMj: Cislo, nakupMj: Cislo | null): ZaznamCeny => ({
    nakupMj: nakupMj ?? nakupZPredaja(predajMj, m.prirazka),
    cennikovaCena: null,
    rabat: null,
    predajMj,
    platnostOd: dnes,
    zdrojPopis,
    dodavatelId: null,
  })
  /** Nová cena existujúcej položky (rovnaká cena sa nezapíše). */
  const novaCena = async (katalog: Uuid, c: ZaznamCeny): Promise<string | null> => {
    const [kp] = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.id, katalog)).for('update')
    if (!kp) throw new ChybaDat('neexistuje', 'Položka cenníka už neexistuje.')
    const [p] = await tx
      .select({ nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena, rabat: katalogCena.rabat })
      .from(katalogCena)
      .where(and(eq(katalogCena.katalogPolozkaId, katalog), sql`${katalogCena.platnostOd} <= ${dnes}`))
      .orderBy(sql`${katalogCena.platnostOd} desc, ${katalogCena.vytvorene} desc`)
      .limit(1)
    const aktualna = p ? { nakupMj: kanon(p.nakupMj), cennikovaCena: kanon(p.cennikovaCena), rabat: kanon(p.rabat) } : null
    return rovnakaCena(aktualna, c) ? null : vlozCenuDb(tx, katalog, c, kc, 'zakazka', stav.verzia.zakazkaId)
  }
  /**
   * Prepis ceny zo zákazky ako nová cena existujúcej položky; položka s vlastnou prirážkou v konfigurátore s predajom
   * z cenníka si nechá nákup a zmení prirážku (`predajSVlastnouPrirazkouDb`, §10.1 bod 11).
   */
  const cenaDoPolozky = async (katalog: Uuid): Promise<{ cenaId: string | null; sprava: string }> => {
    if (vstup.druh !== 'cena') throw new ChybaDat('neplatne', 'Cena sa ukladá iba z poľa ceny.')
    const v = await predajSVlastnouPrirazkouDb(tx, katalog, { nakupMj: vstup.nakupMj, predajMj: vstup.predajMj }, { platnostOd: dnes, zdrojPopis, zdrojZakazkaId: stav.verzia.zakazkaId }, kc)
    if (v) return { cenaId: v.cenaId, sprava: v.sprava }
    return { cenaId: await novaCena(katalog, zaznam(vstup.predajMj, vstup.nakupMj)), sprava: ULOZENE }
  }
  /** Nová položka cenníka konfigurátora (s cenou, ak je). */
  const novaPolozka = async (nazov: string, mj: string, sekcia: string, c: ZaznamCeny | null): Promise<{ id: Uuid; cenaId: string | null }> => {
    const id = await zalozPolozkuCennikaDb(
      tx,
      { nazov: nazov.trim().slice(0, 500), mj: mj.slice(0, 20), modulKod: vstup.modul, sekcia: sekcia.slice(0, 200), kod: null, popis: '', udaje: {}, poradie: undefined, predvoleneMnozstvo: null, predvolenaVazba: null, poznamka: '', dodavatelId: null, cena: undefined },
      kc,
    )
    return { id, cenaId: c ? await vlozCenuDb(tx, id, c, kc, 'zakazka', stav.verzia.zakazkaId) : null }
  }
  /** Uloží zmenenú definíciu (overenie, revízia) a skompletizuje výsledok. */
  const ulozDef = async (def: DefiniciaKonfiguratora, x: Omit<VysledokUlozeniaDoSpravy, 'definiciaId' | 'revizia' | 'sprava'>, sprava = ULOZENE): Promise<VysledokUlozeniaDoSpravy> => {
    const { definicia } = await overNaServeri(tx, vstup.modul, def, aktivna.definicia)
    const v = await zapisDefiniciuDb(tx, vstup.modul, n, aktivna, definicia, kd)
    return { ...x, definiciaId: v.definiciaId, revizia: v.revizia, sprava }
  }
  const def = aktivna.definicia
  const neznama = () => new ChybaDat('neplatne', 'Táto práca už v Správe nie je – upravte ju v Správe › Konfigurátory.')

  /** Vlastná položka veci zo zákazky → nová súčasť veci (vypnutá, čip s jej názvom); s cenou do cenníka. */
  async function ulozPolozkuVeci(): Promise<VysledokUlozeniaDoSpravy> {
    if (vstup.druh !== 'dlazdica') throw neznama()
    const vlastna = m!.konfig?.vlastneDlazdice.find((x) => x.id === vstup.vlastnaDlazdica)
    const vyskyt = vlastna?.vyskyt
    const vecId = vyskyt === undefined ? undefined : Object.entries(m!.konfig?.dlazdice ?? {}).find(([, st]) => st.vyskyty.some((v) => v.id === vyskyt))?.[0]
    if (!vlastna || !vecId) throw new ChybaDat('neplatne', 'Táto vlastná položka už v zákazke nie je – načítajte stránku znova.')
    const miesto = miestoDlazdice(def, vecId)
    if (!miesto || miesto.dlazdica.mnozstvo.druh === 'zPrace') throw new ChybaDat('neplatne', 'Táto vec už v Správe nie je – položku k nej pridajte v Správe › Konfigurátory.')
    const dl = miesto.dlazdica
    const nazov = vstup.nazov.trim()
    const rovnaka = dl.sucasti.find((x) => x.nazov.trim().toLowerCase() === nazov.toLowerCase())
    if (rovnaka) throw new ChybaDat('konflikt', `Riadok „${rovnaka.nazov}“ už pri veci ${dl.nazov} v Správe je.`, { konflikt: 'duplicita' })
    let katalog = vstup.katalog
    let cenaId: string | null = null
    let nova = false
    if (katalog) {
      if (vstup.predajMj !== null) cenaId = await novaCena(katalog, zaznam(vstup.predajMj, vstup.nakupMj))
    } else if (vstup.predajMj !== null) {
      const x = await novaPolozka(nazov, vstup.mj, dl.sekcia ?? miesto.krok.sekcia, zaznam(vstup.predajMj, vstup.nakupMj))
      katalog = x.id
      cenaId = x.cenaId
      nova = true
    }
    const s = novaSucastVeci(dl, nazov, vstup.mj, katalog)
    return ulozDef(
      nahradDlazdicu(def, { ...dl, sucasti: [...dl.sucasti, s] }),
      { katalogPolozkaId: katalog, novaPolozka: nova, cenaId },
      `Uložené do Správy – v ďalších zákazkách sa pri veci ${dl.nazov} ponúkne v „Ešte sa hodí“.`,
    )
  }

  // --- variant materiálu k práci (docs/KONFIGURATOR-MATERIAL.md §7 bod 6): cena patrí výrobku – položke z mapy ceny
  // riadkov, ktoré sa variantom riadia (nie `VolbaCeny.katalog`); vlastný variant zákazky sa uloží ako nový variant
  /** Vlastný variant zo zákazky (názov, spotreba a balenie zadané v zákazke). */
  const vlastnyVariant = (dlazdica: Id, parameter: Id, volba: Id): VolbaCeny | undefined => m.konfig?.vlastneVolby[`${dlazdica}.${parameter}`]?.find((v) => v.id === volba) as VolbaCeny | undefined
  /** Nový variant v Správe (s balením a spotrebou zo zákazky); s cenou nová položka cenníka v mape riadkov. */
  const ulozVariant = async (miesto: MiestoDlazdice, p: ParameterCeny, nazov: string, zo: Pick<VolbaCeny, 'spotreba' | 'balenie'>, c: ZaznamCeny | null): Promise<VysledokUlozeniaDoSpravy> => {
    const dl = miesto.dlazdica
    const meno = nazov.trim()
    const rovnaka = p.volby.find((v) => v.nazov.trim().toLowerCase() === meno.toLowerCase())
    if (rovnaka) throw new ChybaDat('konflikt', `Variant „${rovnaka.nazov}“ už v Správe je – ponúkne sa v ďalších zákazkách.`, { konflikt: 'duplicita' })
    const id = idZNazvu(meno, p.volby.map((v) => v.id), 'v')
    const volba: VolbaCeny = {
      id,
      nazov: meno,
      kratko: null,
      nazovVRiadku: null,
      neutralna: false,
      znacky: p.vlastna?.znacky ?? [],
      katalog: null,
      rozmer: null,
      ...(zo.spotreba !== undefined ? { spotreba: zo.spotreba } : {}),
      ...(zo.balenie !== undefined ? { balenie: zo.balenie } : {}),
    }
    let upravena = nahradParameter(dl, pridajVolbu(p, volba))
    if (!c) return ulozDef(nahradDlazdicu(def, upravena), { katalogPolozkaId: null, novaPolozka: false, cenaId: null })
    const s0 = riadkyVariantu(dl, p.id)[0] as Sucast
    // vec bez hlavného riadku (vlastný radiátor): položka dostane názov riadku súčasti s touto voľbou („Radiátor Korado 22“)
    const nazovPolozky = cenaPodlaVolby(dl, s0) ? nazovPolozkySucasti(dl, s0, def.texty, p.id, volba) : meno
    const nova = await novaPolozka(nazovPolozky, s0.mj ?? dl.mj, s0.sekcia ?? dl.sekcia ?? miesto.krok.sekcia, c)
    upravena = nastavPolozkuVariantu(upravena, p.id, id, nova.id)
    return ulozDef(nahradDlazdicu(def, upravena), { katalogPolozkaId: nova.id, novaPolozka: true, cenaId: nova.cenaId })
  }
  /** Cena variantu: nová cena jeho položky z mapy riadkov; bez položky nová položka cenníka doplnená do mapy. */
  const cenaVariantu = async (miesto: MiestoDlazdice, p: ParameterCeny, volbaId: Id, c: ZaznamCeny): Promise<VysledokUlozeniaDoSpravy> => {
    const dl = miesto.dlazdica
    const riadky = riadkyVariantu(dl, p.id)
    const volba = p.volby.find((v) => v.id === volbaId)
    if (!volba) {
      const vlastna = vlastnyVariant(dl.id, p.id, volbaId)
      if (!vlastna) throw neznama()
      return ulozVariant(miesto, p, vlastna.nazov, vlastna, c)
    }
    const katalog = riadky.map((s) => (s.cena.druh === 'podlaParametra' ? s.cena.volby[volba.id] : undefined)).find((x) => x !== undefined)
    if (katalog) return { definiciaId: null, revizia: null, katalogPolozkaId: katalog, novaPolozka: false, cenaId: await novaCena(katalog, c), sprava: ULOZENE }
    const s0 = riadky[0] as Sucast
    const nazovPolozky = cenaPodlaVolby(dl, s0) ? nazovPolozkySucasti(dl, s0, def.texty, p.id, volba) : `${s0.nazov} – ${volba.nazov}`
    const nova = await novaPolozka(nazovPolozky, s0.mj ?? dl.mj, s0.sekcia ?? dl.sekcia ?? miesto.krok.sekcia, c)
    return ulozDef(nahradDlazdicu(def, nastavPolozkuVariantu(dl, p.id, volba.id, nova.id)), { katalogPolozkaId: nova.id, novaPolozka: true, cenaId: nova.cenaId })
  }

  if (vstup.druh === 'cena') {
    const c = zaznam(vstup.predajMj, vstup.nakupMj)
    // prepis ceny položky cenníka v celom konfigurátore (`prepisPodlaPolozky`, kľúč `k-<uuid>` – docs/KONFIGURATOR-
    // ZDRAVOTECHNIKA.md §4.6): nová cena tej položky; položka musí patriť konfigurátoru (aktívnej revízii alebo revízii zákazky)
    if (RE_KLUC_POLOZKY.test(vstup.kluc)) {
      const katalog = vstup.kluc.slice(2)
      const revizia = m.konfig ? (await nacitajDefinicie(tx, [m.konfig.definiciaId]))[m.konfig.definiciaId] : undefined
      const patri = katalogyDefinicie(def).includes(katalog) || (revizia !== undefined && katalogyDefinicie(revizia).includes(katalog))
      if (!patri) throw new ChybaDat('neplatne', 'Táto položka cenníka už v konfigurátore nie je – cenu upravte v Správe › Cenník.')
      return { definiciaId: null, revizia: null, katalogPolozkaId: katalog, novaPolozka: false, ...(await cenaDoPolozky(katalog)) }
    }
    const kluc = rozlozKluc(vstup.kluc)
    const vlastna = m.konfig?.vlastneDlazdice.find((x) => x.id === kluc.dlazdica)
    if (vlastna) {
      if (!vlastna.katalog) throw new ChybaDat('neplatne', 'Vlastnú prácu uložte do Správy celú – „Uložiť do Správy“ pri jej názve.')
      return { definiciaId: null, revizia: null, katalogPolozkaId: vlastna.katalog, novaPolozka: false, ...(await cenaDoPolozky(vlastna.katalog)) }
    }
    const miesto = miestoDlazdice(def, kluc.dlazdica)
    if (!miesto) throw neznama()
    const dl = miesto.dlazdica
    const sekcia = dl.sekcia ?? miesto.krok.sekcia
    if (kluc.parameter && kluc.volba) {
      const p = dl.parametre.find((x) => x.id === kluc.parameter)
      if (p?.typ === 'cena' && riadkyVariantu(dl, p.id).length > 0) return cenaVariantu(miesto, p, kluc.volba, c)
      const volba = p?.typ === 'cena' ? p.volby.find((v) => v.id === kluc.volba) : undefined
      if (!p || p.typ !== 'cena' || !volba) throw neznama()
      const pasmo = volba.katalog === null && p.pravidlo && volba.rozmer ? (pasmoPravidla(p.pravidlo, volba.rozmer)?.katalog ?? null) : null
      const katalog = volba.katalog ?? pasmo
      if (katalog) return { definiciaId: null, revizia: null, katalogPolozkaId: katalog, novaPolozka: false, ...(await cenaDoPolozky(katalog)) }
      const nova = await novaPolozka(nazovPolozkyVolby(dl, def.texty, p.id, volba.id), dl.mj, sekcia, c)
      const upravena = nahradParameter(dl, { ...p, volby: p.volby.map((v) => (v.id === volba.id ? { ...v, katalog: nova.id } : v)) })
      return ulozDef(nahradDlazdicu(def, upravena), { katalogPolozkaId: nova.id, novaPolozka: true, cenaId: nova.cenaId })
    }
    if (kluc.sucast) {
      const s = dl.sucasti.find((x) => x.id === kluc.sucast)
      if (!s) throw neznama()
      if (s.cena.druh === 'katalog') return { definiciaId: null, revizia: null, katalogPolozkaId: s.cena.katalog, novaPolozka: false, ...(await cenaDoPolozky(s.cena.katalog)) }
      if (s.cena.druh === 'podlaParametra') throw new ChybaDat('neplatne', `Cena súčasti „${s.nazov}“ závisí od voľby – zmeňte ju v cenníku pri jej položke.`)
      const nova = await novaPolozka(s.nazov, s.mj ?? dl.mj, s.sekcia ?? sekcia, c)
      const upravena: Dlazdica = { ...dl, sucasti: dl.sucasti.map((x) => (x.id === s.id ? { ...x, cena: { druh: 'katalog', katalog: nova.id } } : x)) }
      return ulozDef(nahradDlazdicu(def, upravena), { katalogPolozkaId: nova.id, novaPolozka: true, cenaId: nova.cenaId })
    }
    if (dl.cena.druh === 'katalog') return { definiciaId: null, revizia: null, katalogPolozkaId: dl.cena.katalog, novaPolozka: false, ...(await cenaDoPolozky(dl.cena.katalog)) }
    if (dl.cena.druh === 'podlaParametra') throw new ChybaDat('neplatne', `Cena dlaždice „${dl.nazov}“ závisí od voľby – zmeňte ju v cenníku pri jej položke.`)
    const nova = await novaPolozka(nahladNazvu(dl.nazovRiadku, dl, def.texty).replace(/ – .*$/, '') || dl.nazov, dl.mj, sekcia, c)
    return ulozDef(nahradDlazdicu(def, { ...dl, cena: { druh: 'katalog', katalog: nova.id } }), { katalogPolozkaId: nova.id, novaPolozka: true, cenaId: nova.cenaId })
  }

  // „Ako sa to ráta“ do Správy: spotreba a balenie do pravidla riadku alebo do voľby variantu aktívnej definície – nová
  // revízia (copy-on-write); zákazka ostáva na svojej revízii a svojom „Ako sa to ráta“
  if (vstup.druh === 'spotreba') {
    const v = ulozSpotrebuDoDefinicie(def, vstup)
    if ('chyba' in v) throw new ChybaDat('neplatne', v.chyba)
    const bez = { katalogPolozkaId: null, novaPolozka: false, cenaId: null }
    if (rovnakeHodnoty(v.definicia, def)) return { ...bez, definiciaId: aktivna.id, revizia: aktivna.revizia, sprava: 'Správa už má tieto hodnoty – nič sa nezmenilo.' }
    return ulozDef(v.definicia, bez, 'Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.')
  }

  if (vstup.druh === 'volba') {
    const miesto = miestoDlazdice(def, vstup.dlazdica)
    const p = miesto?.dlazdica.parametre.find((x) => x.id === vstup.parameter)
    if (!miesto || !p || !('volby' in p) || p.typ === 'info') throw neznama()
    const dl = miesto.dlazdica
    const nazov = vstup.nazov.trim()
    const rovnaka = (p.volby as ParameterSVolbami['volby']).find((v) => v.nazov.trim().toLowerCase() === nazov.toLowerCase())
    if (rovnaka) throw new ChybaDat('konflikt', `Voľba „${rovnaka.nazov}“ už v Správe je – ponúkne sa v ďalších zákazkách.`, { konflikt: 'duplicita' })
    const id = idZNazvu(nazov, p.volby.map((v) => v.id), 'v')
    // značky vlastnej voľby zo zákazky (vlastná podlaha „ráta sa do podložky“ – 05), inak podľa „+ vlastná“ v Správe
    const zoZakazky = m.konfig?.vlastneVolby[`${dl.id}.${p.id}`]?.find((v) => v.id === vstup.volba)?.znacky
    const zaklad = { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: p.typ === 'cena' || p.typ === 'priplatok' || p.typ === 'vyska' ? [...(zoZakazky ?? p.vlastna?.znacky ?? [])] : [] }
    // vlastný variant materiálu k práci: nový variant (balenie a spotreba zo zákazky), cena do mapy riadkov
    if (p.typ === 'cena' && riadkyVariantu(dl, p.id).length > 0) {
      const vlastna = vlastnyVariant(dl.id, p.id, vstup.volba)
      return ulozVariant(miesto, p, nazov, { spotreba: vlastna?.spotreba, balenie: vlastna?.balenie }, vstup.predajMj !== null ? zaznam(vstup.predajMj, vstup.nakupMj) : null)
    }
    let katalog: Uuid | null = null
    let cenaId: string | null = null
    let upraveny: ParameterSVolbami
    if (p.typ === 'cena') {
      if (vstup.predajMj !== null) {
        const docasny = pridajVolbu(p, { ...zaklad, katalog: null, rozmer: vstup.rozmer } satisfies VolbaCeny)
        const nova = await novaPolozka(nazovPolozkyVolby(nahradParameter(dl, docasny), def.texty, p.id, id), dl.mj, dl.sekcia ?? miesto.krok.sekcia, zaznam(vstup.predajMj, vstup.nakupMj))
        katalog = nova.id
        cenaId = nova.cenaId
      }
      upraveny = pridajVolbu(p, { ...zaklad, katalog, rozmer: vstup.rozmer } satisfies VolbaCeny)
    } else if (p.typ === 'priplatok') {
      upraveny = pridajVolbu(p, { ...zaklad, percento: vstup.percento ?? '0' } satisfies VolbaPriplatku)
    } else {
      upraveny = pridajVolbu(p, { ...zaklad, vyska: vstup.vyska } satisfies VolbaVysky)
    }
    return ulozDef(nahradDlazdicu(def, nahradParameter(dl, upraveny)), { katalogPolozkaId: katalog, novaPolozka: katalog !== null, cenaId })
  }

  // „4 m na kus“ / „1 na každé 5“ / pevné množstvo do Správy (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 9): nové
  // číslo do súčasti aktívnej revízie – nová revízia (copy-on-write), zákazka ostáva na svojej revízii a svojom čísle
  if (vstup.druh === 'pravidlo') {
    // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 12): aj „jedno vystačí na 12 m²“ (desatinný deliteľ plochy), „lišta má
    // 2,5 m“ a „+ 8 %“ rezervy líšt – číslo do pravidla, ostatné polia pravidla ostávajú
    const v = ulozPravidloDoDefinicie(def, vstup)
    if ('chyba' in v) throw new ChybaDat('neplatne', v.chyba)
    const bez = { katalogPolozkaId: null, novaPolozka: false, cenaId: null }
    if (rovnakeHodnoty(v.definicia, def)) return { ...bez, definiciaId: aktivna.id, revizia: aktivna.revizia, sprava: 'Správa už má tieto hodnoty – nič sa nezmenilo.' }
    return ulozDef(v.definicia, bez, 'Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.')
  }

  // vlastná položka veci (zdroj `kusyVeci`, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6 bod 10) → nová súčasť tej veci
  // v Správe: vypnutá, s čipom „Ešte sa hodí“ s jej názvom, množstvo = počet kusov, cena = položka cenníka
  if (vstup.zdroj === 'kusyVeci') return ulozPolozkuVeci()

  // vlastná práca → nová dlaždica kroku
  const krok = def.kroky.find((x) => x.id === vstup.krok)
  if (!krok) throw neznama()
  const nazov = vstup.nazov.trim()
  const rovnaka = vsetkyDlazdice(def).find((x) => x.krok.id === krok.id && x.dlazdica.nazov.trim().toLowerCase() === nazov.toLowerCase())
  if (rovnaka) throw new ChybaDat('konflikt', `Práca „${rovnaka.dlazdica.nazov}“ už v kroku ${krok.nazov} je.`, { konflikt: 'duplicita' })
  let katalog = vstup.katalog
  let cenaId: string | null = null
  let nova = false
  if (katalog) {
    if (vstup.predajMj !== null) cenaId = await novaCena(katalog, zaznam(vstup.predajMj, vstup.nakupMj))
  } else if (vstup.predajMj !== null) {
    const x = await novaPolozka(nazov, vstup.mj, krok.sekcia, zaznam(vstup.predajMj, vstup.nakupMj))
    katalog = x.id
    cenaId = x.cenaId
    nova = true
  }
  const zdroj = vstup.zdroj
  const miestnosti = typeof zdroj === 'object'
  const dl: Dlazdica = {
    ...novaDlazdica(def, nazov, vstup.mj),
    mnozstvo:
      zdroj === 'kusy'
        ? { druh: 'kusy', predvolene: '1' }
        : zdroj === 'rucne'
          ? { druh: 'rucne', predvolene: '1' }
          : { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: zdroj.velicina, parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null },
    cena: katalog ? { druh: 'katalog', katalog } : { druh: 'ziadna' },
    nazovRiadku: miestnosti ? [nazov, { miestnosti: true }] : [nazov],
  }
  return ulozDef(pridajDlazdicu(def, krok.id, 'dlazdice', dl), { katalogPolozkaId: katalog, novaPolozka: nova, cenaId })
}
