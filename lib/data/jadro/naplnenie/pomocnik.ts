/**
 * Spoločný pomocník naplnenia konfigurátorov 06 – 18 (docs/KOLO-K17.md K5, U25; zjednotené J-N1-8, J-N2-7, J-N3-8,
 * N4 „naplnDefiniciuModulu“). Volá ho `naplnSpravu` po 01 – 05 v tej istej transakcii nad registrom
 * (`register.ts`). Modul, ktorý už má akúkoľvek revíziu, sa nepreplní (aj keby ju Admin zmenil).
 *
 * **Dvojprechod** (najprv definície všetkých modulov, potom krížové odkazy):
 * 1. bez zápisu: nové položky dostanú id vopred (`crypto.randomUUID`), definície všetkých plnených modulov sa zložia
 *    nad cenníkom (`kat(…)` vidí položky firmy aj nové položky ktoréhokoľvek modulu);
 * 2. každá definícia musí prejsť `overDefiniciu` bez zdrojov (inak je chyba v jej dátach – naplnenie zlyhá s hláškou,
 *    nič sa nezapíše) a potom so `zdroje` = aktívne definície ostatných modulov z databázy **a** definície ostatných
 *    modulov plnených v tom istom behu – krížové odkazy (12 ↔ 13, 06 ← 13, 10 ← 04, 18 ← všetky) tak vidia cieľ bez
 *    ohľadu na poradie a cyklus nevadí. Odporúčanie z iného konfigurátora a prepojenie dlaždice, ktoré so zdrojmi
 *    neprejde (Admin zmenil 01 …), sa vynechá a zapíše (`vynechane`); ostatné krížové odkazy vynechá `vynechaj`
 *    riadku registra. Čo ani potom neprejde, je chyba naplnenia (ako 01 – 05: transakcia sa vráti, nasadenie zastaví);
 * 3. zápis po moduloch v poradí čísel: nové položky, ceny (príklad / firmy iba položkám bez záznamu ceny), značky
 *    šablón miestností (iba pridať), revízia 1, `nastavenie_modulu.definicia_id`, vlastné prirážky (iba definícia
 *    s `predajZCennika`, po založení nových položiek a cien – `doplnVlastnePrirazky`), `doplnMjPoloziek`.
 *
 * Existujúcu cenu, položku, názov, MJ, údaje, prirážku ani nastavenie firmy nikdy neprepíše; každý zápis ide do
 * AuditLogu so zdrojom `system` (záznamy vracia volajúcemu).
 */
