/**
 * Naplnenie Správy z existujúcej vzorovej zákazky v databáze (`corepack pnpm db:napln-spravu`, pri nasadení hneď po
 * seede; volá ho aj príprava testovacej databázy E2E). Idempotentné – druhé spustenie nič nezmení – a nič ručne
 * zmenené neprepíše:
 *
 * - **cenník** (`katalog_polozka`): `sekcia`, `udaje` (bez miestnosti a interných kľúčov), `poradie` a
 *   `predvolena_vazba` podľa položky vzoru, z ktorej položka cenníka vznikla (prvý výskyt v poradí vzoru; väzba iba
 *   ak ju majú všetky výskyty rovnakú a nie je prerušená). Pole sa doplní, iba ak má predvolenú hodnotu a v AuditLogu
 *   k nemu ešte nie je žiadny záznam (zmena v Správe aj predchádzajúce naplnenie ho zapíšu) – admin, ktorý pole
 *   zámerne vyprázdnil, ho tak späť nedostane.
 * - **odkazy položiek vzoru na cenník**: položka vzoru bez `katalog_polozka_id` sa spáruje ako v seede (modul,
 *   názov a MJ bez ohľadu na veľkosť písmen a okrajové medzery); uzamknutá verzia vzoru sa nemení.
 * - **šablóny sekcií**: sekcie vzoru v jeho poradí, iba pre modul, ktorý ešte nemá žiadnu šablónu (rovnomenné sekcie
 *   – dvakrát „Interiérové dvere“ – sú v šablóne raz: druhá je ďalší výskyt toho istého, nie iný krok).
 * - **merné jednotky**: m², bm, m, ks, set, bal, km, hod, rol, balenia materiálu (vrece, kanister, vedro, plechovka,
 *   kartuša, platňa, sada – konfigurátor 02) a ďalšie značky z cenníka a zákaziek (v číselníku
 *   „m2“ → „m²“, „sety“ → „set“; dáta zákaziek a cenníka sa nemenia), iba chýbajúce značky.
 * - **šablóny miestností**: kódy miestností z údajov položiek vzoru (1.01 …) a z miestností vzoru, iba ak je číselník
 *   prázdny; názov z miestností vzoru, inak prázdny.
 * - **nastavenia konfigurátorov**: 18 modulov (poradie podľa lib/moduly, zobrazené, nepredvybrané v novej zákazke,
 *   predvolená prirážka = prirážka modulu vzoru), iba chýbajúce.
 * - **predvolené texty konfigurátorov** (poznámky, termín, splátky novej zákazky) = poznámky, termín (dohodou s textom
 *   vzoru; dátumy vzoru sa neprenášajú) a splátky modulu vzoru – pole sa doplní, iba ak má predvolenú hodnotu (žiadne
 *   poznámky, termín dohodou bez textu, žiadne splátky) a v AuditLogu k nemu nie je záznam (ako pri cenníku).
 * - **úvodné zostavy konfigurátorov** (`uvodne-zostavy.ts`) z položiek cenníka vzoru – každá iba raz: ak k jej pevnému
 *   id v AuditLogu už je záznam (vložená, upravená alebo zmazaná), nevloží sa znova; chýbajúca položka sa vynechá.
 * - **dynamický konfigurátor 01** (`definicie-seed.ts`): definícia (revízia 1, iba ak 01 nemá žiadnu), 16 položiek
 *   cenníka s cenou „príklad“, značky a rozmery šablón miestností, 7 miestností vzoru (iba ak vzor nemá žiadnu);
 *   **konfigurátor 02 Stavba – materiál** nad aktívnou 01 (revízia 1, iba ak 02 nemá žiadnu): 5 nových položiek,
 *   ceny „príklad“ iba položkám bez ceny; 03 – 05 rovnako (`definicie-seed.ts`).
 * - **konfigurátory 06 – 18** z registra naplnení (`naplnenie/register.ts`, spoločný pomocník `naplnenie/pomocnik.ts`)
 *   po 01 – 05: iba moduly bez revízie, krížové odkazy dvojprechodom.
 * - **doplnenie k25** (`doplnenie/doplnenie.ts`, docs/KOLO-K25.md R9) na koniec: obsah z pripomienok zadávateľa do
 *   aktívnych definícií 01, 02, 03 a 09 (iba pridá podľa id `k25-…`, hodnoty zo zoznamu iba ak ich správca nemenil,
 *   nová revízia cez „Uložiť do Správy“ – zákazky ostanú na svojej). Ktokoľvek volá naplnenie (nasadenie, nová
 *   inštalácia, príprava E2E), dostane aj doplnenie; `doplnenie: false` ho vynechá (testy naplnenia 01 – 18).
 *
 * Všetko v jednej transakcii so zámkom; každý zápis ide do AuditLogu so zdrojom `system` a operáciou
 * `sprava.naplnenie`.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { udajeCennika, znackaMj } from '@/lib/cennik'
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { Databaza, DbAleboTransakcia } from '@/lib/db/klient'
import type { VerziaRozpoctuRiadok } from '@/lib/db/typy'
import type { Rozpocet } from '@/lib/kalkulacia'
import { auditLog, katalogPolozka, mernaJednotka, miestnost, nastavenieModulu, polozka, sablonaMiestnosti, sablonaSekcie } from '@/lib/db/schema'
import type { Termin } from '@/lib/kalkulacia'
import { MODULY } from '@/lib/moduly'
import { hodnotaAuditu, zapisAudit, type ZaznamAuditu } from './audit'
import { rozpocetZRiadkov } from './prevod'
import { naplnDefinicie, popisDefinicii, prazdnyVysledokDefinicii, type VysledokDefinicii } from './definicie-seed'
import { naplnModuly, popisModulov } from './naplnenie/pomocnik'
import { REGISTER_NAPLNENI } from './naplnenie/register'
import type { NaplnenieModulu, VysledokModulov } from './naplnenie/typy'
import { doplnObsah } from './doplnenie/doplnenie'
import type { VysledokDoplnenia } from './doplnenie/typy'
import { naplnUvodneZostavy } from './uvodne-zostavy'
import { nacitajRiadkyVerzii } from './riadky'
import { poslednaVerzia, VZOR_ZAKAZKA_ID } from './zakazky'

/** Ľubovoľné číslo pre pg_advisory_xact_lock (súbežné naplnenia počkajú). */
const ZAMOK_NAPLNENIA = 724_310_004

