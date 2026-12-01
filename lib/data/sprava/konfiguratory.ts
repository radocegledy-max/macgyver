/**
 * Nastavenia konfigurátorov (`nastavenie_modulu`): poradie, skrytie a popis dlaždíc, zapnutie a prirážky v novej
 * zákazke, minimálna prirážka konfigurátora a predvolené texty novej zákazky (poznámky, termín, splátky). Chýbajúci
 * riadok = predvolené hodnoty (poradie podľa lib/moduly, zobrazený, zapnutý, prirážky spoločné, bez popisu a textov);
 * úprava ho založí. Bez kontroly oprávnení; AuditLog: entita `nastavenie_modulu`, id = kód modulu, jedno pole = jeden
 * záznam.
 */
import { and, eq, sql } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, nastavenia, nastavenieModulu } from '@/lib/db/schema'
import type { Cislo, Platba, Termin } from '@/lib/kalkulacia'
import { MODULY } from '@/lib/moduly'
import type { DetailKonfiguratora, NastaveniaKonfiguratorov, NastavenieKonfiguratora, ZobrazenieKonfiguratora } from '@/lib/sprava/typy'
import type { ZmenyKonfiguratora } from '@/lib/sprava/vstupy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { doStlpca, kanonicke } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import { modulySCennikomAkoNakupDb, type KontextZapisu } from './cennik'
import { novePoradie } from './ciselniky'
import { kanon, menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

/** Termín, ktorý dostane nová zákazka, keď konfigurátor nemá vlastný. */
export const PREDVOLENY_TERMIN: Termin = { rezim: 'dohoda', od: null, do: null, text: '' }

/** Splátky z DB v kanonickom tvare („0.50“ → „0.5“). */
function platby(x: readonly { podiel: string; udalost: string }[]): Platba[] {
  return x.map((p) => ({ podiel: kanonicke(p.podiel), udalost: p.udalost }))
}

/** Spoločné prirážky z Nastavení (predvolená, minimálna). */
async function spolocnePrirazky(tx: DbAleboTransakcia): Promise<{ predvolenaPrirazka: Cislo; minimalnaPrirazka: Cislo | null }> {
  const [n] = await tx.select({ p: nastavenia.predvolenaPrirazka, m: nastavenia.minimalnaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  return { predvolenaPrirazka: kanonicke(n?.p ?? '0.2'), minimalnaPrirazka: kanon(n?.m ?? null) }
}

/** 18 konfigurátorov s nastaveniami (aj predvolenými, keď riadok chýba) v poradí dlaždíc. */
export async function nastaveniaKonfiguratorovDb(tx: DbAleboTransakcia): Promise<NastaveniaKonfiguratorov> {
  const spolocne = await spolocnePrirazky(tx)
  const riadky = new Map((await tx.select().from(nastavenieModulu)).map((r) => [r.modulKod, r]))
  const akoNakup = await modulySCennikomAkoNakupDb(tx)
  const mena = await menaPouzivatelov(tx, [...riadky.values()].map((r) => r.zmenilId))
  const moduly = MODULY.map((m): NastavenieKonfiguratora => {
    const r = riadky.get(m.kod)
    const prirazka = kanon(r?.predvolenaPrirazka ?? null)
    const minimalna = kanon(r?.minimalnaPrirazka ?? null)
    return {
      kod: m.kod,
      nazov: m.nazov,
      cislo: m.cislo,
      skupina: m.skupina,
      poradie: r?.poradie ?? m.cislo,
      skryty: r?.skryty ?? false,
      predvoleneZapnuty: r?.predvoleneZapnuty ?? false,
      predvolenaPrirazka: prirazka,
      efektivnaPrirazka: prirazka ?? spolocne.predvolenaPrirazka,
      minimalnaPrirazka: minimalna,
      efektivnaMinimalnaPrirazka: minimalna ?? spolocne.minimalnaPrirazka,
      popis: r?.popis ?? '',
      predvolenePoznamky: [...(r?.predvolenePoznamky ?? [])],
      predvolenyTermin: { ...PREDVOLENY_TERMIN, ...(r?.predvolenyTermin ?? {}) },
      predvolenePlatby: platby(r?.predvolenePlatby ?? []),
      // aktívna definícia (dlaždice) – záložky nastavenia a stĺpec Zostavy v zozname (kolo k21 B4, B5)
      maDefiniciu: (r?.definiciaId ?? null) !== null,
      // cena z cenníka dodávateľa ako nákup (k25 R3) – náhľad predaja v cenníku ako v zákazke (fáza C)
      ...(akoNakup.has(m.kod) ? { cennikAkoNakup: true as const } : {}),
      verziaRiadku: r?.verziaRiadku ?? null,
      zmenene: r ? zmenene(r, mena) : null,
    }
  }).sort((a, b) => a.poradie - b.poradie || a.cislo - b.cislo)
  return { ...spolocne, moduly }
}

/** Poradie, skrytie a popis dlaždíc rozcestníka (pre každého prihláseného). */
export async function zobrazenieKonfiguratorovDb(tx: DbAleboTransakcia): Promise<ZobrazenieKonfiguratora[]> {
  return (await nastaveniaKonfiguratorovDb(tx)).moduly.map((m) => ({ kod: m.kod, poradie: m.poradie, skryty: m.skryty, popis: m.popis }))
}

/** Počet aktívnych položiek cenníka konfigurátora a z nich bez ceny k dátumu (2 dotazy). */
export async function suhrnCennikaModuluDb(tx: DbAleboTransakcia, kod: string, datum: string = dnesnyDatum()): Promise<{ pocetPoloziek: number; bezCeny: number }> {
  const polozky = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, kod), eq(katalogPolozka.aktivna, true)))
  if (polozky.length === 0) return { pocetPoloziek: 0, bezCeny: 0 }
  const ceny = await tx
    .select({ id: katalogCena.id, kp: katalogCena.katalogPolozkaId, platnostOd: katalogCena.platnostOd, vytvorene: katalogCena.vytvorene, nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena })
    .from(katalogCena)
    .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
    .where(and(eq(katalogPolozka.modulKod, kod), eq(katalogPolozka.aktivna, true), sql`${katalogCena.platnostOd} <= ${datum}`))
  const podla = new Map<string, { id: string; platnostOd: string; vytvorene: string; maCenu: boolean }[]>()
  for (const c of ceny) {
    const z = podla.get(c.kp) ?? []
    z.push({ id: c.id, platnostOd: c.platnostOd, vytvorene: c.vytvorene.toISOString(), maCenu: c.nakupMj !== null || c.cennikovaCena !== null })
    podla.set(c.kp, z)
  }
  const bezCeny = polozky.filter((p) => !aktualnaCena(podla.get(p.id) ?? [], datum)?.maCenu).length
  return { pocetPoloziek: polozky.length, bezCeny }
}