import { and, eq, inArray } from 'drizzle-orm'
import { dnesnyDatum } from '@/lib/cennik/cena'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import type { DefiniciaKonfiguratora, Dlazdica, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu, type ChybaDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { cisloNaDveMiesta, modulPodlaKodu } from '@/lib/moduly'
import type { ZaznamAuditu } from '../audit'
import { aktivneDefinicieDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from '../definicie'
import { bezPrepojenia, doplnMjPoloziek, doplnVlastnePrirazky, type Zaznam } from '../definicie-seed'
import type { ChybajucaPolozka, NaplnenieModulu, NovaPolozkaModulu, OdkazyNaplnenia, VysledokModulov, VysledokModulu } from './typy'

/** Najnižšie číslo modulu, ktorý sa plní cez register (01 – 05 majú vlastné `naplnDefiniciu01` … `05`). */
const PRVY_MODUL_REGISTRA = 6

/** „07 Okná“ – meno konfigurátora vo výstupe naplnenia (neznámy kód = kód). */
export function menoModulu(kod: string): string {
  const m = modulPodlaKodu(kod)
  return m ? `${cisloNaDveMiesta(m.cislo)} ${m.nazov}` : kod
}

const cisloModulu = (kod: string) => modulPodlaKodu(kod)?.cislo ?? Number.MAX_SAFE_INTEGER

/**
 * Register musí mať každý modul najviac raz, iba známe kódy 06 – 18 (01 – 05 sa plnia samy). Chyba = programátorská
 * (riadok registra), nie dáta firmy.
 */
export function overRegister(register: readonly NaplnenieModulu[]): void {
  const videne = new Set<string>()
  for (const r of register) {
    const m = modulPodlaKodu(r.kod)
    if (!m) throw new Error(`Register naplnení: neznámy konfigurátor „${r.kod}“.`)
    if (m.cislo < PRVY_MODUL_REGISTRA) throw new Error(`Register naplnení: konfigurátor ${menoModulu(r.kod)} sa plní sám (naplnDefinicie), do registra nepatrí.`)
    if (videne.has(r.kod)) throw new Error(`Register naplnení: konfigurátor ${menoModulu(r.kod)} je v registri dvakrát.`)
    videne.add(r.kod)
  }
}

/** Prázdny výsledok jedného modulu. */
export function prazdnyVysledokModulu(): VysledokModulu {
  return { novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] }
}

const klucPolozky = (modul: string, nazov: string) => `${modul}\u0000${nazov.trim()}`

/** Cesty chýb overenia → odporúčanie (krok, index) a dlaždica s prepojením (id); ostatné cesty = neznáme. */
function rozdelCesty(def: DefiniciaKonfiguratora, cesty: readonly string[]) {
  const odporucania = new Set<string>()
  const prepojenia = new Set<string>()
  const nezname: string[] = []
  for (const c of cesty) {
    const o = /^kroky\.(\d+)\.odporucania\.(\d+)(?:\.|$)/.exec(c)
    if (o && def.kroky[Number(o[1])]?.odporucania[Number(o[2])]?.zKonfiguratora) {
      odporucania.add(`${o[1]}.${o[2]}`)
      continue
    }
    const p = /^kroky\.(\d+)\.(detaily\.)?dlazdice\.(\d+)\.prepojenie(?:\.|$)/.exec(c)
    const krok = p ? def.kroky[Number(p[1])] : undefined
    const dl: Dlazdica | undefined = p && krok ? (p[2] ? krok.detaily?.dlazdice : krok.dlazdice)?.[Number(p[3])] : undefined
    if (dl?.prepojenie) {
      prepojenia.add(dl.id)
      continue
    }
    nezname.push(c)
  }
  return { odporucania, prepojenia, nezname }
}

/**
 * Vynechá krížové odkazy, na ktoré ukazujú cesty chýb overenia so zdrojmi: odporúčanie z iného konfigurátora
 * (`kroky.N.odporucania.M`) a prepojenie dlaždice (`….dlazdice.M.prepojenie` – aj návrhy a štarty „podľa prepojenia“
 * tej dlaždice, `bezPrepojenia`). Vráti definíciu, vety o vynechanom a cesty, ktoré nepozná (tie rieši `vynechaj`
 * riadku registra).
 */
export function vynechajOdkazy(def: DefiniciaKonfiguratora, cesty: readonly string[]): { definicia: DefiniciaKonfiguratora; vynechane: string[]; nezname: string[] } {
  const { odporucania, prepojenia, nezname } = rozdelCesty(def, cesty)
  const vynechane: string[] = []
  for (const [ki, k] of def.kroky.entries()) {
    for (const [oi, o] of k.odporucania.entries()) if (odporucania.has(`${ki}.${oi}`)) vynechane.push(`odporúčanie „${o.text}“`)
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      if (dl.prepojenie && prepojenia.has(dl.id)) vynechane.push(`prepojenie dlaždice „${dl.nazov}“ na konfigurátor ${menoModulu(dl.prepojenie.modul)}`)
    }
  }
  let definicia: DefiniciaKonfiguratora = {
    ...def,
    kroky: def.kroky.map((k, ki) => ({ ...k, odporucania: k.odporucania.filter((_, oi) => !odporucania.has(`${ki}.${oi}`)) })),
  }
  if (prepojenia.size > 0) definicia = bezPrepojenia(definicia, prepojenia)
  return { definicia, vynechane, nezname }
}

/** Chyby overenia do hlášky („kroky.0.dlazdice.1: …; …“). */
const textChyb = (chyby: readonly ChybaDefinicie[]) => chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('; ')

type PolozkaIndexu = { id: Uuid; sekcia: string; mj: string; nova: boolean }

/** Plán naplnenia jedného modulu (1. a 2. prechod, bez zápisu). */
type Plan = {
  n: NaplnenieModulu
  /** všetky položky z `novePolozky` s id (nové aj rovnomenné existujúce) a či sa zakladajú */
  nove: { p: NovaPolozkaModulu; id: Uuid; zalozit: boolean }[]
  chybajuce: Map<string, ChybajucaPolozka>
  definicia: DefiniciaKonfiguratora
  vynechane: string[]
}

/**
 * Naplní moduly registra, ktoré ešte nemajú žiadnu revíziu definície (v transakcii volajúceho). Vráti výsledok
 * po moduloch (iba moduly, ktorým sa založila revízia 1) v poradí ich čísel.
 */