const OPERACIA = 'sprava.naplnenie'

/** Základné merné jednotky v poradí číselníka. */
export const ZAKLADNE_MJ: readonly { znacka: string; nazov: string }[] = [
  { znacka: 'm²', nazov: 'meter štvorcový' },
  { znacka: 'bm', nazov: 'bežný meter' },
  { znacka: 'm', nazov: 'meter' },
  { znacka: 'ks', nazov: 'kus' },
  { znacka: 'set', nazov: 'set' },
  { znacka: 'bal', nazov: 'balenie' },
  { znacka: 'km', nazov: 'kilometer' },
  { znacka: 'hod', nazov: 'hodina' },
  { znacka: 'rol', nazov: 'rolka' },
  // balenia materiálu (konfigurátor 02 – docs/KONFIGURATOR-MATERIAL.md §8.1 bod 6)
  { znacka: 'vrece', nazov: 'vrece' },
  { znacka: 'kanister', nazov: 'kanister' },
  { znacka: 'vedro', nazov: 'vedro' },
  { znacka: 'plechovka', nazov: 'plechovka' },
  { znacka: 'kartuša', nazov: 'kartuša' },
  { znacka: 'platňa', nazov: 'platňa' },
  { znacka: 'sada', nazov: 'sada' },
]

/** Polia cenníka, ktoré naplnenie dopĺňa (názvy ako v AuditLogu). */
const POLIA_CENNIKA = ['sekcia', 'udaje', 'poradie', 'predvolenaVazba'] as const
type PoleCennika = (typeof POLIA_CENNIKA)[number]