/** Stránka nastavení jedného konfigurátora: nastavenie, spoločné prirážky, súhrn cenníka a susedia (poradie 1 – 18). */
export async function detailKonfiguratoraDb(tx: DbAleboTransakcia, kod: string): Promise<DetailKonfiguratora | null> {
  const index = MODULY.findIndex((m) => m.kod === kod)
  if (index < 0) return null
  const v = await nastaveniaKonfiguratorovDb(tx)
  const nastavenie = v.moduly.find((m) => m.kod === kod) as NastavenieKonfiguratora
  const sused = (i: number) => {
    const m = MODULY[i]
    return m ? { kod: m.kod, nazov: m.nazov, cislo: m.cislo } : null
  }
  return {
    nastavenie,
    spolocne: { predvolenaPrirazka: v.predvolenaPrirazka, minimalnaPrirazka: v.minimalnaPrirazka },
    cennik: await suhrnCennikaModuluDb(tx, kod),
    predchadzajuci: sused(index - 1),
    dalsi: sused(index + 1),
  }
}

/** Polia nastavenia konfigurátora, ktoré mení úprava (názvy = polia v AuditLogu). */
const POLIA = [
  'skryty',
  'predvoleneZapnuty',
  'predvolenaPrirazka',
  'minimalnaPrirazka',
  'popis',
  'predvolenePoznamky',
  'predvolenyTermin',
  'predvolenePlatby',
] as const satisfies readonly (keyof ZmenyKonfiguratora)[]

