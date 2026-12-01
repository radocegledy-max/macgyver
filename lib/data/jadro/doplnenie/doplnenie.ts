/**
 * Doplnenie obsahu do aktívnych definícií konfigurátorov pri naplnení Správy (kolo k25, docs/KOLO-K25.md R9, R10) –
 * volá ho `naplnSpravu` na konci, v tej istej transakcii (`db:napln-spravu` pri nasadení, príprava E2E, nová
 * inštalácia). Idempotentné – druhý beh nič nezmení a povie „doplnenie k25: nič nebolo treba doplniť“.
 *
 * Pre každý konfigurátor doplnenia (01, 02, 03, 09 – `k25.ts`), každý v úložnom bode (zlyhanie jedného nezhodí ostatné
 * ani nasadenie – výpis povie „POZOR“):
 * 1. načíta **aktívnu revíziu** (konfigurátor bez definície sa preskočí);
 * 2. položky cenníka plánu dohľadá podľa názvu (aj založené skorším doplnením a premenované – podľa AuditLogu);
 *    archivovanú položku nepoužije ani nezaloží znova (riadok ostane bez ceny), chýbajúcu založí – iba ak ju výsledná
 *    definícia naozaj používa (tvarovky bez ceny vždy, sú to iba položky cenníka);
 * 3. uplatní plán (`uprava.ts`): iba pridá chýbajúce podľa stabilných id `k25-…` (zmazané správcom – stopa v revíziách
 *    a v Histórii zmien – nevráti), hodnoty zo zoznamu zmení iba ak sa ešte rovnajú seedu a konfigurátor doplnenie ešte
 *    nemal; výsledok overí `overDefiniciu` s aktívnymi definíciami ostatných konfigurátorov (čo neprejde, vynechá);
 * 4. uloží ho tou istou cestou ako editor Správy (`ulozDefiniciuDb` – overenie na serveri, copy-on-write: revíziu, ktorú
 *    používa zákazka, nezmení a založí novú; zákazky ostanú na svojej revízii, prázdny konfigurátor vezme novú podobu).
 *    Navyše nezmení ani nepoužitú revíziu spred tejto transakcie (`zachovatStarsiuReviziu` – v ostrej 03 a 09 bez
 *    zákazky; návrat na k24 potom nepotrebuje obnovu DB). Na mieste upraví iba revíziu z tej istej transakcie (nová
 *    inštalácia: naplnenie a doplnenie naraz);
 * 5. ceny iba položkám bez akéhokoľvek záznamu ceny (príklad / cenník zadávateľa s DPH → bez DPH sadzbou z Nastavení,
 *    rabat 0); nová cena zadávateľa existujúcej položky iba keď má dnes cenu „príklad“ (nový záznam, starý ostáva);
 *    MJ iba položkám bez MJ.
 *
 * Každý zápis ide do AuditLogu so zdrojom `system` a operáciou `sprava.doplnenie`.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik/cena'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenia } from '@/lib/db/schema'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { cenaBezDph } from '@/lib/kalkulacia/dph-cennika'
import type { DefiniciaKonfiguratora, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { menoModulu } from '../naplnenie/pomocnik'
import { hodnotaAuditu, zapisAudit, type ZaznamAuditu } from '../audit'
import { aktivneDefinicieDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from '../definicie'
import { doplnMjPoloziek } from '../definicie-seed'
import { ulozDefiniciuDb } from '../../sprava/definicie'
import { popisCenyZadavatela } from './ceny'
import { DOPLNENIE_K25, OPERACIA_DOPLNENIA } from './k25'
import type { CenaDoplnenia, DoplnenieModulu, PolozkaDoplnenia, VysledokDoplnenia, VysledokDoplneniaModulu } from './typy'
import { ChybaDoplnenia, upravSOverenim } from './uprava'

function prazdnyVysledok(kod: string): VysledokDoplneniaModulu {
  return {
    kod,
    reviziaPred: null,
    reviziaPo: null,
    novaRevizia: false,
    pocty: { kroky: 0, dlazdice: 0, parametre: 0, volby: 0, riadky: 0, polia: 0 },
    zmenene: [],
    nechane: [],
    zmazane: [],
    vynechane: [],
    novePolozky: 0,
    cenyPrikladu: 0,
    cenyZadavatela: 0,
    doplneneMj: 0,
    pozor: [],
  }
}

type Kontext = { ktoId: string | null; sadzba: Cislo; dnes: string }

/**
 * Doplní obsah k25 do aktívnych definícií (v transakcii volajúceho). `doplnenia` = čo doplniť (predvolene
 * `DOPLNENIE_K25`; testy dajú vlastné).
 */
