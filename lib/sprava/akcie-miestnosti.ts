'use server'

/**
 * Server actions šablóny miestností a výpočtu plôch (docs/KONFIGURATOR-DYNAMICKY.md §6.4, §7.3) – vzor akcií šablóny
 * miestností v lib/sprava/akcie.ts (zoznam, zmazanie a poradie ostávajú tam):
 * - Správa → Jednotky a miestnosti → Miestnosti: nová miestnosť a úprava s predvolenými rozmermi, dverami, oknami,
 *   značkami a „v novej zákazke“; výpočet plôch (konštanty v Nastaveniach) a značky na výber – zapisuje iba Admin,
 *   číta Admin a Rozpočtár (`zapisSpravy`, `citanieSpravy`), súbežná úprava cez verziu riadku, audit;
 * - krok 2 zákazky: aktívne šablóny miestností pre čipy – každý prihlásený (Čitateľ ich nepoužije, ale nevadia).
 * Vstupy overujú Zod schémy z lib/sprava/vstupy-miestnosti.ts (tie isté ako vo formulári). Odpoveď `{ ok: true, … }`
 * alebo `{ ok: false, dovod, sprava }` so slovenskou hláškou.
 */
import { sablonaMiestnosti } from '@/lib/db/schema'
import { db } from '@/lib/db/klient'
import type { z } from '@/lib/zod'
import { chyba, type Odpoved } from '@/lib/data/odpovede'
import { ChybaDat } from '@/lib/data/jadro/zakazky'
import type { KontextZapisu } from '@/lib/data/sprava/cennik'
import { upravSablonuMiestnostiDb, zalozSablonuMiestnostiDb, zoznamSablonMiestnostiDb } from '@/lib/data/sprava/ciselniky'
import { citaniePrihlaseneho, citanieSpravy, zapisSpravy } from '@/lib/data/sprava/pristup'
import { nacitajVypocetMiestnostiDb, ulozVypocetMiestnostiDb, znackyMiestnostiDb } from '@/lib/data/sprava/vypocet-miestnosti'
import { sablonaMiestnostiDb } from '@/lib/data/jadro/definicie'
import type { SablonaMiestnosti as SablonaMiestnostiZakazky } from '@/lib/kalkulacia/konfigurator'
import type { SablonaMiestnosti, VypocetMiestnostiSpravy } from './typy'
import { idSpravySchema, poleChybySpravy, prvaChybaSpravy } from './vstupy'
import {
  kodNovejMiestnosti,
  novaSablonaMiestnostiSchema,
  vypocetMiestnostiFormularSchema,
  zmenySablonyMiestnostiFormularSchema,
  type PoliaSablonyMiestnosti,
  type VstupVypoctuMiestnosti,
  type VstupZmienSablonyMiestnosti,
} from './vstupy-miestnosti'

const kontext = (ktoId: string, operacia: string): KontextZapisu => ({ ktoId, zdroj: 'rucne', operacia })
const NEEXISTUJE = chyba('neexistuje', 'Záznam neexistuje – načítajte stránku znova.')
const ZLA_VERZIA = chyba('neplatne', 'Neplatná verzia záznamu. Načítajte stránku znova.')
const platnaVerzia = (v: unknown): v is number | undefined => v === undefined || (typeof v === 'number' && Number.isInteger(v) && v > 0)
const chybaVstupu = (e: z.ZodError) => chyba('neplatne', prvaChybaSpravy(e), { pole: poleChybySpravy(e) })

/** Šablóna s údajmi na výber (Správa): miestnosti a značky z definícií a šablón. */
export type SablonaMiestnostiSpravy = { miestnosti: SablonaMiestnosti[]; znacky: string[] }

const sablona = async (): Promise<{ ok: true } & SablonaMiestnostiSpravy> => {
  const [miestnosti, znacky] = await Promise.all([zoznamSablonMiestnostiDb(db()), znackyMiestnostiDb(db())])
  return { ok: true, miestnosti, znacky }
}

