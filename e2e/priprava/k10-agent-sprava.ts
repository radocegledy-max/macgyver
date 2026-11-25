import { and, eq, inArray, like, or, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { agentNavrh, agentPravidlo, agentSkript, katalogPolozka, modul, nastavenieModulu, polozka, sekcia, zakazka } from '../../lib/db/schema/index.ts'
import { odosliVerziuDb, poslednaVerzia, zalozPrazdnuZakazkuDb } from '../../lib/data/jadro/zakazky.ts'

/**
 * Príprava E2E Správy → Agent (`e2e/k10-agent-sprava.spec.ts`): vlastné položky cenníka v konfigurátore Kovovýroba
 * (bez pravidiel súvislostí v kóde) a 6 odoslaných ponúk, v ktorých sa opakujú – zvyklosti z nich navrhnú skript
 * (Zábradlie + Kotvy v 6 zo 6), „zvyčajne aj“ (Náter ↔ Doprava v 3 z 3) a prirážku 30 % (v 4 zo 6). `upracZvyklosti`
 * zmaže zákazky, položky, návrhy, pravidlá a skripty testu a vráti predvolenú prirážku konfigurátora.
 */

export const KONFIGURATOR = { kod: 'kovovyroba', nazov: 'Kovovýroba' } as const
export const PREDPONA_ZAKAZKY = 'E2E Agent zvyklosti'
export const POLOZKY = { zabradlie: 'E2E Agent – Zábradlie', kotvy: 'E2E Agent – Kotvy', nater: 'E2E Agent – Náter', doprava: 'E2E Agent – Doprava' } as const
/** skripty, ktoré test zakladá cez rozhranie (názvy začínajú týmto) */
export const PREDPONA_SKRIPTU = 'E2E skript'

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-agent' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** predvolená prirážka konfigurátora pred testom (upratanie ju vráti); undefined = ešte neprečítaná */
let povodnaPrirazka: string | null | undefined

/** Položky cenníka testu (založí ich, ak nie sú) a 6 odoslaných ponúk. Vráti id položiek podľa kľúča. */
export async function pripravZvyklosti(): Promise<Record<keyof typeof POLOZKY, string>> {
  if (povodnaPrirazka === undefined) povodnaPrirazka = await predvolenaPrirazka()
  await upracZvyklosti()
  return sDatabazou(async (databaza) =>
    databaza.transaction(async (tx) => {
      const ids = {} as Record<keyof typeof POLOZKY, string>
      for (const [kluc, nazov] of Object.entries(POLOZKY) as [keyof typeof POLOZKY, string][]) {
        const [r] = await tx.insert(katalogPolozka).values({ nazov, mj: 'ks', modulKod: KONFIGURATOR.kod, sekcia: '' }).returning({ id: katalogPolozka.id })
        ids[kluc] = r!.id
      }
      const ponuky: { polozky: (keyof typeof POLOZKY)[]; prirazka?: string }[] = [
        { polozky: ['zabradlie', 'kotvy', 'nater', 'doprava'], prirazka: '0.3' },
        { polozky: ['zabradlie', 'kotvy', 'nater', 'doprava'], prirazka: '0.3' },
        { polozky: ['zabradlie', 'kotvy', 'nater', 'doprava'] },
        { polozky: ['zabradlie', 'kotvy'], prirazka: '0.3' },
        { polozky: ['zabradlie', 'kotvy'], prirazka: '0.3' },
        { polozky: ['zabradlie', 'kotvy'] },
      ]
      for (const [i, p] of ponuky.entries()) {
        const z = await zalozPrazdnuZakazkuDb(tx, { nazov: `${PREDPONA_ZAKAZKY} ${i + 1}` }, null)
        const v = (await poslednaVerzia(tx, z.zakazkaId))!
        const [m] = await tx.select().from(modul).where(and(eq(modul.verziaId, v.id), eq(modul.kod, KONFIGURATOR.kod)))
        await tx.update(modul).set({ zapnuty: true, ...(p.prirazka ? { prirazka: p.prirazka } : {}) }).where(eq(modul.id, m!.id))
        let [s] = await tx.select().from(sekcia).where(eq(sekcia.modulId, m!.id)).limit(1)
        if (!s) [s] = await tx.insert(sekcia).values({ modulId: m!.id, nazov: 'Konštrukcie', poradie: 1 }).returning()
        for (const [j, k] of p.polozky.entries()) {
          await tx.insert(polozka).values({ modulId: m!.id, sekciaId: s!.id, poradie: j + 1, predmet: POLOZKY[k], mj: 'ks', mnozstvo: '1', katalogPolozkaId: ids[k] })
        }
        await odosliVerziuDb(tx, v.id, null)
      }
      return ids
    }),
  )
}

/** Zmaže dáta testu (zákazky aj s odoslanými verziami, položky cenníka, návrhy, pravidlá, skripty) a vráti prirážku. */
export async function upracZvyklosti(): Promise<void> {
  await sDatabazou(async (databaza) => {
    const polozky = (await databaza.select({ id: katalogPolozka.id }).from(katalogPolozka).where(like(katalogPolozka.nazov, 'E2E Agent – %'))).map((p) => p.id)
    await databaza.delete(agentNavrh).where(or(sql`${agentNavrh.obsah}::text like '%E2E Agent – %'`, sql`${agentNavrh.dokaz}::text like ${`%${PREDPONA_ZAKAZKY}%`}`))
    if (polozky.length > 0) await databaza.delete(agentPravidlo).where(or(inArray(agentPravidlo.akKatalogPolozkaId, polozky), inArray(agentPravidlo.pridatKatalogPolozkaId, polozky)))
    await databaza.delete(agentSkript).where(or(like(agentSkript.nazov, `${PREDPONA_SKRIPTU}%`), sql`${agentSkript.kroky}::text like '%E2E Agent – %'`, like(agentSkript.nazov, `Zvyčajné položky – ${KONFIGURATOR.nazov}%`)))
    const zakazky = (await databaza.select({ id: zakazka.id }).from(zakazka).where(like(zakazka.nazov, `${PREDPONA_ZAKAZKY}%`))).map((z) => z.id)
    if (zakazky.length > 0) await databaza.delete(zakazka).where(inArray(zakazka.id, zakazky))
    if (polozky.length > 0) await databaza.delete(katalogPolozka).where(inArray(katalogPolozka.id, polozky))
    if (povodnaPrirazka !== undefined) await databaza.update(nastavenieModulu).set({ predvolenaPrirazka: povodnaPrirazka }).where(eq(nastavenieModulu.modulKod, KONFIGURATOR.kod))
  })
}

/** Predvolená prirážka konfigurátora testu v Správe (podiel) – null = spoločná. */
export async function predvolenaPrirazka(): Promise<string | null> {
  return sDatabazou(async (databaza) => (await databaza.select({ p: nastavenieModulu.predvolenaPrirazka }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KONFIGURATOR.kod)))[0]?.p ?? null)
}
