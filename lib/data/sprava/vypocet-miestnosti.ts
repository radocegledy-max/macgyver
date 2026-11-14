/**
 * Výpočet plôch miestností v Nastaveniach (`nastavenia.vypocet_miestnosti`, docs/KONFIGURATOR-DYNAMICKY.md §7.3):
 * čítanie s verziou riadku nastavení a zápis so súbežnou úpravou a AuditLogom (entita `nastavenia`, id `1`, pole
 * `vypocetMiestnosti.<konštanta>`, operácia `nastavenia.vypocetMiestnosti` – jeden záznam za každú zmenenú
 * konštantu). Platí pre nové zákazky: pri založení sa skopíruje do verzie (`zalozZakazkuSRozpoctom`), existujúce
 * zákazky si nechajú svoju snímku. Ďalej značky miestností na výber v šablóne (z aktívnych definícií konfigurátorov
 * a zo šablón). Bez kontroly oprávnení – tú robia server actions v lib/sprava/akcie-miestnosti.ts.
 */
import { eq } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { nastavenia, sablonaMiestnosti } from '@/lib/db/schema'
import type { VypocetMiestnostiJson } from '@/lib/db/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import { formatujCas } from '@/lib/store/texty'
import type { VypocetMiestnostiSpravy } from '@/lib/sprava/typy'
import { znackyNaVyber } from '@/lib/sprava/vstupy-miestnosti'
import { zapisAudit, type ZaznamAuditu } from '../jadro/audit'
import { aktivneDefinicieDb, nacitajDefinicie } from '../jadro/definicie'
import { kanonicke } from '../jadro/prevod'
import { ChybaDat, KTO_SYSTEM } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { menaPouzivatelov, zaznamSpravy, zmenene } from './spolocne'

type Vypocet = VypocetMiestnostiSpravy['vypocet']

/** Konštanty v poradí formulára (a auditu). */
const KONSTANTY = ['plochaDveri', 'plochaOkna', 'sirkaDveri', 'vyskaDveri', 'vyskaMiestnosti'] as const

/** Konštanty z jsonb v kanonickom tvare („1.60“ → „1.6“). */
function kanonickyVypocet(j: VypocetMiestnostiJson): Vypocet {
  return {
    plochaDveri: kanonicke(j.plochaDveri),
    plochaOkna: kanonicke(j.plochaOkna),
    sirkaDveri: kanonicke(j.sirkaDveri),
    vyskaDveri: kanonicke(j.vyskaDveri),
    vyskaMiestnosti: kanonicke(j.vyskaMiestnosti),
  }
}

/** Výpočet plôch z Nastavení s verziou riadku nastavení a poslednou zmenou. */
export async function nacitajVypocetMiestnostiDb(tx: DbAleboTransakcia): Promise<VypocetMiestnostiSpravy> {
  const [n] = await tx
    .select({ vypocet: nastavenia.vypocetMiestnosti, verziaRiadku: nastavenia.verziaRiadku, zmenene: nastavenia.zmenene, zmenilId: nastavenia.zmenilId })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  const mena = await menaPouzivatelov(tx, [n.zmenilId])
  return { vypocet: kanonickyVypocet(n.vypocet), verziaRiadku: n.verziaRiadku, zmenene: zmenene(n, mena) }
}

/**
 * Uloží konštanty výpočtu plôch (`ocakavanaVerzia` = verzia riadku nastavení, ktorú admin videl – inak `konflikt`
 * s menom a časom). Nezmenené konštanty sa nezapisujú, bez zmeny žiadny zápis. Vráti čerstvé nastavenie.
 */
export async function ulozVypocetMiestnostiDb(tx: DbAleboTransakcia, vypocet: Vypocet, k: KontextZapisu, ocakavanaVerzia: number): Promise<VypocetMiestnostiSpravy> {
  const [n] = await tx.select().from(nastavenia).where(eq(nastavenia.id, 1)).for('update')
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  if (n.verziaRiadku !== ocakavanaVerzia) {
    const mena = await menaPouzivatelov(tx, [n.zmenilId])
    // bez autora zmenil nastavenia systém (naplnenie Správy, migrácia)
    const kto = n.zmenilId ? (mena.get(n.zmenilId) ?? 'niekto iný') : KTO_SYSTEM
    throw new ChybaDat('konflikt', `Nastavenia medzitým zmenil ${kto} (${formatujCas(n.zmenene.toISOString())}). Načítajte stránku znova.`, { konflikt: 'subezna' })
  }
  const stary = kanonickyVypocet(n.vypocetMiestnosti)
  const audit: ZaznamAuditu[] = []
  const novy: VypocetMiestnostiJson = { ...stary }
  for (const pole of KONSTANTY) {
    const h = kanonicke(vypocet[pole])
    novy[pole] = h
    if (!d(stary[pole]).eq(h)) audit.push(zaznamSpravy(k, 'nastavenia', '1', `vypocetMiestnosti.${pole}`, stary[pole], h))
  }
  if (audit.length > 0) {
    await tx.update(nastavenia).set({ vypocetMiestnosti: novy, zmenilId: k.ktoId }).where(eq(nastavenia.id, 1))
    await zapisAudit(tx, audit)
  }
  return nacitajVypocetMiestnostiDb(tx)
}

/** Značky miestností na výber v šablóne: z aktívnych definícií konfigurátorov a zo všetkých šablón (3 dotazy). */
export async function znackyMiestnostiDb(tx: DbAleboTransakcia): Promise<string[]> {
  const aktivne = await aktivneDefinicieDb(tx)
  const definicie = await nacitajDefinicie(tx, Object.values(aktivne))
  const sablony = await tx.select({ znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti)
  return znackyNaVyber(Object.values(definicie), sablony)
}