export async function doplnObsah(tx: DbAleboTransakcia, moznosti: { ktoId?: string | null; doplnenia?: readonly DoplnenieModulu[] } = {}): Promise<VysledokDoplnenia> {
  const [n] = await tx.select({ sadzba: nastavenia.predvolenaSadzbaDph }).from(nastavenia).where(eq(nastavenia.id, 1))
  const k: Kontext = { ktoId: moznosti.ktoId ?? null, sadzba: n ? d(n.sadzba).toFixed() : '0.23', dnes: dnesnyDatum() }
  const moduly: VysledokDoplneniaModulu[] = []
  for (const doplnenie of moznosti.doplnenia ?? DOPLNENIE_K25) {
    const v = prazdnyVysledok(doplnenie.kod)
    try {
      // úložný bod: chyba jedného konfigurátora vráti iba jeho zápisy
      await tx.transaction((sp) => doplnModul(sp, doplnenie, k, v))
    } catch (chyba) {
      const nova = prazdnyVysledok(doplnenie.kod)
      nova.reviziaPred = v.reviziaPred
      nova.reviziaPo = v.reviziaPred
      nova.pozor.push(`doplnenie sa nespravilo – ${chyba instanceof Error ? chyba.message.split('\n')[0] : String(chyba)}`)
      moduly.push(nova)
      continue
    }
    moduly.push(v)
  }
  return { moduly }
}

type PolozkaCennika = { id: Uuid; nazov: string; aktivna: boolean; mj: string; poradie: number }

/** Položky cenníka plánu: názov → id (null = archivovaná – nepoužije sa) a ktoré sa majú založiť. */
async function polozkyPlanu(tx: DbAleboTransakcia, kod: string, polozky: readonly PolozkaDoplnenia[], v: VysledokDoplneniaModulu) {
  const cennik: PolozkaCennika[] = (
    await tx.select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, aktivna: katalogPolozka.aktivna, mj: katalogPolozka.mj, poradie: katalogPolozka.poradie }).from(katalogPolozka).where(eq(katalogPolozka.modulKod, kod))
  ).sort((a, b) => (a.id < b.id ? -1 : 1))
  const podlaId = new Map(cennik.map((p) => [p.id, p]))
  const aktivna = (nazov: string) => cennik.find((p) => p.aktivna && p.nazov.trim() === nazov.trim())
  const archivovana = (nazov: string) => cennik.find((p) => !p.aktivna && p.nazov.trim() === nazov.trim())
  // položky, ktoré založilo skoršie doplnenie (aj keď ich správca medzitým premenoval)
  const zalozene = new Map<string, Uuid>()
  for (const r of await tx
    .select({ id: auditLog.entitaId, nova: auditLog.novaHodnota })
    .from(auditLog)
    .where(and(eq(auditLog.operacia, OPERACIA_DOPLNENIA), eq(auditLog.entita, 'katalog_polozka'), isNull(auditLog.pole)))) {
    const h = r.nova as { nazov?: unknown; modulKod?: unknown } | null
    if (h && h.modulKod === kod && typeof h.nazov === 'string' && !zalozene.has(h.nazov)) zalozene.set(h.nazov, r.id)
  }
  const ids = new Map<string, Uuid | null>()
  const nove = new Map<Uuid, PolozkaDoplnenia>()
  const pouzite = new Map<Uuid, PolozkaDoplnenia>()
  for (const p of polozky) {
    const mena = [p.nazov, ...(p.hladaj ?? [])]
    const existujuca = mena.map(aktivna).find((x) => x !== undefined)
    if (existujuca) {
      ids.set(p.nazov, existujuca.id)
      pouzite.set(existujuca.id, p)
      continue
    }
    const skor = zalozene.get(p.nazov)
    const skorPolozka = skor === undefined ? undefined : podlaId.get(skor)
    if (skorPolozka?.aktivna) {
      ids.set(p.nazov, skorPolozka.id)
      pouzite.set(skorPolozka.id, p)
      continue
    }
    if (skorPolozka || mena.some((m) => archivovana(m))) {
      ids.set(p.nazov, null)
      v.pozor.push(`položka cenníka „${p.nazov}“ je archivovaná – riadok ostal bez ceny`)
      continue
    }
    const id = crypto.randomUUID()
    ids.set(p.nazov, id)
    nove.set(id, p)
  }
  return {
    kat: (nazov: string): Uuid | null => (ids.has(nazov) ? (ids.get(nazov) as Uuid | null) : (aktivna(nazov)?.id ?? null)),
    nove,
    pouzite,
    poradie: cennik.reduce((m, p) => Math.max(m, p.poradie), 0),
  }
}