export async function naplnModuly(
  tx: DbAleboTransakcia,
  register: readonly NaplnenieModulu[],
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<VysledokModulov> {
  overRegister(register)
  if (register.length === 0) return {}
  const kody = register.map((r) => r.kod)
  const sReviziou = new Set(
    (await tx.selectDistinct({ kod: konfiguratorDefinicia.modulKod }).from(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.modulKod, kody))).map((r) => r.kod),
  )
  const naplnit = register.filter((r) => !sReviziou.has(r.kod)).sort((a, b) => cisloModulu(a.kod) - cisloModulu(b.kod))
  if (naplnit.length === 0) return {}

  // cenník: aktívne položky všetkých modulov podľa (modul, názov po trim()) – pri zhode najmenšie id
  const cennik = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, modulKod: katalogPolozka.modulKod, sekcia: katalogPolozka.sekcia, mj: katalogPolozka.mj })
    .from(katalogPolozka)
    .where(eq(katalogPolozka.aktivna, true))
  const index = new Map<string, PolozkaIndexu>()
  for (const p of [...cennik].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const k = klucPolozky(p.modulKod ?? '', p.nazov)
    if (!index.has(k)) index.set(k, { id: p.id, sekcia: p.sekcia, mj: p.mj, nova: false })
  }

  // aktívne definície ostatných modulov z databázy (01 – 05 a moduly registra naplnené skôr)
  const aktivne = await aktivneDefinicieDb(tx)
  const nacitane = await nacitajDefinicie(tx, Object.values(aktivne))
  const zDatabazy: Record<string, DefiniciaKonfiguratora> = {}
  for (const [kod, id] of Object.entries(aktivne)) if (nacitane[id]) zDatabazy[kod] = nacitane[id]
  const okrem = (zaznamy: Readonly<Record<string, DefiniciaKonfiguratora>>, kod: string) => Object.fromEntries(Object.entries(zaznamy).filter(([k]) => k !== kod))

  // 1. prechod (bez zápisu): nové položky všetkých modulov dostanú id, potom sa zložia definície
  const nove = new Map<string, Plan['nove']>()
  for (const n of naplnit) {
    const zoznam: Plan['nove'] = []
    for (const p of n.novePolozky ?? []) {
      const k = klucPolozky(n.kod, p.nazov)
      const existujuca = index.get(k)
      if (existujuca) {
        zoznam.push({ p, id: existujuca.id, zalozit: false })
        continue
      }
      const id = crypto.randomUUID()
      index.set(k, { id, sekcia: p.sekcia, mj: p.mj, nova: true })
      zoznam.push({ p: { ...p, nazov: p.nazov.trim() }, id, zalozit: true })
    }
    nove.set(n.kod, zoznam)
  }
  const plany: Plan[] = naplnit.map((n) => {
    const chybajuce = new Map<string, ChybajucaPolozka>()
    const k: OdkazyNaplnenia = {
      kat: (nazov, modul = n.kod) => {
        const p = index.get(klucPolozky(modul, nazov))
        if (p) return p.id
        chybajuce.set(klucPolozky(modul, nazov), { modul, nazov: nazov.trim() })
        return null
      },
      sekcia: (nazov) => index.get(klucPolozky(n.kod, nazov))?.sekcia || null,
      mj: (nazov) => index.get(klucPolozky(n.kod, nazov))?.mj || null,
      definicie: okrem(zDatabazy, n.kod),
    }
    const definicia = n.definicia(k)
    if (definicia.modulKod !== n.kod) throw new Error(`Register naplnení: definícia konfigurátora ${menoModulu(n.kod)} má kód „${definicia.modulKod}“.`)
    return { n, nove: nove.get(n.kod) as Plan['nove'], chybajuce, definicia, vynechane: [] }
  })

  // 2. prechod: overenie bez zdrojov (dáta definície), potom so zdrojmi – databáza a ostatné plnené moduly
  const zdrojePre = (kod: string) => ({ ...okrem(zDatabazy, kod), ...Object.fromEntries(plany.filter((p) => p.n.kod !== kod).map((p) => [p.n.kod, p.definicia])) })
  for (const plan of plany) {
    const bez = overDefiniciu(plan.definicia)
    if (!bez.ok) throw new Error(`Definícia ${menoModulu(plan.n.kod)} neprešla overením: ${textChyb(bez.chyby)}`)
    const so = overDefiniciu(plan.definicia, { zdroje: zdrojePre(plan.n.kod) })
    if (so.ok) continue
    const v = vynechajOdkazy(plan.definicia, so.chyby.map((c) => c.cesta))
    let definicia = v.definicia
    const vynechane = [...v.vynechane]
    if (v.nezname.length > 0 && plan.n.vynechaj) {
      const vlastne = plan.n.vynechaj(definicia, v.nezname)
      definicia = vlastne.definicia
      vynechane.push(...vlastne.vynechane)
    }
    plan.definicia = definicia
    plan.vynechane = vynechane
  }
  // nad tým, čo sa naozaj zapíše (aj ostatné moduly už bez vynechaných odkazov)
  for (const plan of plany) {
    const so = overDefiniciu(plan.definicia, { zdroje: zdrojePre(plan.n.kod) })
    if (!so.ok) throw new Error(`Definícia ${menoModulu(plan.n.kod)} neprešla overením s ostatnými konfigurátormi: ${textChyb(so.chyby)}`)
    plan.definicia = so.definicia
  }

  // 3. zápis po moduloch
  const vysledok: VysledokModulov = {}
  for (const plan of plany) vysledok[plan.n.kod] = await zapisModul(tx, plan, index, audit, zaznam, ktoId)
  return vysledok
}