/** Miestnosti šablóny (aj neaktívne) a značky na výber – Admin, Rozpočtár. */
export async function sablonaMiestnostiSpravy(): Promise<Odpoved<SablonaMiestnostiSpravy>> {
  return citanieSpravy('sablonaMiestnostiSpravy', sablona)
}

/** Pokusy o jedinečný kód, keď iný Admin medzitým založil miestnosť s tým istým kódom. */
const POKUSY_O_KOD = 3

/**
 * Nová miestnosť šablóny s predvolenými údajmi (na koniec poradia) – Admin. Kód vznikne z názvu v tej istej
 * transakcii (`kodNovejMiestnosti` nad kódmi všetkých šablón – kolo k21 B8); súbežné založenie toho istého kódu sa
 * skúsi znova s ďalšou príponou.
 */
export async function zalozMiestnostSablony(vstup: PoliaSablonyMiestnosti): Promise<Odpoved<SablonaMiestnostiSpravy>> {
  return zapisSpravy('zalozMiestnostSablony', async (admin) => {
    const v = novaSablonaMiestnostiSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    for (let pokus = 1; ; pokus++) {
      try {
        await db().transaction(async (tx) => {
          const kody = (await tx.select({ kod: sablonaMiestnosti.kod }).from(sablonaMiestnosti)).map((r) => r.kod)
          await zalozSablonuMiestnostiDb(tx, { ...v.data, kod: kodNovejMiestnosti(v.data.nazov, kody) }, kontext(admin.id, 'sablonaMiestnosti.zaloz'))
        })
        return sablona()
      } catch (e) {
        if (!(e instanceof ChybaDat && e.detail.konflikt === 'duplicita') || pokus >= POKUSY_O_KOD) throw e
      }
    }
  })
}

/** Úprava miestnosti šablóny (iba zmenené polia, aj aktívnosť) so súbežnou úpravou – Admin. */
export async function upravMiestnostSablony(id: string, zmeny: VstupZmienSablonyMiestnosti & { aktivna?: boolean }, ocakavanaVerzia?: number): Promise<Odpoved<SablonaMiestnostiSpravy>> {
  return zapisSpravy('upravMiestnostSablony', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenySablonyMiestnostiFormularSchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => upravSablonuMiestnostiDb(tx, id, v.data, kontext(admin.id, 'sablonaMiestnosti.uprav'), ocakavanaVerzia))
    return sablona()
  })
}

/** Výpočet plôch z Nastavení (konštanty s verziou riadku) – Admin, Rozpočtár. */
export async function vypocetMiestnosti(): Promise<Odpoved<{ vypocet: VypocetMiestnostiSpravy }>> {
  return citanieSpravy('vypocetMiestnosti', async () => ({ ok: true, vypocet: await nacitajVypocetMiestnostiDb(db()) }))
}

/** Uloží výpočet plôch (platí pre nové zákazky; existujúce si nechajú svoj) – Admin. */
export async function ulozVypocetMiestnosti(vstup: VstupVypoctuMiestnosti, ocakavanaVerzia: number): Promise<Odpoved<{ vypocet: VypocetMiestnostiSpravy }>> {
  return zapisSpravy('ulozVypocetMiestnosti', async (admin) => {
    if (typeof ocakavanaVerzia !== 'number' || !platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = vypocetMiestnostiFormularSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    const vypocet = await db().transaction((tx) => ulozVypocetMiestnostiDb(tx, v.data, kontext(admin.id, 'nastavenia.vypocetMiestnosti'), ocakavanaVerzia))
    return { ok: true, vypocet }
  })
}

/** Aktívne šablóny miestností pre čipy v kroku 2 a v konfigurátore – každý prihlásený. */
export async function sablonaMiestnostiZakazky(): Promise<Odpoved<{ sablona: SablonaMiestnostiZakazky[] }>> {
  return citaniePrihlaseneho('sablonaMiestnostiZakazky', async () => ({ ok: true, sablona: await sablonaMiestnostiDb(db()) }))
}