const PRIRAZKY = new Set<string>(['predvolenaPrirazka', 'minimalnaPrirazka'])

type RiadokNastavenia = typeof nastavenieModulu.$inferSelect

/** Hodnota poľa v tvare, ako ho porovnáva a zapisuje AuditLog (čísla kanonicky). */
function staraHodnota(r: RiadokNastavenia, pole: (typeof POLIA)[number]): unknown {
  if (pole === 'predvolenaPrirazka' || pole === 'minimalnaPrirazka') return kanon(r[pole])
  if (pole === 'predvolenePlatby') return platby(r.predvolenePlatby)
  if (pole === 'predvolenyTermin') return { ...PREDVOLENY_TERMIN, ...r.predvolenyTermin }
  return r[pole]
}

/** Úprava nastavenia konfigurátora (riadok sa založí s predvolenými hodnotami, ak chýba). Vráti verziu riadku. */
export async function upravNastavenieKonfiguratoraDb(
  tx: DbAleboTransakcia,
  kod: string,
  zmeny: ZmenyKonfiguratora,
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<number> {
  const modul = MODULY.find((m) => m.kod === kod)
  if (!modul) throw new ChybaDat('neexistuje', 'Konfigurátor neexistuje.')
  await tx.insert(nastavenieModulu).values({ modulKod: kod, poradie: modul.cislo, zmenilId: k.ktoId }).onConflictDoNothing()
  const [r] = await tx.select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod)).for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Konfigurátor neexistuje.')
  await overVerziu(tx, r, ocakavanaVerzia, `Nastavenie konfigurátora „${modul.nazov}“`)
  const nove: Record<string, unknown> = {}
  const audit: ZaznamAuditu[] = []
  for (const pole of POLIA) {
    const h = zmeny[pole]
    if (h === undefined) continue
    const stara = staraHodnota(r, pole)
    if (rovnakeHodnoty(stara, h, PRIRAZKY.has(pole))) continue
    nove[pole] = PRIRAZKY.has(pole) && typeof h === 'string' ? doStlpca(h, 'podiel', 'Prirážka') : h
    audit.push(zaznamSpravy(k, 'nastavenie_modulu', kod, pole, stara, h))
  }
  if (audit.length === 0) return r.verziaRiadku
  const [u] = await tx.update(nastavenieModulu).set({ ...nove, zmenilId: k.ktoId }).where(eq(nastavenieModulu.modulKod, kod)).returning({ verziaRiadku: nastavenieModulu.verziaRiadku })
  await zapisAudit(tx, audit)
  return u!.verziaRiadku
}

/** Poradie dlaždíc: zoznam kódov modulov (neuvedené idú za ne v pôvodnom poradí). Vráti počet zmenených. */
export async function zoradKonfiguratoryDb(tx: DbAleboTransakcia, kody: readonly string[], k: KontextZapisu): Promise<number> {
  const terajsie = (await nastaveniaKonfiguratorovDb(tx)).moduly.map((m) => ({ kluc: m.kod, poradie: m.poradie }))
  const zmeny = novePoradie(terajsie, kody)
  for (const z of zmeny) {
    await tx
      .insert(nastavenieModulu)
      .values({ modulKod: z.kluc, poradie: z.nove, zmenilId: k.ktoId })
      .onConflictDoUpdate({ target: nastavenieModulu.modulKod, set: { poradie: z.nove, zmenilId: k.ktoId } })
  }
  await zapisAudit(tx, zmeny.map((z) => zaznamSpravy(k, 'nastavenie_modulu', z.kluc, 'poradie', z.stare, z.nove)))
  return zmeny.length
}
