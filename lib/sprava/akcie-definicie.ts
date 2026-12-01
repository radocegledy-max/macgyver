'use server'

/**
 * Server actions definície dynamického konfigurátora v Správe (docs/KONFIGURATOR-DYNAMICKY.md §7) – iba Admin:
 *
 * - `nacitajDefiniciuSpravy(kod)` – údaje editora (aktívna revízia, položky cenníka s cenou na čítanie, číselníky);
 * - `ulozDefiniciu(kod, dokument, ocakavanaVerzia)` – zod + `overDefiniciu` + položky cenníka a MJ v DB, zamykanie
 *   podľa verzie riadku nastavenia konfigurátora, revízie copy-on-write, audit;
 * - `polozkyPreDefiniciu(kod, ids)` – cena na čítanie a snímka novo vybraných položiek cenníka;
 * - `kartaPolozky(id)` – karty výrobkov konfigurátora položky cenníka (odkaz „Ponúknuť v konfigurátore“, 05);
 * - `ulozVolbuDoSpravy(vstup)` – „Uložiť do Správy“ zo zákazky (cena do cenníka, vlastná voľba alebo práca do
 *   aktívnej definície) v jednej transakcii; zákazka sa nemení;
 * - `zakazkyNaStarejPodobe(kod)` – rozpracované zákazky, ktoré si po uložení nechajú starú podobu (kolo k24 b-B3).
 *
 * Odpoveď `{ ok: true, … }` alebo `{ ok: false, dovod, sprava }` so slovenskou hláškou (konflikt verzie = „Načítať
 * znova“ ako inde v Správe).
 */