/** Stopa konfigurátora: text všetkých jeho revízií a záznamov Histórie zmien k nim; a či už doplnenie mal. */
async function stopaModulu(tx: DbAleboTransakcia, kod: string): Promise<{ stopa: string; spracovany: boolean }> {
  const revizie = await tx.select({ id: konfiguratorDefinicia.id, dokument: konfiguratorDefinicia.dokument }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, kod))
  const ids = revizie.map((r) => r.id)
  const zaznamy =
    ids.length === 0
      ? []
      : await tx
          .select({ stara: auditLog.staraHodnota, nova: auditLog.novaHodnota, operacia: auditLog.operacia })
          .from(auditLog)
          .where(and(eq(auditLog.entita, 'konfigurator_definicia'), inArray(auditLog.entitaId, ids)))
  const casti = [...revizie.map((r) => JSON.stringify(r.dokument)), ...zaznamy.map((z) => `${JSON.stringify(z.stara)} ${JSON.stringify(z.nova)}`)]
  return { stopa: casti.join('\n'), spracovany: zaznamy.some((z) => z.operacia === OPERACIA_DOPLNENIA) }
}

/** Aktívne definície ostatných konfigurátorov (zdroje overenia). */
async function ineDefinicie(tx: DbAleboTransakcia, kod: string): Promise<Record<string, DefiniciaKonfiguratora>> {
  const aktivne = Object.entries(await aktivneDefinicieDb(tx)).filter(([x]) => x !== kod)
  const defs = await nacitajDefinicie(
    tx,
    aktivne.map(([, id]) => id),
  )
  return Object.fromEntries(aktivne.flatMap(([x, id]) => (defs[id] ? [[x, defs[id]]] : [])))
}

/** Záznam ceny podľa plánu (null = bez ceny). Cena zadávateľa s DPH sa uloží bez DPH (`cenaBezDph`, B4). */
function zaznamCeny(c: CenaDoplnenia, k: Kontext) {
  if (c.druh === 'bez') return null
  if (c.druh === 'priklad') return { platnostOd: k.dnes, nakupMj: c.nakup, predajMj: null, cennikovaCena: null, rabat: null, zdroj: 'rucne' as const, zdrojPopis: POPIS_PRIKLADU_CENY }
  return { platnostOd: k.dnes, nakupMj: null, predajMj: null, cennikovaCena: cenaBezDph(c.sDph, k.sadzba), rabat: '0', zdroj: 'rucne' as const, zdrojPopis: popisCenyZadavatela(c.sDph) }
}

/**
 * Cena do AuditLogu: pri cene zadávateľa s DPH aj to, čo zadal (ako cena zadaná s DPH v Správe – B4, `ZadanaSDph`):
 * História zmien ukáže „cenník 3,3333 € · zadané 4,10 € s DPH“.
 */
