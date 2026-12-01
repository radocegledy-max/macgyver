/**
 * Firmy, ktoré vystavujú ponuku (kolo k9), v databáze: zoznam s počtom zákaziek, výber pre zákazky, založenie,
 * úprava údajov (aj výsledok VIES, platiteľ DPH a predpona čísla – kolo k10), textov ponuky a loga, kópia,
 * predvolená, deaktivácia a zmazanie (iba nepoužitá, nie posledná ani predvolená). Bez kontroly oprávnení
 * (lib/data/firmy.ts). AuditLog: entita `firma`, jedno pole = jeden riadok; logo iba typ, veľkosť a odtlačok SHA-256.
 *
 * Predpona čísla je medzi firmami jedinečná (aj prázdna – index `firma_predpona_cisla_uq`): obsadená = `ChybaDat` pri
 * poli `predponaCisla`; nová firma s prázdnou predponou, keď prázdnu už má iná firma, a kópia dostanú návrh z názvu.
 */
import { createHash } from 'node:crypto'
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { cislovanieZakazok, firma, zakazka } from '@/lib/db/schema'
import type { FirmaRiadok } from '@/lib/db/typy'
import { chybaObsadenejPredpony, navrhPredpony, type CislovanieFiriem } from '@/lib/firmy/cislovanie'
import { nazovFirmy, type Firma, type FirmaNaVyber, type TextyPonukyFirmy, type UdajeFirmy } from '@/lib/firmy/vstupy'
import type { ViesJson } from '@/lib/vies/typy'
import { viesPreIcDph } from '@/lib/vies/vstupy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { ChybaDat } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

const POLIA_UDAJOV = ['nazov', 'adresa', 'ico', 'dic', 'icDph'] as const

function popisLoga(data: Buffer | null, typ: string | null): { typ: string; bajtov: number; sha256: string } | null {
  if (!data || !typ) return null
  return { typ, bajtov: data.byteLength, sha256: createHash('sha256').update(data).digest('hex') }
}

/** Kto/čo v hláškach: „Firmu „ABC s. r. o.““. */
const coFirmu = (r: FirmaRiadok) => `Firmu „${nazovFirmy(r)}“`

async function zostav(tx: DbAleboTransakcia, riadky: FirmaRiadok[]): Promise<Firma[]> {
  const pocty = await tx
    .select({ id: zakazka.firmaId, pocet: sql<number>`count(*)::int` })
    .from(zakazka)
    .groupBy(zakazka.firmaId)
  const podla = new Map(pocty.map((p) => [p.id, p.pocet]))
  const mena = await menaPouzivatelov(tx, riadky.map((r) => r.zmenilId))
  return riadky.map((r) => ({
    id: r.id,
    udaje: { nazov: r.nazov, adresa: r.adresa, ico: r.ico, dic: r.dic, icDph: r.icDph },
    logo: r.logo && r.logoTyp ? { typ: r.logoTyp, base64: Buffer.from(r.logo).toString('base64'), bajtov: r.logo.byteLength } : null,
    texty: { uvod: r.ponukaUvod, zaver: r.ponukaZaver, platnostDni: r.ponukaPlatnostDni },
    vies: r.vies ?? null,
    platitelDph: r.platitelDph,
    predponaCisla: r.predponaCisla,
    aktivna: r.aktivna,
    predvolena: r.predvolena,
    poradie: r.poradie,
    pocetZakaziek: podla.get(r.id) ?? 0,
    verziaRiadku: r.verziaRiadku,
    zmenene: zmenene(r, mena),
  }))
}

const PORADIE = [asc(firma.poradie), asc(firma.vytvorene), asc(firma.id)] as const

/** Všetky firmy v poradí (predvolená nemusí byť prvá) s počtom zákaziek. */
export async function zoznamFiriemDb(tx: DbAleboTransakcia): Promise<Firma[]> {
  return zostav(tx, await tx.select().from(firma).orderBy(...PORADIE))
}

export async function detailFirmyDb(tx: DbAleboTransakcia, id: string): Promise<Firma | null> {
  const [r] = await tx.select().from(firma).where(eq(firma.id, id))
  return r ? ((await zostav(tx, [r]))[0] ?? null) : null
}