import { db } from '@/lib/db/klient'
import { chyba, type Odpoved } from '@/lib/data/odpovede'
import {
  kartaPolozkyDb,
  nacitajDefiniciuSpravyDb,
  polozkyDefinicieDb,
  ulozDefiniciuDb,
  ulozVolbuDoSpravyDb,
  type DataDefinicieSpravy,
  type PolozkaDefinicieSpravy,
  type VysledokUlozeniaDefinicie,
  type VysledokUlozeniaDoSpravy,
} from '@/lib/data/sprava/definicie'
import { modulySPredajomZCennikaDb } from '@/lib/data/sprava/cennik'
import { zakazkyNaStarejPodobeDb } from '@/lib/data/sprava/podoba-zakaziek'
import type { ZakazkaNaPodobe } from '@/lib/sprava/definicia/podoba'
import { prirazkyModulov } from '@/lib/data/sprava/spolocne'
import { citanieAdmina, zapisSpravy } from '@/lib/data/sprava/pristup'
import type { SnimkaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { vstupUlozeniaDoSpravySchema, type VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { idSpravySchema, modulKodSchema, prvaChybaSpravy } from './vstupy'

const KONFIGURATOR_NEEXISTUJE = chyba('neexistuje', 'Konfigurátor neexistuje.')
const platnaVerzia = (v: unknown): v is number | undefined => v === undefined || (typeof v === 'number' && Number.isInteger(v) && v > 0)

/** Údaje editora „Dlaždice a voľby“ jedného konfigurátora – Admin. */
export async function nacitajDefiniciuSpravy(kod: string): Promise<Odpoved<{ data: DataDefinicieSpravy }>> {
  return citanieAdmina('nacitajDefiniciuSpravy', async () => {
    if (!modulKodSchema.safeParse(kod).success) return KONFIGURATOR_NEEXISTUJE
    const data = await db().transaction((tx) => nacitajDefiniciuSpravyDb(tx, kod), { isolationLevel: 'repeatable read', accessMode: 'read only' })
    return { ok: true, data }
  })
}

/** Uloží definíciu (celý dokument) – Admin. `ocakavanaVerzia` = verzia riadku nastavenia konfigurátora. */
export async function ulozDefiniciu(kod: string, dokument: unknown, ocakavanaVerzia?: number): Promise<Odpoved<VysledokUlozeniaDefinicie>> {
  return zapisSpravy('ulozDefiniciu', async (admin) => {
    if (!modulKodSchema.safeParse(kod).success) return KONFIGURATOR_NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return chyba('neplatne', 'Neplatná verzia záznamu. Načítajte stránku znova.')
    const v = await db().transaction((tx) => ulozDefiniciuDb(tx, kod, dokument, { ktoId: admin.id, zdroj: 'rucne', operacia: 'definicia.uloz' }, ocakavanaVerzia))
    return { ok: true, ...v }
  })
}

/**
 * Rozpracované zákazky s obsahom v konfigurátore na starej podobe definície (kolo k24 b-B3) – editor ich po uložení
 * menuje v oznamu – Admin.
 */
export async function zakazkyNaStarejPodobe(kod: string): Promise<Odpoved<{ zakazky: ZakazkaNaPodobe[] }>> {
  return citanieAdmina('zakazkyNaStarejPodobe', async () => {
    if (!modulKodSchema.safeParse(kod).success) return KONFIGURATOR_NEEXISTUJE
    return { ok: true, zakazky: await zakazkyNaStarejPodobeDb(db(), kod) }
  })
}

/** Položky cenníka pre editor (cena na čítanie pri prirážke konfigurátora a snímka pre náhľady) – Admin. */
export async function polozkyPreDefiniciu(kod: string, ids: string[]): Promise<Odpoved<{ polozky: Record<string, PolozkaDefinicieSpravy>; ceny: Record<string, SnimkaCeny> }>> {
  return citanieAdmina('polozkyPreDefiniciu', async () => {
    if (!modulKodSchema.safeParse(kod).success) return KONFIGURATOR_NEEXISTUJE
    if (!Array.isArray(ids) || ids.length > 500 || ids.some((x) => !idSpravySchema.safeParse(x).success)) return chyba('neplatne', 'Neplatný zoznam položiek.')
    return {
      ok: true,
      ...(await db().transaction(
        async (tx) => {
          const p = await prirazkyModulov(tx)
          return polozkyDefinicieDb(tx, ids, p.moduly.get(kod) ?? p.globalna, (await modulySPredajomZCennikaDb(tx)).has(kod))
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      )),
    }
  })
}

/**
 * Správa → Cenník (Admin): konfigurátor položky má karty výrobkov (05 Podlaha) → kód a názov parametra kariet a karta,
 * ktorá položku už ponúka – odkaz „Ponúknuť v konfigurátore“ (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 13); null = nie.
 */
export async function kartaPolozky(polozkaId: string): Promise<Odpoved<{ karta: { kod: string; parameter: string; karta: string | null } | null }>> {
  return citanieAdmina('kartaPolozky', async () => {
    if (!idSpravySchema.safeParse(polozkaId).success) return chyba('neplatne', 'Neplatná položka.')
    return { ok: true, karta: await db().transaction((tx) => kartaPolozkyDb(tx, polozkaId), { isolationLevel: 'repeatable read', accessMode: 'read only' }) }
  })
}

/**
 * „Uložiť do Správy“ zo zákazky (iba Admin): prepis ceny ako nová cena položky cenníka (zdroj `zakazka`), vlastná
 * voľba alebo vlastná práca do aktívnej definície (bez položky → nová položka cenníka s cenou). Zákazka ostáva na
 * svojej revízii, jej voľba ostane vlastná.
 */
export async function ulozVolbuDoSpravy(vstup: VstupUlozeniaDoSpravy): Promise<Odpoved<VysledokUlozeniaDoSpravy>> {
  return zapisSpravy('ulozVolbuDoSpravy', async (admin) => {
    const v = vstupUlozeniaDoSpravySchema.safeParse(vstup)
    if (!v.success) return chyba('neplatne', prvaChybaSpravy(v.error))
    return { ok: true, ...(await db().transaction((tx) => ulozVolbuDoSpravyDb(tx, v.data, admin.id))) }
  })
}
