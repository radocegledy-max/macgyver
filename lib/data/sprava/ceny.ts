/**
 * Správa → Ceny a prirážky: spoločné pravidlá cien v Nastaveniach (sadzba DPH, predvolená a minimálna prirážka,
 * upozornenie na starú cenu, od k25 aj „Cenníkové ceny dodávateľov zadávam s DPH“), prehľad prirážok 18 konfigurátorov, rabaty aktívnych dodávateľov a dátumy platnosti
 * aktuálnych cien (koľkých položiek by sa upozornenie na starú cenu týkalo). Zápis pravidiel ide cez ten istý riadok
 * nastavení ako Správa → AI (súbežná úprava, AuditLog entita `nastavenia`, operácia `nastavenia.ceny`).
 * Bez kontroly oprávnení.
 */
import { and, eq, sql } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, nastavenia } from '@/lib/db/schema'
import type { CenyAPrirazky, DphCennika, PravidlaCien } from '@/lib/sprava/typy'
import { ulozNastaveniaDb, type ZmenyNastaveni } from '../jadro/nastavenia'
import { kanonicke } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import { zoznamDodavatelovDb } from './dodavatelia'
import { nastaveniaKonfiguratorovDb } from './konfiguratory'
import { kanon, menaPouzivatelov, zmenene } from './spolocne'

/** Spoločné pravidlá cien z riadku nastavení. */
export async function pravidlaCienDb(tx: DbAleboTransakcia): Promise<PravidlaCien> {
  const [n] = await tx.select().from(nastavenia).where(eq(nastavenia.id, 1))
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  const mena = await menaPouzivatelov(tx, [n.zmenilId])
  return {
    sadzbaDph: kanonicke(n.predvolenaSadzbaDph),
    predvolenaPrirazka: kanonicke(n.predvolenaPrirazka),
    minimalnaPrirazka: kanon(n.minimalnaPrirazka),
    staraCenaMesiacov: n.staraCenaMesiacov,
    zadanieCienSDph: n.zadanieCienSDph,
    verziaRiadku: n.verziaRiadku,
    zmenene: zmenene(n, mena),
  }
}

/**
 * Sadzba DPH z Nastavení a predvolený režim zadania cenníkových cien (kolo k25 R1) – formulár ceny položky a import
 * prepočítajú cenu s DPH touto sadzbou (`cenaBezDph`, lib/kalkulacia/dph-cennika.ts).
 */
export async function dphCennikaDb(tx: DbAleboTransakcia): Promise<DphCennika> {
  const [n] = await tx.select({ sadzba: nastavenia.predvolenaSadzbaDph, sDph: nastavenia.zadanieCienSDph }).from(nastavenia).where(eq(nastavenia.id, 1))
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  return { sadzba: kanonicke(n.sadzba), sDph: n.sDph }
}

/** Dátumy platnosti aktuálnych cien aktívnych položiek cenníka (s cenou) a počet aktívnych položiek bez ceny. */
export async function datumyCienDb(tx: DbAleboTransakcia, datum: string = dnesnyDatum()): Promise<{ datumy: string[]; bezCeny: number }> {
  const polozky = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.aktivna, true))
  const ceny = await tx
    .select({ id: katalogCena.id, kp: katalogCena.katalogPolozkaId, platnostOd: katalogCena.platnostOd, vytvorene: katalogCena.vytvorene, nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena })
    .from(katalogCena)
    .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
    .where(and(eq(katalogPolozka.aktivna, true), sql`${katalogCena.platnostOd} <= ${datum}`))
  const podla = new Map<string, { id: string; platnostOd: string; vytvorene: string; maCenu: boolean }[]>()
  for (const c of ceny) {
    const z = podla.get(c.kp) ?? []
    z.push({ id: c.id, platnostOd: c.platnostOd, vytvorene: c.vytvorene.toISOString(), maCenu: c.nakupMj !== null || c.cennikovaCena !== null })
    podla.set(c.kp, z)
  }
  const datumy: string[] = []
  let bezCeny = 0
  for (const p of polozky) {
    const c = aktualnaCena(podla.get(p.id) ?? [], datum)
    if (c?.maCenu) datumy.push(c.platnostOd)
    else bezCeny += 1
  }
  return { datumy: datumy.sort(), bezCeny }
}

/** Všetko pre obrazovku Ceny a prirážky. */
export async function cenyAPrirazkyDb(tx: DbAleboTransakcia, datum: string = dnesnyDatum()): Promise<CenyAPrirazky> {
  const pravidla = await pravidlaCienDb(tx)
  const konfiguratory = (await nastaveniaKonfiguratorovDb(tx)).moduly.sort((a, b) => a.cislo - b.cislo)
  const dodavatelia = await zoznamDodavatelovDb(tx, { stav: 'aktivni' })
  const { datumy, bezCeny } = await datumyCienDb(tx, datum)
  return { pravidla, konfiguratory, dodavatelia, datumyCien: datumy, bezCeny, dnes: datum }
}

export type ZmenyPravidielCien = Partial<{ sadzbaDph: string; predvolenaPrirazka: string; minimalnaPrirazka: string | null; staraCenaMesiacov: number | null; zadanieCienSDph: boolean }>

/**
 * Uloží zmenené pravidlá cien (`ocakavanaVerzia` = verzia riadku nastavení, ktorú admin videl) a vráti čerstvé.
 * Nezmenené polia sa nezapisujú; konflikt so súbežnou úpravou hlási menom a časom.
 */
export async function ulozPravidlaCienDb(tx: DbAleboTransakcia, zmeny: ZmenyPravidielCien, ktoId: string, ocakavanaVerzia: number): Promise<PravidlaCien> {
  const z: ZmenyNastaveni = {}
  if (zmeny.sadzbaDph !== undefined) z.predvolenaSadzbaDph = zmeny.sadzbaDph
  if (zmeny.predvolenaPrirazka !== undefined) z.predvolenaPrirazka = zmeny.predvolenaPrirazka
  if (zmeny.minimalnaPrirazka !== undefined) z.minimalnaPrirazka = zmeny.minimalnaPrirazka
  if (zmeny.staraCenaMesiacov !== undefined) z.staraCenaMesiacov = zmeny.staraCenaMesiacov
  if (zmeny.zadanieCienSDph !== undefined) z.zadanieCienSDph = zmeny.zadanieCienSDph
  await ulozNastaveniaDb(tx, z, ktoId, ocakavanaVerzia, 'nastavenia.ceny')
  return pravidlaCienDb(tx)
}