function auditCeny(c: NonNullable<ReturnType<typeof zaznamCeny>>, cena: CenaDoplnenia, k: Kontext) {
  return cena.druh === 'cennikSDph' ? { ...c, sDph: { sadzba: k.sadzba, nakupMj: null, cennikovaCena: cena.sDph } } : c
}

async function doplnModul(tx: DbAleboTransakcia, doplnenie: DoplnenieModulu, k: Kontext, v: VysledokDoplneniaModulu): Promise<void> {
  const kod = doplnenie.kod
  const audit: ZaznamAuditu[] = []
  const zaznam = (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown): ZaznamAuditu => ({
    ktoId: k.ktoId,
    zakazkaId: null,
    verziaId: null,
    entita,
    entitaId,
    pole,
    staraHodnota: hodnotaAuditu(stara),
    novaHodnota: hodnotaAuditu(nova),
    zdroj: 'system',
    operacia: OPERACIA_DOPLNENIA,
  })

  const aktivnaId = (await aktivneDefinicieDb(tx, [kod]))[kod]
  if (!aktivnaId) {
    v.pozor.push('konfigurátor nemá dlaždice v Správe – nedoplnené')
    return
  }
  const [rev] = await tx.select({ revizia: konfiguratorDefinicia.revizia }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, aktivnaId))
  const def = (await nacitajDefinicie(tx, [aktivnaId]))[aktivnaId]
  v.reviziaPred = rev?.revizia ?? null
  v.reviziaPo = v.reviziaPred
  if (!def) {
    v.pozor.push('uložená podoba konfigurátora sa nedá načítať – nedoplnené')
    return
  }

  const p = await polozkyPlanu(tx, kod, doplnenie.polozky, v)
  const plan = doplnenie.plan({ kat: p.kat })
  const ine = await ineDefinicie(tx, kod)
  let u
  try {
    u = upravSOverenim(def, plan, await stopaModulu(tx, kod), (x) => {
      const o = overDefiniciu(x, { zdroje: ine })
      return o.ok ? [] : o.chyby
    })
  } catch (chyba) {
    if (chyba instanceof ChybaDoplnenia) throw new Error(`definícia neprešla overením: ${chyba.message}`)
    throw chyba
  }
  v.zmenene = u.zmenene
  v.nechane = u.nechane
  v.zmazane = u.zmazane
  v.vynechane = u.vynechane
  for (const x of u.pridane) {
    if (x.druh === 'krok') v.pocty.kroky++
    else if (x.druh === 'dlazdica') v.pocty.dlazdice++
    else if (x.druh === 'parameter') v.pocty.parametre++
    else if (x.druh === 'volba') v.pocty.volby++
    else if (x.druh === 'sucast') v.pocty.riadky++
    else v.pocty.polia++
  }

  // položky cenníka: nové iba tie, ktoré výsledná definícia používa (a katalóg bez ceny – tvarovky)
  const vDefinicii = new Set(katalogyDefinicie(u.definicia))
  let poradie = p.poradie
  const naCenu: { id: Uuid; p: PolozkaDoplnenia }[] = []
  for (const [id, polozka] of p.nove) {
    if (!vDefinicii.has(id) && polozka.cena.druh !== 'bez') continue
    const hodnoty = { nazov: polozka.nazov, mj: polozka.mj, modulKod: kod, sekcia: polozka.sekcia, poradie: ++poradie }
    await tx.insert(katalogPolozka).values({ id, ...hodnoty, zmenilId: k.ktoId })
    audit.push(zaznam('katalog_polozka', id, null, null, hodnoty))
    v.novePolozky++
    naCenu.push({ id, p: polozka })
  }
  // existujúce položky plánu, ktoré definícia používa – cena iba tým bez akéhokoľvek záznamu ceny
  for (const [id, polozka] of p.pouzite) if (vDefinicii.has(id)) naCenu.push({ id, p: polozka })
  const sCenou = await idsSCenou(
    tx,
    naCenu.map((x) => x.id),
  )
  for (const { id, p: polozka } of naCenu) {
    const c = zaznamCeny(polozka.cena, k)
    if (c === null || sCenou.has(id)) continue
    sCenou.add(id)
    await tx.insert(katalogCena).values({ katalogPolozkaId: id, ...c, vytvorilId: k.ktoId })
    audit.push(zaznam('katalog_polozka', id, 'cena', null, auditCeny(c, polozka.cena, k)))
    if (polozka.cena.druh === 'priklad') v.cenyPrikladu++
    else v.cenyZadavatela++
  }

  if (u.pridane.length > 0 || u.zmenene.length > 0) {
    const ulozene = await ulozDefiniciuDb(tx, kod, u.definicia, { ktoId: k.ktoId, zdroj: 'system', operacia: OPERACIA_DOPLNENIA }, undefined, {
      zachovatStarsiuReviziu: true,
    })
    v.reviziaPo = ulozene.revizia
    v.novaRevizia = ulozene.novaRevizia
    for (const x of ulozene.varovania) v.pozor.push(x)
  }
  v.doplneneMj = await doplnMjPoloziek(tx, u.definicia, audit, zaznam, k.ktoId)

  // nová cena zadávateľa existujúcej položky riadku – iba keď má dnes cenu „príklad“
  for (const nc of doplnenie.noveCeny ?? []) {
    const dl = u.definicia.kroky.flatMap((x) => [...x.dlazdice, ...(x.detaily?.dlazdice ?? [])]).find((x) => x.id === nc.dlazdica)
    const s = dl?.sucasti.find((x) => x.id === nc.sucast)
    if (s?.cena.druh !== 'katalog') continue
    const id = s.cena.katalog
    const ceny = await tx.select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id))
    const teraz = aktualnaCena(
      ceny.map((c) => ({ ...c, vytvorene: c.vytvorene.toISOString() })),
      k.dnes,
    )
    if (!teraz || teraz.zdroj !== 'rucne' || teraz.zdrojPopis !== POPIS_PRIKLADU_CENY) continue
    const cena: CenaDoplnenia = { druh: 'cennikSDph', sDph: nc.sDph }
    const c = zaznamCeny(cena, k)!
    // čas zápisu za cenou „príklad“ – tá mohla vzniknúť v tej istej transakcii (nová inštalácia: naplnenie a doplnenie
    // naraz, rovnaký `now()`); inak by o platnej cene rozhodlo náhodné id (`aktualnaCena`)
    await tx.insert(katalogCena).values({ katalogPolozkaId: id, ...c, vytvorilId: k.ktoId, vytvorene: sql`clock_timestamp()` })
    audit.push(zaznam('katalog_polozka', id, 'cena', { nakupMj: teraz.nakupMj, cennikovaCena: teraz.cennikovaCena, rabat: teraz.rabat }, auditCeny(c, cena, k)))
    v.cenyZadavatela++
  }
  await zapisAudit(tx, audit)
}

