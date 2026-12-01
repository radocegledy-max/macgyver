/**
 * Rozpracované zákazky, ktoré si nechajú starú podobu definície konfigurátora (kolo k24 b-B3, R8 – strana editora):
 * modul konfigurátora je pripnutý na inú revíziu než aktívnu a v konfigurátore už niečo z dlaždíc je
 * (`maObsahZDlazdic`). Prázdny konfigurátor berie najnovšiu podobu (strana zákazky – balík B2), odoslaná verzia sa
 * nemení nikdy, archivovaná zákazka a vzor firmy sa nemenujú (ako „koho sa týka“ pri cenníku – k23 b-B4).
 */
import { and, eq, isNotNull, isNull, ne } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { modul, nastavenieModulu, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import { maObsahZDlazdic, type ZakazkaNaPodobe } from '@/lib/sprava/definicia/podoba'
import { VZOR_ZAKAZKA_ID } from '../jadro/zakazky'

/** Rozpracované zákazky s obsahom konfigurátora `kod` na starej podobe – najnovšie zmenené prvé, potom podľa názvu. */
export async function zakazkyNaStarejPodobeDb(tx: DbAleboTransakcia, kod: string): Promise<ZakazkaNaPodobe[]> {
  const [n] = await tx.select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
  if (!n?.definiciaId) return []
  const riadky = await tx
    .select({ id: zakazka.id, nazov: zakazka.nazov, zmenene: zakazka.zmenene, verzia: verziaRozpoctu.cislo, volby: modul.volby })
    .from(modul)
    .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.id, modul.verziaId))
    .innerJoin(zakazka, eq(zakazka.id, verziaRozpoctu.zakazkaId))
    .where(
      and(
        eq(modul.kod, kod),
        isNotNull(modul.definiciaId),
        ne(modul.definiciaId, n.definiciaId),
        eq(verziaRozpoctu.stav, 'rozpracovana'),
        isNull(zakazka.archivovanaKedy),
        ne(zakazka.id, VZOR_ZAKAZKA_ID),
      ),
    )
  const podla = new Map<string, { nazov: string; zmenene: number; verzia: number }>()
  for (const r of riadky) {
    if (!maObsahZDlazdic(r.volby)) continue
    const z = podla.get(r.id)
    if (!z || r.verzia > z.verzia) podla.set(r.id, { nazov: r.nazov, zmenene: r.zmenene.getTime(), verzia: r.verzia })
  }
  return [...podla.values()]
    .sort((a, b) => b.zmenene - a.zmenene || a.nazov.localeCompare(b.nazov, 'sk'))
    .map((z) => ({ nazov: z.nazov, verzia: z.verzia }))
}
