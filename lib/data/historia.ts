'use server'

/**
 * História zmien z AuditLogu (kto, kedy, pole, stará → nová hodnota, zdroj ručne / AI / import, dávka, AI návrh).
 * Smie každý prihlásený.
 */
import { pouzivatelAleboNic } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { historiaModuluDb, historiaPolozkyDb, type ZmenaVHistorii } from './jadro/audit'
import { jeUuid } from './jadro/prevod'

/** História položky; s `vsetkyVerzie` aj zmeny tej istej položky v ostatných verziách zákazky. */
export async function historiaPolozky(
  polozkaId: string,
  moznosti: { vsetkyVerzie?: boolean; limit?: number } = {},
): Promise<ZmenaVHistorii[]> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  if (!(await pouzivatelAleboNic())) return []
  if (!jeUuid(polozkaId)) return []
  return historiaPolozkyDb(db(), polozkaId, { vsetkyVerzie: moznosti.vsetkyVerzie, limit: obmedz(moznosti.limit) })
}

/** História modulu vo verzii (prirážka, zapnutie, poznámky, termín, platby); s `ajPolozky` aj jeho položky a sekcie. */
export async function historiaModulu(
  verziaId: string,
  kod: string,
  moznosti: { ajPolozky?: boolean; limit?: number } = {},
): Promise<ZmenaVHistorii[]> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  if (!(await pouzivatelAleboNic())) return []
  if (!jeUuid(verziaId) || !/^[a-z0-9-]{1,80}$/.test(kod)) return []
  return historiaModuluDb(db(), verziaId, kod, { ajPolozky: moznosti.ajPolozky, limit: obmedz(moznosti.limit) })
}

function obmedz(limit: number | undefined): number {
  return Math.max(1, Math.min(Math.trunc(limit ?? 200), 1_000))
}