/** Id položiek, ktoré majú aspoň jeden záznam ceny. */
async function idsSCenou(tx: DbAleboTransakcia, ids: readonly Uuid[]): Promise<Set<Uuid>> {
  if (ids.length === 0) return new Set()
  return new Set((await tx.selectDistinct({ id: katalogCena.katalogPolozkaId }).from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, [...new Set(ids)]))).map((r) => r.id))
}

// ---------------------------------------------------------------------------------------------------------------
// Výpis
// ---------------------------------------------------------------------------------------------------------------

const tvar = (n: number, a: string, b: string, c: string) => (n === 1 ? a : n >= 2 && n <= 4 ? b : c)

/** Niečo sa doplnilo alebo zmenilo (definícia, cenník, ceny, MJ). */
export function doplneneNieco(m: VysledokDoplneniaModulu): boolean {
  const p = m.pocty
  return p.kroky + p.dlazdice + p.parametre + p.volby + p.riadky + p.polia + m.zmenene.length + m.novePolozky + m.cenyPrikladu + m.cenyZadavatela + m.doplneneMj > 0
}

/**
 * Riadky výpisu doplnenia po konfigurátoroch („doplnenie k25: 02 Stavba – materiál revízia 1 → 2: +2 dlaždice, +9 riadkov,
 * 8 hodnôt zmenených, 1 nechaná (zmenil správca) …“); bez zmeny „doplnenie k25: nič nebolo treba doplniť“.
 */