export type VysledokNaplnenia = {
  /** vzorová zákazka v databáze je (bez nej sa dopĺňajú iba merné jednotky a nastavenia konfigurátorov) */
  vzor: boolean
  /** položky cenníka, ktorým sa niečo doplnilo, a počty doplnených polí */
  cennik: { polozky: number } & Record<PoleCennika, number>
  /** položky vzoru, ktorým sa doplnil odkaz na cenník */
  odkazy: number
  /** položky vzoru bez odkazu, ktoré sa nepodarilo spárovať (alebo uzamknutá verzia vzoru) */
  odkazyBezZhody: number
  /** nové šablóny sekcií a počet modulov, ktorým pribudli */
  sablonySekcii: { nove: number; moduly: number }
  merneJednotky: number
  sablonyMiestnosti: number
  nastaveniaModulov: number
  /** konfigurátory, ktorým sa doplnili predvolené texty, a počty doplnených polí */
  predvoleneTexty: { moduly: number } & Record<PoleTextov, number>
  /** vložené úvodné zostavy a ich položky, ktoré cenník nemá */
  zostavy: { nove: number; vynechanePolozky: number }
  /** dynamický konfigurátor 01: definícia, nové položky cenníka, šablóny miestností, miestnosti vzoru (definicie-seed.ts) */
  definicie: VysledokDefinicii
  /** konfigurátory 06 – 18 z registra naplnení: iba moduly, ktorým sa založila revízia 1 (naplnenie/pomocnik.ts) */
  moduly: VysledokModulov
  /** doplnenie k25 do aktívnych definícií (doplnenie/doplnenie.ts); null = vynechané (`doplnenie: false`) */
  doplnenie: VysledokDoplnenia | null
}

/** Polia predvolených textov konfigurátora (názvy ako v AuditLogu) a kľúče vo výsledku. */
const POLIA_TEXTOV = { predvolenePoznamky: 'poznamky', predvolenyTermin: 'terminy', predvolenePlatby: 'platby' } as const
type PoleTextov = (typeof POLIA_TEXTOV)[keyof typeof POLIA_TEXTOV]

function klucKatalogu(modulKod: string, nazov: string, mj: string): string {
  return `${modulKod}\u0000${nazov.trim().toLowerCase()}\u0000${mj.trim().toLowerCase()}`
}

/** Kódy miestností v texte údaja („1.03, 1.04“, „1.03 a 1.04“ → 1.03, 1.04). */
export function kodyMiestnosti(text: string): string[] {
  return text.match(/\d+\.\d+/g) ?? []
}

/** Prirodzené poradie kódov miestností (1.2 < 1.10 < 2.01). */
export function porovnajKodyMiestnosti(a: string, b: string): number {
  const ca = a.split('.').map(Number)
  const cb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(ca.length, cb.length); i++) {
    const x = ca[i] ?? 0
    const y = cb[i] ?? 0
    if (x !== y) return x - y
  }
  return a.localeCompare(b, 'sk')
}

const jePrazdny = (o: Record<string, string>) => Object.keys(o).length === 0

/**
 * Naplnenie bez doplnenia k25 – testy, ktoré overujú naplnenie 01 – 18 nad revíziou 1 seedu (obsah aj počty položiek
 * cenníka); doplnenie má vlastné testy (`doplnenie/doplnenie.db.test.ts`).
 */
export const BEZ_DOPLNENIA = { doplnenie: false } as const

/**
 * Naplní Správu zo vzorovej zákazky (jedna transakcia). `ktoId` = kto spustil (skript: null = systém); `register` =
 * naplnenia konfigurátorov 06 – 18 (predvolene `REGISTER_NAPLNENI`; testy pomocníka dajú vlastný); `doplnenie: false` =
 * bez doplnenia k25 (predvolene áno).
 */