async function zapisModul(
  tx: DbAleboTransakcia,
  plan: Plan,
  index: ReadonlyMap<string, PolozkaIndexu>,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<VysledokModulu> {
  const kod = plan.n.kod
  const v = prazdnyVysledokModulu()
  const dnes = dnesnyDatum()

  // nové položky (sekcia, poradie za poslednou položkou modulu, údaje a prirážka iba novým)
  const zalozit = plan.nove.filter((x) => x.zalozit)
  if (zalozit.length > 0) {
    const existujuce = await tx.select({ poradie: katalogPolozka.poradie }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, kod), eq(katalogPolozka.aktivna, true)))
    let poradie = existujuce.reduce((m, p) => Math.max(m, p.poradie), 0)
    for (const { p, id } of zalozit) {
      const hodnoty = {
        nazov: p.nazov,
        mj: p.mj,
        modulKod: kod,
        sekcia: p.sekcia,
        poradie: ++poradie,
        ...(p.udaje && Object.keys(p.udaje).length > 0 ? { udaje: { ...p.udaje } } : {}),
        ...(p.vlastnaPrirazka !== undefined ? { vlastnaPrirazka: p.vlastnaPrirazka } : {}),
      }
      await tx.insert(katalogPolozka).values({ id, ...hodnoty, zmenilId: ktoId })
      audit.push(zaznam('katalog_polozka', id, null, null, hodnoty))
      v.novePolozky++
    }
  }

  // ceny iba položkám bez akéhokoľvek záznamu ceny – cena firmy sa nikdy neprepíše
  const priklady = Object.entries(plan.n.priklady ?? {}).flatMap(([nazov, c]) => {
    const p = index.get(klucPolozky(kod, nazov))
    if (!p) plan.chybajuce.set(klucPolozky(kod, nazov), { modul: kod, nazov: nazov.trim() })
    return p ? [{ nazov: nazov.trim(), id: p.id, cena: { druh: 'priklad' as const, ...c } }] : []
  })
  const sCenou = await idsSCenou(tx, [...plan.nove.map((x) => x.id), ...priklady.map((x) => x.id)])
  const naCenu = [...plan.nove.map((x) => ({ nazov: x.p.nazov, id: x.id, cena: x.p.cena })), ...priklady].sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk') || (a.id < b.id ? -1 : 1))
  for (const { id, cena } of naCenu) {
    if (sCenou.has(id)) continue
    sCenou.add(id)
    const zaznamCeny =
      cena.druh === 'priklad'
        ? { platnostOd: dnes, nakupMj: cena.nakup, predajMj: cena.predaj, cennikovaCena: null, rabat: null, zdroj: 'rucne' as const, zdrojPopis: POPIS_PRIKLADU_CENY }
        : { platnostOd: dnes, nakupMj: cena.nakup, predajMj: cena.predaj, cennikovaCena: cena.cennikovaCena ?? null, rabat: cena.rabat ?? null, zdroj: 'import' as const, zdrojPopis: cena.zdrojPopis }
    await tx.insert(katalogCena).values({ katalogPolozkaId: id, ...zaznamCeny, vytvorilId: ktoId })
    audit.push(zaznam('katalog_polozka', id, 'cena', null, zaznamCeny))
    if (cena.druh === 'priklad') v.cenyPrikladu++
    else v.cenyFirmy++
  }

  // značky šablónam miestností podľa názvu (iba pridať; premenovaná šablóna = nič); miestnosti zákaziek sa nemenia
  const znacky = Object.entries(plan.n.znackySablon ?? {})
  if (znacky.length > 0) {
    const sablony = await tx.select({ id: sablonaMiestnosti.id, nazov: sablonaMiestnosti.nazov, znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti)
    for (const s of [...sablony].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const pridat = [...new Set(znacky.filter(([nazov]) => nazov.trim().toLowerCase() === s.nazov.trim().toLowerCase()).flatMap(([, z]) => z))].filter((z) => !s.znacky.includes(z))
      if (pridat.length === 0) continue
      const nove = [...s.znacky, ...pridat]
      await tx.update(sablonaMiestnosti).set({ znacky: nove, zmenilId: ktoId }).where(eq(sablonaMiestnosti.id, s.id))
      audit.push(zaznam('sablona_miestnosti', s.id, 'znacky', s.znacky, nove))
      v.znackySablon++
    }
  }

  // revízia 1 a ukazovateľ aktívnej definície
  const [zalozena] = await tx
    .insert(konfiguratorDefinicia)
    .values({ modulKod: kod, revizia: 1, format: 1, dokument: plan.definicia as unknown as Record<string, unknown>, vytvorilId: ktoId, zmenilId: ktoId })
    .returning({ id: konfiguratorDefinicia.id })
  const definiciaId = (zalozena as { id: string }).id
  audit.push(zaznam('konfigurator_definicia', definiciaId, null, null, { modulKod: kod, revizia: 1, zdrojovaRevizia: null }))
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
  if (n) await tx.update(nastavenieModulu).set({ definiciaId, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, kod))
  else await tx.insert(nastavenieModulu).values({ modulKod: kod, definiciaId, zmenilId: ktoId })
  audit.push(zaznam('nastavenie_modulu', kod, 'definiciaId', n?.definiciaId ?? null, definiciaId))

  // vlastná prirážka (iba „predaj z cenníka“ – inde ju generátor neberie) – po nových položkách a ich cenách
  if (plan.definicia.predajZCennika === true) v.vlastnePrirazky = await doplnVlastnePrirazky(tx, kod, audit, zaznam, ktoId)
  v.doplneneMj = await doplnMjPoloziek(tx, plan.definicia, audit, zaznam, ktoId)

  v.chybajucePolozky = [...plan.chybajuce.values()].sort((a, b) => cisloModulu(a.modul) - cisloModulu(b.modul) || a.nazov.localeCompare(b.nazov, 'sk'))
  v.vynechane = plan.vynechane
  return v
}