/** Firmy pre výber v zákazke (všetky – neaktívnu ukáže výber iba zákazke, ktorá ju má). */
export async function firmyNaVyberDb(tx: DbAleboTransakcia): Promise<FirmaNaVyber[]> {
  const riadky = await tx
    .select({ id: firma.id, nazov: firma.nazov, aktivna: firma.aktivna, predvolena: firma.predvolena, platitelDph: firma.platitelDph })
    .from(firma)
    .orderBy(...PORADIE)
  return riadky.map((r) => ({ ...r, nazov: nazovFirmy(r) }))
}

/** Id predvolenej firmy (vždy existuje – migrácia 0014 ju založí a predvolená sa nedá zmazať). */
export async function predvolenaFirmaDb(tx: DbAleboTransakcia): Promise<string> {
  const [r] = await tx.select({ id: firma.id }).from(firma).where(eq(firma.predvolena, true))
  if (!r) throw new ChybaDat('neexistuje', 'Chýba predvolená firma. Spustite migrácie databázy.')
  return r.id
}

async function dalsiePoradie(tx: DbAleboTransakcia): Promise<number> {
  const [r] = await tx.select({ m: sql<number | null>`max(${firma.poradie})` }).from(firma)
  return (r?.m ?? -1) + 1
}

/** Predpony čísla všetkých firiem (aj prázdna, ak ju niektorá má) – zamknuté do konca transakcie (návrh pri založení). */
async function obsadenePredpony(tx: DbAleboTransakcia): Promise<string[]> {
  const riadky = await tx.select({ p: firma.predponaCisla }).from(firma).for('update')
  return riadky.map((r) => r.p)
}

/** Predponu už má iná firma → `ChybaDat` pri poli (prázdnu tiež – najviac jedna firma bez predpony). */
async function overVolnuPredponu(tx: DbAleboTransakcia, predpona: string, okremId: string | null): Promise<void> {
  const [ina] = await tx
    .select({ nazov: firma.nazov })
    .from(firma)
    .where(okremId ? and(eq(firma.predponaCisla, predpona), ne(firma.id, okremId)) : eq(firma.predponaCisla, predpona))
  if (!ina) return
  throw new ChybaDat('neplatne', chybaObsadenejPredpony(predpona, nazovFirmy(ina)), { pole: 'predponaCisla' })
}

/**
 * Číslovanie pre formuláre firmy: tento rok (Europe/Bratislava), posledné poradie podľa predpony v ňom a predpony
 * firiem (ukážka „Ďalšia ponuka dostane číslo …“, návrh a obsadená predpona).
 */
export async function cislovanieFiriemDb(tx: DbAleboTransakcia, teraz: Date = new Date()): Promise<CislovanieFiriem> {
  const rok = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bratislava', year: 'numeric' }).format(teraz))
  const [pocitadla, firmy] = await Promise.all([
    tx.select({ predpona: cislovanieZakazok.predpona, posledne: cislovanieZakazok.posledne }).from(cislovanieZakazok).where(eq(cislovanieZakazok.rok, rok)),
    tx.select({ id: firma.id, nazov: firma.nazov, predpona: firma.predponaCisla }).from(firma).orderBy(...PORADIE),
  ])
  return {
    rok,
    posledne: Object.fromEntries(pocitadla.map((p) => [p.predpona, p.posledne])),
    firmy: firmy.map((f) => ({ id: f.id, nazov: nazovFirmy(f), predpona: f.predpona })),
  }
}

/**
 * Predpona novej firmy: zadaná (obsadená = chyba), prázdna (ak ju už má iná firma, návrh z názvu) alebo bez zadania
 * návrh z názvu.
 */
async function predponaNovejFirmy(tx: DbAleboTransakcia, nazov: string, zadana: string | undefined): Promise<string> {
  const obsadene = await obsadenePredpony(tx)
  if (zadana === undefined || (zadana === '' && obsadene.includes(''))) return navrhPredpony(nazov, obsadene)
  await overVolnuPredponu(tx, zadana, null)
  return zadana
}

