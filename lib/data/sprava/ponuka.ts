/**
 * Texty ponuky v Nastaveniach (úvod, záver, platnosť ponuky v dňoch) – čítanie pre obrazovku Ponuka a PDF, zápis
 * so súbežnou úpravou (verzia riadku nastavení) a AuditLogom (entita `nastavenia`). Bez kontroly oprávnení.
 */
import { eq } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { nastavenia } from '@/lib/db/schema'
import type { TextyPonuky } from '@/lib/sprava/typy'
import { ulozNastaveniaDb } from '../jadro/nastavenia'
import { ChybaDat } from '../jadro/zakazky'

export async function nacitajTextyPonukyDb(tx: DbAleboTransakcia): Promise<TextyPonuky> {
  const [n] = await tx
    .select({ uvod: nastavenia.ponukaUvod, zaver: nastavenia.ponukaZaver, platnostDni: nastavenia.ponukaPlatnostDni, verziaRiadku: nastavenia.verziaRiadku })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  return n
}

/** Uloží texty ponuky (`ocakavanaVerzia` = verzia riadku nastavení, ktorú admin videl) a vráti čerstvé. */
export async function ulozTextyPonukyDb(
  tx: DbAleboTransakcia,
  texty: { uvod: string; zaver: string; platnostDni: number },
  ktoId: string,
  ocakavanaVerzia: number,
): Promise<TextyPonuky> {
  await ulozNastaveniaDb(tx, { ponukaUvod: texty.uvod, ponukaZaver: texty.zaver, ponukaPlatnostDni: texty.platnostDni }, ktoId, ocakavanaVerzia, 'nastavenia.ponuka')
  return nacitajTextyPonukyDb(tx)
}