/** Id položiek, ktoré majú aspoň jeden záznam ceny. */
async function idsSCenou(tx: DbAleboTransakcia, ids: readonly Uuid[]): Promise<Set<Uuid>> {
  if (ids.length === 0) return new Set()
  return new Set((await tx.selectDistinct({ id: katalogCena.katalogPolozkaId }).from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, [...new Set(ids)]))).map((r) => r.id))
}

/** Riadky výstupu `db:napln-spravu` pre konfigurátory 06 – 18 (čo sa založilo, chýbajúce položky, vynechané odkazy). */
export function popisModulov(v: VysledokModulov): string[] {
  const riadky: string[] = []
  for (const [kod, m] of Object.entries(v)) {
    const meno = menoModulu(kod)
    const casti = [
      `nové položky cenníka: ${m.novePolozky}`,
      `ceny „príklad“: ${m.cenyPrikladu}`,
      ...(m.cenyFirmy > 0 ? [`ceny firmy: ${m.cenyFirmy}`] : []),
      `vlastná prirážka položkám cenníka: ${m.vlastnePrirazky}`,
      `doplnené merné jednotky položkám cenníka: ${m.doplneneMj}`,
      ...(m.znackySablon > 0 ? [`šablóny miestností s novou značkou: ${m.znackySablon}`] : []),
    ]
    riadky.push(`definícia konfigurátora ${meno}: revízia 1 (${casti.join(', ')})`)
    for (const c of m.chybajucePolozky) {
      riadky.push(`POZOR: konfigurátor ${meno}: položka cenníka „${c.nazov}“ v module ${cisloNaDveMiesta(cisloModulu(c.modul))} nie je – voľba alebo riadok ostali bez nej (doplňte ju v cenníku)`)
    }
    for (const x of m.vynechane) riadky.push(`POZOR: konfigurátor ${meno}: vynechané (v konfigurátore, na ktorý odkazuje, nesedí) – ${x}`)
  }
  return riadky
}