async function riadokNaUpravu(tx: DbAleboTransakcia, id: string): Promise<FirmaRiadok> {
  const [r] = await tx.select().from(firma).where(eq(firma.id, id)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Firma neexistuje. Načítajte stránku znova.')
  return r
}

/** Údaje firmy z formulára (údaje do PDF, overenie VIES, platiteľ DPH a predpona čísla – vynechané = bez zmeny). */
export type UdajeFirmyNaZapis = UdajeFirmy & { vies?: ViesJson | null; platitelDph?: boolean; predponaCisla?: string }

/**
 * Nová firma (aktívna, nie predvolená, na konci poradia) s údajmi, prázdnymi textami ponuky (platnosť 30 dní – kolo
 * k10: nič sa nepreberá z predvolenej firmy), platiteľ DPH podľa vstupu (predvolene áno) a predponou čísla
 * (`predponaNovejFirmy`); vráti id.
 */
export async function zalozFirmuDb(tx: DbAleboTransakcia, udaje: UdajeFirmyNaZapis, k: KontextZapisu): Promise<string> {
  const texty: TextyPonukyFirmy = { uvod: '', zaver: '', platnostDni: 30 }
  const vies = viesPreIcDph(udaje.vies ?? null, udaje.icDph)
  const predponaCisla = await predponaNovejFirmy(tx, udaje.nazov, udaje.predponaCisla)
  const platitelDph = udaje.platitelDph ?? true
  const [r] = await tx
    .insert(firma)
    .values({
      nazov: udaje.nazov,
      predponaCisla,
      platitelDph,
      adresa: udaje.adresa,
      ico: udaje.ico,
      dic: udaje.dic,
      icDph: udaje.icDph,
      vies,
      ponukaUvod: texty.uvod,
      ponukaZaver: texty.zaver,
      ponukaPlatnostDni: texty.platnostDni,
      poradie: await dalsiePoradie(tx),
      zmenilId: k.ktoId,
    })
    .returning({ id: firma.id })
  await zapisAudit(tx, [zaznamSpravy(k, 'firma', r!.id, null, null, { ...udaje, vies, platitelDph, predponaCisla, texty })])
  return r!.id
}

/** Polia firmy, ktoré mení aj rozpracovaná ponuka (hlavička PDF a DPH) – „koho sa týka“ pri uložení (kolo k24 b-C8). */
export const POLIA_FIRMY_V_PONUKE: readonly string[] = [...POLIA_UDAJOV, 'platitelDph']

/**
 * Údaje firmy (názov, adresa, IČO, DIČ, IČ DPH, výsledok VIES, platiteľ DPH, predpona čísla): iba zmenené polia, audit
 * stará → nová. Zmena IČ DPH zruší uložený výsledok VIES, ak formulár neposlal výsledok pre nové číslo. Predpona
 * obsadená inou firmou = `ChybaDat` pri poli; zmena platí iba pre nové čísla zákaziek (existujúce sa nemenia).
 * Vráti zmenené polia (kolo k24 b-C8 – podľa nich volajúci povie, ktorých rozpracovaných zákaziek sa zmena týka).
 */
export async function upravUdajeFirmyDb(tx: DbAleboTransakcia, id: string, udaje: UdajeFirmyNaZapis, k: KontextZapisu, ocakavanaVerzia: number): Promise<string[]> {
  const r = await riadokNaUpravu(tx, id)
  await overVerziu(tx, r, ocakavanaVerzia, coFirmu(r))
  const nove: Partial<FirmaRiadok> = {}
  const audit: ZaznamAuditu[] = []
  for (const pole of POLIA_UDAJOV) {
    if (udaje[pole] === r[pole]) continue
    nove[pole] = udaje[pole]
    audit.push(zaznamSpravy(k, 'firma', id, pole, r[pole], udaje[pole]))
  }
  const poslane = viesPreIcDph(udaje.vies, udaje.icDph)
  const vies = poslane !== undefined ? poslane : viesPreIcDph(r.vies ?? null, udaje.icDph)
  if (!rovnakeHodnoty(vies, r.vies ?? null)) {
    nove.vies = vies
    audit.push(zaznamSpravy(k, 'firma', id, 'vies', r.vies ?? null, vies))
  }
  if (udaje.platitelDph !== undefined && udaje.platitelDph !== r.platitelDph) {
    nove.platitelDph = udaje.platitelDph
    audit.push(zaznamSpravy(k, 'firma', id, 'platitelDph', r.platitelDph, udaje.platitelDph))
  }
  if (udaje.predponaCisla !== undefined && udaje.predponaCisla !== r.predponaCisla) {
    await overVolnuPredponu(tx, udaje.predponaCisla, id)
    nove.predponaCisla = udaje.predponaCisla
    audit.push(zaznamSpravy(k, 'firma', id, 'predponaCisla', r.predponaCisla, udaje.predponaCisla))
  }
  if (audit.length === 0) return []
  await tx.update(firma).set({ ...nove, zmenilId: k.ktoId }).where(eq(firma.id, id))
  await zapisAudit(tx, audit)
  return Object.keys(nove)
}

/** Texty ponuky firmy (úvod, záver, platnosť v dňoch). */
export async function upravTextyFirmyDb(tx: DbAleboTransakcia, id: string, texty: TextyPonukyFirmy, k: KontextZapisu, ocakavanaVerzia: number): Promise<void> {
  const r = await riadokNaUpravu(tx, id)
  await overVerziu(tx, r, ocakavanaVerzia, coFirmu(r))
  const zmeny: [keyof FirmaRiadok, unknown, unknown][] = [
    ['ponukaUvod', r.ponukaUvod, texty.uvod],
    ['ponukaZaver', r.ponukaZaver, texty.zaver],
    ['ponukaPlatnostDni', r.ponukaPlatnostDni, texty.platnostDni],
  ]
  const nove: Record<string, unknown> = {}
  const audit: ZaznamAuditu[] = []
  for (const [pole, stara, nova] of zmeny) {
    if (stara === nova) continue
    nove[pole] = nova
    audit.push(zaznamSpravy(k, 'firma', id, pole, stara, nova))
  }
  if (audit.length === 0) return
  await tx.update(firma).set({ ...nove, zmenilId: k.ktoId }).where(eq(firma.id, id))
  await zapisAudit(tx, audit)
}

/** Logo firmy (PNG / JPG po spracovaní) alebo jeho odstránenie (`null`). */
export async function nastavLogoFirmyDb(
  tx: DbAleboTransakcia,
  id: string,
  logo: { data: Buffer; typ: string } | null,
  k: KontextZapisu,
  ocakavanaVerzia: number,
): Promise<void> {
  const r = await riadokNaUpravu(tx, id)
  await overVerziu(tx, r, ocakavanaVerzia, coFirmu(r))
  const stare = popisLoga(r.logo, r.logoTyp)
  const nove = logo ? popisLoga(logo.data, logo.typ) : null
  if (stare?.sha256 === nove?.sha256 && stare?.typ === nove?.typ) return
  await tx
    .update(firma)
    .set({ logo: logo?.data ?? null, logoTyp: logo?.typ ?? null, zmenilId: k.ktoId })
    .where(eq(firma.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, 'firma', id, 'logo', stare, nove)])
}

