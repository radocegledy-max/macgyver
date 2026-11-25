/**
 * Prijaté pravidlá „zvyčajne aj“ (`agent_pravidlo`) na čítanie v Skladaní – aktívne pravidlá konfigurátora s názvami
 * položiek cenníka (lib/agent/zvycajne.ts). Zápis (prijatie návrhu, prepínač) je v lib/data/agent/zvyklosti.ts.
 */
import { and, asc, eq } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { agentPravidlo, katalogPolozka } from '@/lib/db/schema'
import type { PravidloZvycajne } from '@/lib/agent/zvycajne'
import { pravidloKrokuSchema } from '@/lib/agent/kroky'

const ak = alias(katalogPolozka, 'ak')
const pridat = alias(katalogPolozka, 'pridat')

/** Aktívne pravidlá konfigurátora (položky cenníka B musia byť aktívne). */
export async function pravidlaZvycajneDb(tx: DbAleboTransakcia, modulKod: string): Promise<PravidloZvycajne[]> {
  const riadky = await tx
    .select({ p: agentPravidlo, akNazov: ak.nazov, pridatNazov: pridat.nazov, pridatAktivna: pridat.aktivna })
    .from(agentPravidlo)
    .innerJoin(ak, eq(ak.id, agentPravidlo.akKatalogPolozkaId))
    .innerJoin(pridat, eq(pridat.id, agentPravidlo.pridatKatalogPolozkaId))
    .where(and(eq(agentPravidlo.modulKod, modulKod), eq(agentPravidlo.aktivne, true)))
    .orderBy(asc(agentPravidlo.vytvorene), asc(agentPravidlo.id))
  return riadky.flatMap((r) => {
    const pravidlo = pravidloKrokuSchema.safeParse(r.p.pravidlo)
    if (!pravidlo.success || !r.pridatAktivna) return []
    return [
      {
        id: r.p.id,
        modul: r.p.modulKod,
        akId: r.p.akKatalogPolozkaId,
        akNazov: r.akNazov,
        pridatId: r.p.pridatKatalogPolozkaId,
        pridatNazov: r.pridatNazov,
        pravidlo: pravidlo.data,
        pocet: r.p.pocet,
        z: r.p.z,
      },
    ]
  })
}
