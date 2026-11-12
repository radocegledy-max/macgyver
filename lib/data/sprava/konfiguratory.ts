/**
 * Nastavenia konfigurátorov (`nastavenie_modulu`): poradie a skrytie dlaždíc, zapnutie a predvolená prirážka v novej
 * zákazke. Chýbajúci riadok = predvolené hodnoty (poradie podľa lib/moduly, zobrazený, zapnutý, prirážka z Nastavení);
 * úprava ho založí. Bez kontroly oprávnení; AuditLog: entita `nastavenie_modulu`, id = kód modulu.
 */
import { eq } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { nastavenia, nastavenieModulu } from '@/lib/db/schema'
import type { Cislo } from '@/lib/kalkulacia'
import { MODULY } from '@/lib/moduly'
import type { NastaveniaKonfiguratorov, NastavenieKonfiguratora, ZobrazenieKonfiguratora } from '@/lib/sprava/typy'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { doStlpca, kanonicke } from '../jadro/prevod'
import { ChybaDat } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { novePoradie } from './ciselniky'
import { kanon, menaPouzivatelov, overVerziu, rovnakeHodnoty, zaznamSpravy, zmenene } from './spolocne'

/** 18 konfigurátorov s nastaveniami (aj predvolenými, keď riadok chýba) v poradí dlaždíc. */
export async function nastaveniaKonfiguratorovDb(tx: DbAleboTransakcia): Promise<NastaveniaKonfiguratorov> {
  const [n] = await tx.select({ p: nastavenia.predvolenaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))
  const globalna = kanonicke(n?.p ?? '0.2')
  const riadky = new Map((await tx.select().from(nastavenieModulu)).map((r) => [r.modulKod, r]))
  const mena = await menaPouzivatelov(tx, [...riadky.values()].map((r) => r.zmenilId))
  const moduly = MODULY.map((m): NastavenieKonfiguratora => {
    const r = riadky.get(m.kod)
    const prirazka = kanon(r?.predvolenaPrirazka ?? null)
    return {
      kod: m.kod,
      nazov: m.nazov,
      cislo: m.cislo,
      skupina: m.skupina,
      poradie: r?.poradie ?? m.cislo,
      skryty: r?.skryty ?? false,
      predvoleneZapnuty: r?.predvoleneZapnuty ?? true,
      predvolenaPrirazka: prirazka,
      efektivnaPrirazka: prirazka ?? globalna,
      verziaRiadku: r?.verziaRiadku ?? null,
      zmenene: r ? zmenene(r, mena) : null,
    }
  }).sort((a, b) => a.poradie - b.poradie || a.cislo - b.cislo)
  return { predvolenaPrirazka: globalna, moduly }
}

/** Poradie a skrytie dlaždíc rozcestníka (pre každého prihláseného). */
export async function zobrazenieKonfiguratorovDb(tx: DbAleboTransakcia): Promise<ZobrazenieKonfiguratora[]> {
  return (await nastaveniaKonfiguratorovDb(tx)).moduly.map((m) => ({ kod: m.kod, poradie: m.poradie, skryty: m.skryty }))
}

export type ZmenyKonfiguratora = { skryty?: boolean; predvoleneZapnuty?: boolean; predvolenaPrirazka?: Cislo | null }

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
  for (const pole of ['skryty', 'predvoleneZapnuty', 'predvolenaPrirazka'] as const) {
    const h = zmeny[pole]
    if (h === undefined) continue
    const stara = pole === 'predvolenaPrirazka' ? kanon(r.predvolenaPrirazka) : r[pole]
    if (rovnakeHodnoty(stara, h, pole === 'predvolenaPrirazka')) continue
    nove[pole] = pole === 'predvolenaPrirazka' && typeof h === 'string' ? doStlpca(h, 'podiel', 'Prirážka') : h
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