/**
 * Kópia firmy so všetkými údajmi, logom, textami, výsledkom VIES a platiteľom DPH – „<názov> (kópia)“, aktívna, nie
 * predvolená; predpona čísla vlastná (návrh z názvu kópie – predpona musí byť medzi firmami jedinečná).
 */
export async function kopirujFirmuDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<string> {
  const [r] = await tx.select().from(firma).where(eq(firma.id, id))
  if (!r) throw new ChybaDat('neexistuje', 'Firma neexistuje. Načítajte stránku znova.')
  const nazov = r.nazov.trim() ? `${r.nazov.trim()} (kópia)`.slice(0, 200) : ''
  const predponaCisla = navrhPredpony(nazov, await obsadenePredpony(tx))
  const [n] = await tx
    .insert(firma)
    .values({
      nazov,
      predponaCisla,
      platitelDph: r.platitelDph,
      adresa: r.adresa,
      ico: r.ico,
      dic: r.dic,
      icDph: r.icDph,
      vies: r.vies,
      logo: r.logo,
      logoTyp: r.logoTyp,
      ponukaUvod: r.ponukaUvod,
      ponukaZaver: r.ponukaZaver,
      ponukaPlatnostDni: r.ponukaPlatnostDni,
      poradie: await dalsiePoradie(tx),
      zmenilId: k.ktoId,
    })
    .returning({ id: firma.id })
  await zapisAudit(tx, [
    zaznamSpravy(k, 'firma', n!.id, null, null, {
      nazov,
      adresa: r.adresa,
      ico: r.ico,
      dic: r.dic,
      icDph: r.icDph,
      platitelDph: r.platitelDph,
      predponaCisla,
      logo: popisLoga(r.logo, r.logoTyp),
      kopiaZ: r.id,
    }),
  ])
  return n!.id
}