export async function naplnSpravu(
  databaza: Databaza,
  moznosti: { ktoId?: string | null; register?: readonly NaplnenieModulu[]; doplnenie?: boolean } = {},
): Promise<VysledokNaplnenia> {
  const ktoId = moznosti.ktoId ?? null
  const register = moznosti.register ?? REGISTER_NAPLNENI
  return databaza.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${ZAMOK_NAPLNENIA})`)
    const audit: ZaznamAuditu[] = []
    const zaznam = (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown, z?: { zakazkaId: string; verziaId: string }): ZaznamAuditu => ({
      ktoId,
      zakazkaId: z?.zakazkaId ?? null,
      verziaId: z?.verziaId ?? null,
      entita,
      entitaId,
      pole,
      staraHodnota: hodnotaAuditu(stara),
      novaHodnota: hodnotaAuditu(nova),
      zdroj: 'system',
      operacia: OPERACIA,
    })
    const vysledok: VysledokNaplnenia = {
      vzor: false,
      cennik: { polozky: 0, sekcia: 0, udaje: 0, poradie: 0, predvolenaVazba: 0 },
      odkazy: 0,
      odkazyBezZhody: 0,
      sablonySekcii: { nove: 0, moduly: 0 },
      merneJednotky: 0,
      sablonyMiestnosti: 0,
      nastaveniaModulov: 0,
      predvoleneTexty: { moduly: 0, poznamky: 0, terminy: 0, platby: 0 },
      zostavy: { nove: 0, vynechanePolozky: 0 },
      definicie: prazdnyVysledokDefinicii(),
      moduly: {},
      doplnenie: null,
    }

    const verzia = await poslednaVerzia(tx, VZOR_ZAKAZKA_ID)
    const vzor = verzia ? rozpocetZRiadkov(verzia, (await nacitajRiadkyVerzii(tx, [verzia.id])).get(verzia.id) ?? { moduly: [], sekcie: [], polozky: [], vymery: [], miestnosti: [] }) : null
    vysledok.vzor = vzor !== null

    if (verzia && vzor) {
      await naplnCennik(tx, verzia, vzor, vysledok, audit, zaznam, ktoId)
      await naplnSablonySekcii(tx, vzor, vysledok, audit, zaznam, ktoId)
      await naplnMiestnosti(tx, verzia.id, vzor, vysledok, audit, zaznam, ktoId)
    }
    await naplnMerneJednotky(tx, vysledok, audit, zaznam, ktoId)
    await naplnNastaveniaModulov(tx, vzor, vysledok, audit, zaznam, ktoId)
    if (vzor) await naplnPredvoleneTexty(tx, vzor, vysledok, audit, zaznam, ktoId)
    if (vzor) vysledok.zostavy = await naplnUvodneZostavy(tx, audit, zaznam, ktoId)
    vysledok.definicie = await naplnDefinicie(tx, audit, zaznam, ktoId)
    vysledok.moduly = await naplnModuly(tx, register, audit, zaznam, ktoId)
    // MJ nových položiek konfigurátorov 06 – 18 hneď do číselníka (inak by ich doplnilo až ďalšie naplnenie)
    if (Object.keys(vysledok.moduly).length > 0) await naplnMerneJednotky(tx, vysledok, audit, zaznam, ktoId)
    // obsah z pripomienok zadávateľa do aktívnych definícií (kolo k25) – po naplnení, nad tým, čo je v Správe
    if (moznosti.doplnenie !== false) vysledok.doplnenie = await doplnObsah(tx, { ktoId })
    await zapisAudit(tx, audit)
    return vysledok
  })
}

type Zaznam = (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown, z?: { zakazkaId: string; verziaId: string }) => ZaznamAuditu
type Vzor = Rozpocet
type Verzia = VerziaRozpoctuRiadok

async function naplnCennik(
  tx: DbAleboTransakcia,
  verzia: Verzia,
  vzor: Vzor,
  vysledok: VysledokNaplnenia,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<void> {
  const katalog = await tx
    .select({
      id: katalogPolozka.id,
      nazov: katalogPolozka.nazov,
      mj: katalogPolozka.mj,
      modulKod: katalogPolozka.modulKod,
      sekcia: katalogPolozka.sekcia,
      udaje: katalogPolozka.udaje,
      poradie: katalogPolozka.poradie,
      predvolenaVazba: katalogPolozka.predvolenaVazba,
    })
    .from(katalogPolozka)
  const podlaId = new Map(katalog.map((k) => [k.id, k]))
  const podlaKluca = new Map<string, string>()
  for (const k of katalog) {
    const kluc = klucKatalogu(k.modulKod ?? '', k.nazov, k.mj)
    if (!podlaKluca.has(kluc)) podlaKluca.set(kluc, k.id)
  }

  // zdroj každej položky cenníka = prvý výskyt vo vzore; väzby všetkých výskytov
  type Zdroj = { sekcia: string; udaje: Record<string, string>; poradie: number; vazby: Set<string | null> }
  const zdroje = new Map<string, Zdroj>()
  const odkazy: { polozkaId: string; katalogId: string }[] = []
  for (const m of vzor.moduly) {
    const nazovSekcie = new Map(m.sekcie.map((s) => [s.id, s.nazov]))
    m.polozky.forEach((p, i) => {
      let katalogId = p.katalogPolozkaId !== null && podlaId.has(p.katalogPolozkaId) ? p.katalogPolozkaId : null
      if (p.katalogPolozkaId === null && p.predmet.trim() !== '') {
        katalogId = podlaKluca.get(klucKatalogu(m.kod, p.predmet, p.mj)) ?? null
        if (katalogId) odkazy.push({ polozkaId: p.id, katalogId })
        else vysledok.odkazyBezZhody += 1
      }
      if (!katalogId) return
      const vazba = p.vazba !== null && !p.vazbaPrerusena ? p.vazba : null
      const z = zdroje.get(katalogId)
      if (z) z.vazby.add(vazba)
      else zdroje.set(katalogId, { sekcia: (nazovSekcie.get(p.sekciaId) ?? '').trim(), udaje: udajeCennika(p.udaje), poradie: i + 1, vazby: new Set([vazba]) })
    })
  }

  // odkazy položiek vzoru (uzamknutú verziu triggery meniť nedovolia)
  if (odkazy.length > 0) {
    if (verzia.uzamknutaKedy) vysledok.odkazyBezZhody += odkazy.length
    else {
      for (const o of odkazy) {
        const zmenene = await tx
          .update(polozka)
          .set({ katalogPolozkaId: o.katalogId, zmenilId: ktoId })
          .where(and(eq(polozka.id, o.polozkaId), isNull(polozka.katalogPolozkaId)))
          .returning({ id: polozka.id })
        if (zmenene.length === 0) continue
        vysledok.odkazy += 1
        audit.push(zaznam('polozka', o.polozkaId, 'katalogPolozkaId', null, o.katalogId, { zakazkaId: VZOR_ZAKAZKA_ID, verziaId: verzia.id }))
      }
    }
  }

  // polia, ktoré už niekto (Správa, import, predchádzajúce naplnenie) zapísal, sa nedopĺňajú
  const ids = [...zdroje.keys()]
  const zapisane = new Set<string>()
  if (ids.length > 0) {
    const riadky = await tx
      .selectDistinct({ id: auditLog.entitaId, pole: auditLog.pole })
      .from(auditLog)
      .where(and(eq(auditLog.entita, 'katalog_polozka'), inArray(auditLog.pole, [...POLIA_CENNIKA]), inArray(auditLog.entitaId, ids)))
    for (const r of riadky) zapisane.add(`${r.id}\u0000${r.pole}`)
  }
  const volne = (id: string, pole: PoleCennika) => !zapisane.has(`${id}\u0000${pole}`)

  for (const [id, z] of zdroje) {
    const k = podlaId.get(id) as (typeof katalog)[number]
    const zmeny: Partial<Record<PoleCennika, unknown>> = {}
    if (k.sekcia === '' && z.sekcia !== '' && volne(id, 'sekcia')) zmeny.sekcia = z.sekcia
    if (jePrazdny(k.udaje) && !jePrazdny(z.udaje) && volne(id, 'udaje')) zmeny.udaje = z.udaje
    if (k.poradie === 0 && volne(id, 'poradie')) zmeny.poradie = z.poradie
    const vazba = z.vazby.size === 1 ? [...z.vazby][0] : null
    if (k.predvolenaVazba === null && vazba && volne(id, 'predvolenaVazba')) zmeny.predvolenaVazba = vazba
    const polia = Object.keys(zmeny) as PoleCennika[]
    if (polia.length === 0) continue
    await tx
      .update(katalogPolozka)
      .set({ ...(zmeny as Partial<typeof katalogPolozka.$inferInsert>), zmenilId: ktoId })
      .where(eq(katalogPolozka.id, id))
    vysledok.cennik.polozky += 1
    for (const pole of polia) {
      vysledok.cennik[pole] += 1
      audit.push(zaznam('katalog_polozka', id, pole, k[pole], zmeny[pole]))
    }
  }
}

async function naplnSablonySekcii(
  tx: DbAleboTransakcia,
  vzor: Vzor,
  vysledok: VysledokNaplnenia,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<void> {
  const s = await tx.selectDistinct({ modulKod: sablonaSekcie.modulKod }).from(sablonaSekcie)
  const maSablonu = new Set(s.map((r) => r.modulKod))
  for (const m of vzor.moduly) {
    if (maSablonu.has(m.kod)) continue
    const nazvy: string[] = []
    const videne = new Set<string>()
    for (const sekcia of m.sekcie) {
      const nazov = sekcia.nazov.trim().slice(0, 200)
      const kluc = klucSekcie(nazov)
      if (kluc === '' || videne.has(kluc)) continue
      videne.add(kluc)
      nazvy.push(nazov)
    }
    if (nazvy.length === 0) continue
    const vlozene = await tx
      .insert(sablonaSekcie)
      .values(nazvy.map((nazov, i) => ({ modulKod: m.kod, nazov, poradie: i + 1, zmenilId: ktoId })))
      .onConflictDoNothing()
      .returning({ id: sablonaSekcie.id, nazov: sablonaSekcie.nazov, poradie: sablonaSekcie.poradie })
    if (vlozene.length === 0) continue
    vysledok.sablonySekcii.nove += vlozene.length
    vysledok.sablonySekcii.moduly += 1
    for (const v of vlozene) audit.push(zaznam('sablona_sekcie', v.id, null, null, { modulKod: m.kod, nazov: v.nazov, poradie: v.poradie, aktivna: true }))
  }
}

async function naplnMiestnosti(
  tx: DbAleboTransakcia,
  verziaId: string,
  vzor: Vzor,
  vysledok: VysledokNaplnenia,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<void> {
  const [existuje] = await tx.select({ id: sablonaMiestnosti.id }).from(sablonaMiestnosti).limit(1)
  if (existuje) return
  const nazvy = new Map<string, string>()
  for (const m of await tx.select({ kod: miestnost.kod, nazov: miestnost.nazov }).from(miestnost).where(eq(miestnost.verziaId, verziaId))) {
    const kod = m.kod.trim().slice(0, 20)
    if (kod) nazvy.set(kod, m.nazov.trim())
  }
  for (const m of vzor.moduly) {
    for (const p of m.polozky) for (const kod of kodyMiestnosti(p.udaje.miestnost ?? '')) if (!nazvy.has(kod)) nazvy.set(kod, '')
  }
  const kody = [...nazvy.keys()].sort(porovnajKodyMiestnosti)
  if (kody.length === 0) return
  const vlozene = await tx
    .insert(sablonaMiestnosti)
    .values(kody.map((kod, i) => ({ kod, nazov: nazvy.get(kod) ?? '', poradie: i + 1, zmenilId: ktoId })))
    .onConflictDoNothing()
    .returning({ id: sablonaMiestnosti.id, kod: sablonaMiestnosti.kod, nazov: sablonaMiestnosti.nazov, poradie: sablonaMiestnosti.poradie })
  vysledok.sablonyMiestnosti = vlozene.length
  for (const v of vlozene) audit.push(zaznam('sablona_miestnosti', v.id, null, null, { kod: v.kod, nazov: v.nazov, poradie: v.poradie, aktivna: true }))
}

async function naplnMerneJednotky(
  tx: DbAleboTransakcia,
  vysledok: VysledokNaplnenia,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<void> {
  const vDatach = await tx.execute<{ mj: string }>(sql`
    select distinct btrim(mj) as mj from ${katalogPolozka} where btrim(mj) <> ''
    union
    select distinct btrim(mj) as mj from ${polozka} where btrim(mj) <> ''`)
  const existujuce = new Set((await tx.select({ znacka: mernaJednotka.znacka }).from(mernaJednotka)).map((r) => r.znacka.toLowerCase()))
  const nove: { znacka: string; nazov: string; poradie: number }[] = []
  const videne = new Set(existujuce)
  ZAKLADNE_MJ.forEach((j, i) => {
    if (videne.has(j.znacka.toLowerCase())) return
    videne.add(j.znacka.toLowerCase())
    nove.push({ ...j, poradie: i + 1 })
  })
  const dalsie = [...new Set(vDatach.rows.map((r) => znackaMj(r.mj)).filter((z) => z !== '' && z.length <= 20))].sort((a, b) => a.localeCompare(b, 'sk'))
  for (const znacka of dalsie) {
    if (videne.has(znacka.toLowerCase())) continue
    videne.add(znacka.toLowerCase())
    nove.push({ znacka, nazov: '', poradie: ZAKLADNE_MJ.length + nove.length + 1 })
  }
  if (nove.length === 0) return
  const vlozene = await tx
    .insert(mernaJednotka)
    .values(nove.map((j) => ({ ...j, zmenilId: ktoId })))
    .onConflictDoNothing()
    .returning({ znacka: mernaJednotka.znacka, nazov: mernaJednotka.nazov, poradie: mernaJednotka.poradie })
  vysledok.merneJednotky += vlozene.length
  for (const v of vlozene) audit.push(zaznam('merna_jednotka', v.znacka, null, null, { znacka: v.znacka, nazov: v.nazov, poradie: v.poradie, aktivna: true }))
}

async function naplnNastaveniaModulov(
  tx: DbAleboTransakcia,
  vzor: Vzor | null,
  vysledok: VysledokNaplnenia,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<void> {
  const prirazka = new Map((vzor?.moduly ?? []).map((m) => [m.kod, m.prirazka]))
  const vlozene = await tx
    .insert(nastavenieModulu)
    .values(
      MODULY.map((m) => ({
        modulKod: m.kod,
        poradie: m.cislo,
        skryty: false,
        predvoleneZapnuty: false,
        predvolenaPrirazka: prirazka.get(m.kod) ?? null,
        zmenilId: ktoId,
      })),
    )
    .onConflictDoNothing()
    .returning()
  vysledok.nastaveniaModulov = vlozene.length
  for (const v of vlozene) {
    audit.push(
      zaznam('nastavenie_modulu', v.modulKod, null, null, {
        poradie: v.poradie,
        skryty: v.skryty,
        predvoleneZapnuty: v.predvoleneZapnuty,
        predvolenaPrirazka: prirazka.get(v.modulKod) ?? null,
      }),
    )
  }
}

/** Termín vzoru pre novú zákazku: dohodou s textom vzoru (konkrétne dátumy jednej zákazky sa neprenášajú). */
export function terminPreNovuZakazku(t: Termin): Termin {
  return { rezim: 'dohoda', od: null, do: null, text: t.text.trim().slice(0, 500) }
}

async function naplnPredvoleneTexty(
  tx: DbAleboTransakcia,
  vzor: Vzor,
  vysledok: VysledokNaplnenia,
  audit: ZaznamAuditu[],
  zaznam: Zaznam,
  ktoId: string | null,
): Promise<void> {
  const riadky = new Map((await tx.select().from(nastavenieModulu)).map((r) => [r.modulKod, r]))
  const polia = Object.keys(POLIA_TEXTOV) as (keyof typeof POLIA_TEXTOV)[]
  const zapisane = new Set(
    (
      await tx
        .selectDistinct({ id: auditLog.entitaId, pole: auditLog.pole })
        .from(auditLog)
        .where(and(eq(auditLog.entita, 'nastavenie_modulu'), inArray(auditLog.pole, polia)))
    ).map((r) => `${r.id}\u0000${r.pole}`),
  )
  for (const m of vzor.moduly) {
    const r = riadky.get(m.kod)
    if (!r) continue
    const volne = (pole: keyof typeof POLIA_TEXTOV) => !zapisane.has(`${m.kod}\u0000${pole}`)
    const zmeny: Partial<Pick<typeof r, keyof typeof POLIA_TEXTOV>> = {}
    const poznamky = m.poznamky.map((x) => x.trim()).filter((x) => x !== '').slice(0, 50)
    if (r.predvolenePoznamky.length === 0 && poznamky.length > 0 && volne('predvolenePoznamky')) zmeny.predvolenePoznamky = poznamky
    const termin = terminPreNovuZakazku(m.termin)
    const terminPrazdny = r.predvolenyTermin.rezim === 'dohoda' && (r.predvolenyTermin.text ?? '') === '' && !r.predvolenyTermin.od && !r.predvolenyTermin.do
    if (terminPrazdny && termin.text !== '' && volne('predvolenyTermin')) zmeny.predvolenyTermin = termin
    const platby = m.platby.slice(0, 20).map((p) => ({ podiel: p.podiel, udalost: p.udalost.slice(0, 300) }))
    if (r.predvolenePlatby.length === 0 && platby.length > 0 && volne('predvolenePlatby')) zmeny.predvolenePlatby = platby
    const zmenene = Object.keys(zmeny) as (keyof typeof POLIA_TEXTOV)[]
    if (zmenene.length === 0) continue
    await tx.update(nastavenieModulu).set({ ...zmeny, zmenilId: ktoId }).where(eq(nastavenieModulu.modulKod, m.kod))
    vysledok.predvoleneTexty.moduly += 1
    for (const pole of zmenene) {
      vysledok.predvoleneTexty[POLIA_TEXTOV[pole]] += 1
      audit.push(zaznam('nastavenie_modulu', m.kod, pole, r[pole], zmeny[pole]))
    }
  }
}

/** Riadky výpisu skriptu: čo naplnenie doplnilo. */
export function popisNaplnenia(v: VysledokNaplnenia): string[] {
  const riadky: string[] = []
  if (!v.vzor) riadky.push('Vzorová zákazka v databáze nie je – cenník, šablóny sekcií a miestností sa nedopĺňajú.')
  if (v.cennik.polozky > 0) {
    riadky.push(
      `cenník: ${v.cennik.polozky} položiek (sekcia ${v.cennik.sekcia}, údaje ${v.cennik.udaje}, poradie ${v.cennik.poradie}, predvolená väzba ${v.cennik.predvolenaVazba})`,
    )
  }
  if (v.odkazy > 0) riadky.push(`odkazy položiek vzoru na cenník: ${v.odkazy}`)
  if (v.odkazyBezZhody > 0) riadky.push(`položky vzoru bez odkazu na cenník, ktoré sa nespárovali: ${v.odkazyBezZhody}`)
  if (v.sablonySekcii.nove > 0) riadky.push(`šablóny sekcií: ${v.sablonySekcii.nove} v ${v.sablonySekcii.moduly} moduloch`)
  if (v.merneJednotky > 0) riadky.push(`merné jednotky: ${v.merneJednotky}`)
  if (v.sablonyMiestnosti > 0) riadky.push(`šablóny miestností: ${v.sablonyMiestnosti}`)
  if (v.nastaveniaModulov > 0) riadky.push(`nastavenia konfigurátorov: ${v.nastaveniaModulov}`)
  const t = v.predvoleneTexty
  if (t.moduly > 0) riadky.push(`predvolené texty konfigurátorov: ${t.moduly} (poznámky ${t.poznamky}, termín ${t.terminy}, splátky ${t.platby})`)
  if (v.zostavy.nove > 0) riadky.push(`úvodné zostavy konfigurátorov: ${v.zostavy.nove}`)
  if (v.zostavy.vynechanePolozky > 0) riadky.push(`položky úvodných zostáv, ktoré cenník nemá (vynechané): ${v.zostavy.vynechanePolozky}`)
  riadky.push(...popisDefinicii(v.definicie))
  riadky.push(...popisModulov(v.moduly))
  const d = v.definicie
  const definicie =
    Number(d.definicia) + d.sablonyMiestnosti.nove + d.sablonyMiestnosti.doplnene + d.miestnostiVzoru + d.chybajucePolozky.length + Number(d.material.definicia) + d.material.chybajucePolozky.length
  const doplnene = v.cennik.polozky + v.odkazy + v.sablonySekcii.nove + v.merneJednotky + v.sablonyMiestnosti + v.nastaveniaModulov + t.moduly + v.zostavy.nove + definicie + Object.keys(v.moduly).length
  if (doplnene === 0) riadky.push('Nič nebolo treba doplniť.')
  return riadky
}