export function popisDoplnenia(v: VysledokDoplnenia): string[] {
  const riadky: string[] = []
  for (const m of v.moduly) {
    const meno = menoModulu(m.kod)
    for (const x of m.pozor) riadky.push(`POZOR: doplnenie k25: ${meno}: ${x}`)
    if (!doplneneNieco(m)) continue
    const p = m.pocty
    const casti = [
      p.kroky > 0 ? `+${p.kroky} ${tvar(p.kroky, 'krok', 'kroky', 'krokov')}` : '',
      p.dlazdice > 0 ? `+${p.dlazdice} ${tvar(p.dlazdice, 'dlaždica', 'dlaždice', 'dlaždíc')}` : '',
      p.parametre > 0 ? `+${p.parametre} ${tvar(p.parametre, 'parameter', 'parametre', 'parametrov')}` : '',
      p.volby > 0 ? `+${p.volby} ${tvar(p.volby, 'voľba', 'voľby', 'volieb')}` : '',
      p.riadky > 0 ? `+${p.riadky} ${tvar(p.riadky, 'riadok', 'riadky', 'riadkov')}` : '',
      p.polia > 0 ? `+${p.polia} ${tvar(p.polia, 'nastavenie', 'nastavenia', 'nastavení')}` : '',
      m.zmenene.length > 0 ? `${m.zmenene.length} ${tvar(m.zmenene.length, 'hodnota zmenená', 'hodnoty zmenené', 'hodnôt zmenených')}` : '',
      m.nechane.length > 0 ? `${m.nechane.length} ${tvar(m.nechane.length, 'nechaná', 'nechané', 'nechaných')} (zmenil správca)` : '',
      m.novePolozky > 0 ? `${m.novePolozky} ${tvar(m.novePolozky, 'nová položka', 'nové položky', 'nových položiek')} cenníka` : '',
      m.cenyPrikladu > 0 ? `ceny „príklad“: ${m.cenyPrikladu}` : '',
      m.cenyZadavatela > 0 ? `ceny zo zadávateľovho cenníka: ${m.cenyZadavatela}` : '',
      m.doplneneMj > 0 ? `doplnené MJ: ${m.doplneneMj}` : '',
    ].filter((x) => x !== '')
    const revizia = m.reviziaPred === null ? '' : m.reviziaPo !== null && m.reviziaPo !== m.reviziaPred ? ` revízia ${m.reviziaPred} → ${m.reviziaPo}` : ` revízia ${m.reviziaPred}`
    riadky.push(`doplnenie k25: ${meno}${revizia}: ${casti.join(', ')}`)
    for (const x of m.zmenene) riadky.push(`  zmenené: ${x}`)
    for (const x of m.nechane) riadky.push(`  nechané (zmenil správca): ${x}`)
    for (const x of m.zmazane) riadky.push(`  nepridané (zmazal správca): ${x}`)
    for (const x of m.vynechane) riadky.push(`  ${x}`)
  }
  for (const m of v.moduly) {
    if (doplneneNieco(m)) continue
    for (const x of m.nechane) riadky.push(`doplnenie k25: ${menoModulu(m.kod)}: nechané (zmenil správca): ${x}`)
    for (const x of m.vynechane) riadky.push(`doplnenie k25: ${menoModulu(m.kod)}: ${x}`)
  }
  if (!v.moduly.some(doplneneNieco)) riadky.push('doplnenie k25: nič nebolo treba doplniť')
  return riadky
}

/** Či sa v doplnení niečo zmenilo (pre testy a výpis skriptu). */
export function nicNebolo(v: VysledokDoplnenia): boolean {
  return !v.moduly.some(doplneneNieco)
}