/** Predvolená firma (nová zákazka bez výberu, sprievodca, import, zo vzoru) – iba aktívna. */
export async function nastavPredvolenuFirmuDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<void> {
  const r = await riadokNaUpravu(tx, id)
  if (r.predvolena) return
  if (!r.aktivna) throw new ChybaDat('neplatne', `Firma „${nazovFirmy(r)}“ je neaktívna – najprv ju aktivujte.`)
  const [stara] = await tx.select().from(firma).where(eq(firma.predvolena, true)).for('update')
  if (stara) {
    await tx.update(firma).set({ predvolena: false, zmenilId: k.ktoId }).where(eq(firma.id, stara.id))
  }
  await tx.update(firma).set({ predvolena: true, zmenilId: k.ktoId }).where(eq(firma.id, id))
  await zapisAudit(tx, [
    ...(stara ? [zaznamSpravy(k, 'firma', stara.id, 'predvolena', true, false)] : []),
    zaznamSpravy(k, 'firma', id, 'predvolena', false, true),
  ])
}

/** Deaktivuje / znova aktivuje firmu; predvolenú deaktivovať nejde (najprv iná predvolená). */
export async function nastavAktivnuFirmuDb(tx: DbAleboTransakcia, id: string, aktivna: boolean, k: KontextZapisu, ocakavanaVerzia?: number): Promise<void> {
  const r = await riadokNaUpravu(tx, id)
  await overVerziu(tx, r, ocakavanaVerzia, coFirmu(r))
  if (r.aktivna === aktivna) return
  if (!aktivna && r.predvolena) {
    throw new ChybaDat('neplatne', `Firma „${nazovFirmy(r)}“ je predvolená – najprv nastavte ako predvolenú inú firmu.`)
  }
  await tx.update(firma).set({ aktivna, zmenilId: k.ktoId }).where(eq(firma.id, id))
  await zapisAudit(tx, [zaznamSpravy(k, 'firma', id, 'aktivna', r.aktivna, aktivna)])
}

/** Zmaže firmu bez zákaziek; predvolenú, poslednú ani použitú nie (použitú stačí deaktivovať). */
export async function zmazFirmuDb(tx: DbAleboTransakcia, id: string, k: KontextZapisu): Promise<void> {
  const r = await riadokNaUpravu(tx, id)
  const nazov = nazovFirmy(r)
  if (r.predvolena) throw new ChybaDat('neplatne', `Firma „${nazov}“ je predvolená – nedá sa zmazať. Najprv nastavte ako predvolenú inú firmu.`)
  const [p] = await tx.select({ pocet: sql<number>`count(*)::int` }).from(firma)
  if ((p?.pocet ?? 0) <= 1) throw new ChybaDat('neplatne', 'Aplikácia musí mať aspoň jednu firmu.')
  const [z] = await tx.select({ pocet: sql<number>`count(*)::int` }).from(zakazka).where(eq(zakazka.firmaId, id))
  if ((z?.pocet ?? 0) > 0) {
    throw new ChybaDat('neplatne', `Firma „${nazov}“ vystavuje ponuky v zákazkách (${z?.pocet}) – nedá sa zmazať, môžete ju deaktivovať.`)
  }
  await tx.delete(firma).where(eq(firma.id, id))
  await zapisAudit(tx, [
    zaznamSpravy(k, 'firma', id, null, { nazov: r.nazov, adresa: r.adresa, ico: r.ico, dic: r.dic, icDph: r.icDph, logo: popisLoga(r.logo, r.logoTyp) }, null),
  ])
}
