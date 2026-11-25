/**
 * Zákazka z importu Excelu (iba server – nie je to server action, lebo prijíma hotový výsledok importéra,
 * ktorý nesmie prísť z klienta). Formulár obrazovky volá `nahladImportu` a `zalozZakazkuZExcelu`
 * z lib/data/zakazky.ts; tie súbor spracujú na serveri.
 */
import { z } from '@/lib/zod'
import { db } from '@/lib/db/klient'
import { importujExcel, type ProblemImportu, type VysledokImportu } from '@/lib/import'
import type { VysledokZakazky } from '@/lib/kalkulacia'
import { predvoleneZNastaveni, zalozZakazkuZImportuDb } from './jadro/zakazky'
import { chyba, type Odpoved } from './odpovede'
import { nastavAktivnu, zapis } from './spolocne'
import type { SumyZakazky } from './typy'
import { dicSchema, icDphSchema, icoSchema, viesSchema } from '@/lib/vies/vstupy'

const textSchema = (max: number) => z.string().max(max, { error: `Text smie mať najviac ${max} znakov.` })

export const klientSchema = z
  .strictObject({
    meno: textSchema(200),
    adresa: textSchema(500),
    email: textSchema(254),
    telefon: textSchema(50),
    poznamka: textSchema(2000),
    /** firemný odberateľ (kolo k9): IČO, DIČ, IČ DPH a výsledok „Overiť vo VIES“ pre to isté IČ DPH */
    ico: icoSchema,
    dic: dicSchema,
    icDph: icDphSchema,
    vies: viesSchema.nullable(),
  })
  .partial()

export const novaZakazkaSchema = z.strictObject({
  nazov: z.string().trim().min(1, { error: 'Zadajte názov zákazky.' }).max(200, { error: 'Názov je príliš dlhý.' }),
  /** firma, ktorá ponuku vystavuje (výber v dialógu Nová zákazka pri dvoch a viac firmách); vynechaná = predvolená */
  firmaId: z.uuid({ error: 'Vybraná firma neexistuje.' }).optional(),
  klient: klientSchema.optional(),
})

export type VstupNovejZakazky = z.input<typeof novaZakazkaSchema>

export function prvaChyba(e: z.ZodError): string {
  return e.issues[0]?.message ?? 'Neplatné údaje.'
}

export function sumyZVysledku(v: VysledokZakazky): SumyZakazky {
  return {
    naklad: v.naklad.zaokruhlene,
    bezDph: v.dph.zaklad,
    dph: v.dph.dph,
    sDph: v.dph.sDph,
    platitelDph: v.platitelDph,
    zisk: v.zisk.zaokruhlene,
    pocetModulov: v.pocetZapnutych,
    pocetSUpozornenim: v.pocetModulovSUpozornenim,
  }
}

/** Import Excelu s predvolenou prirážkou a DPH z Nastavení (ANALYZA E3). */
export async function importujSubor(data: Uint8Array): Promise<VysledokImportu> {
  const predvolene = await predvoleneZNastaveni(db())
  return importujExcel(data, { predvolenaPrirazka: predvolene.prirazka, predvolenaSadzbaDph: predvolene.sadzbaDph })
}

/**
 * Založí zákazku z výsledku importéra (`importujExcel`) a aktivuje ju. Vráti aj problémy importu
 * (rovnaké, aké videl používateľ v náhľade). Overí prihlásenie a právo upravovať.
 */
export async function zalozZakazkuZImportu(
  vysledok: VysledokImportu,
  udaje: VstupNovejZakazky,
  nazovSuboru?: string,
): Promise<Odpoved<{ zakazkaId: string; verziaId: string; problemy: ProblemImportu[] }>> {
  return zapis('zalozZakazkuZImportu', async (ktoId) => {
    const overeny = novaZakazkaSchema.safeParse(udaje)
    if (!overeny.success) return chyba('neplatne', prvaChyba(overeny.error))
    const zalozena = await db().transaction((tx) => zalozZakazkuZImportuDb(tx, vysledok, overeny.data, ktoId, nazovSuboru))
    await nastavAktivnu(zalozena.zakazkaId, null)
    return { ok: true, zakazkaId: zalozena.zakazkaId, verziaId: zalozena.verziaId, problemy: vysledok.problemy }
  })
}
