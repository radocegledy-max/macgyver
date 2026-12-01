'use server'

/**
 * Firmy, ktoré vystavujú ponuku (kolo k9) – server actions Správy → Firmy a ponuka (**iba Admin**; Rozpočtár a Len na
 * čítanie dostanú `pristup`) a výber firmy pre zákazku (`firmyNaVyber` – každý prihlásený).
 *
 * Každý zápis overí vstup Zod schémou (`lib/firmy/vstupy.ts`, texty `lib/sprava/vstupy.ts`), súbežnú úpravu (verzia
 * riadku firmy, ktorú admin videl), zapíše AuditLog (entita `firma`) a vráti čerstvú firmu. Logo: PNG / JPG bez zmeny,
 * SVG sa pred uložením vykreslí do PNG (`lib/nastavenia/logo.ts`). Dátová vrstva: `lib/data/sprava/firmy.ts`.
 */
import { db } from '@/lib/db/klient'
import type { CislovanieFiriem } from '@/lib/firmy/cislovanie'
import { udajeFirmySchema, type Firma, type FirmaNaVyber, type VstupFirmy } from '@/lib/firmy/vstupy'
import { HLASKY_LOGA, MAX_LOGO_B, spracujLogo } from '@/lib/nastavenia/logo'
import type { RozpracovanaZakazka } from '@/lib/sprava/typy'
import { textyPonukySchema, type VstupTextovPonuky } from '@/lib/sprava/vstupy'
import { jeUuid } from './jadro/prevod'
import { chyba, type Odpoved } from './odpovede'
import { akciaAdmina } from './spolocne'
import { citaniePrihlaseneho } from './sprava/pristup'
import {
  cislovanieFiriemDb,
  detailFirmyDb,
  firmyNaVyberDb,
  kopirujFirmuDb,
  nastavAktivnuFirmuDb,
  nastavLogoFirmyDb,
  nastavPredvolenuFirmuDb,
  POLIA_FIRMY_V_PONUKE,
  upravTextyFirmyDb,
  upravUdajeFirmyDb,
  zalozFirmuDb,
  zmazFirmuDb,
  zoznamFiriemDb,
} from './sprava/firmy'
import { rozpracovaneZakazkyFirmyDb } from './sprava/vratenie'

const NEEXISTUJE = chyba('neexistuje', 'Firma neexistuje. Načítajte stránku znova.')
const ZLA_VERZIA = chyba('neplatne', 'Chýba verzia firmy. Načítajte stránku znova.')

const platnaVerzia = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0
const kontext = (ktoId: string, operacia: string) => ({ ktoId, zdroj: 'rucne' as const, operacia })

async function firmaAleboChyba(id: string): Promise<Odpoved<{ firma: Firma }>> {
  const f = await detailFirmyDb(db(), id)
  return f ? { ok: true, firma: f } : NEEXISTUJE
}

function chybaVstupu(e: { issues: readonly { message: string; path: readonly PropertyKey[] }[] }) {
  const i = e.issues[0]
  return chyba('neplatne', i?.message ?? 'Údaje nie sú platné.', i?.path[0] !== undefined ? { pole: String(i.path[0]) } : {})
}

/** Všetky firmy (logo, údaje, texty, predvolená, aktívna, počet zákaziek) – Admin. */
export async function zoznamFiriem(): Promise<Odpoved<{ firmy: Firma[] }>> {
  return akciaAdmina('zoznamFiriem', async () => ({ ok: true, firmy: await zoznamFiriemDb(db()) }), { obnovit: false })
}

export async function detailFirmy(id: string): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('detailFirmy', async () => (jeUuid(id) ? firmaAleboChyba(id) : NEEXISTUJE), { obnovit: false })
}

/**
 * Číslovanie pre formuláre firmy (kolo k10): rok, posledné poradie podľa predpony a predpony firiem – ukážka čísla
 * ďalšej ponuky pod poľom predpony a návrh pri založení – Admin.
 */
export async function cislovanieFiriem(): Promise<Odpoved<{ cislovanie: CislovanieFiriem }>> {
  return akciaAdmina('cislovanieFiriem', async () => ({ ok: true, cislovanie: await cislovanieFiriemDb(db()) }), { obnovit: false })
}

/** Firmy pre výber v zákazke (Nová zákazka, Ponuka, úprava zákazky) – každý prihlásený. */
export async function firmyNaVyber(): Promise<Odpoved<{ firmy: FirmaNaVyber[] }>> {
  return citaniePrihlaseneho('firmyNaVyber', async () => ({ ok: true, firmy: await firmyNaVyberDb(db()) }))
}

/**
 * Nová firma s údajmi – Admin. Začína prázdna (kolo k10): úvod a záver ponuky prázdne, platnosť 30 dní, platiteľ DPH;
 * predpona čísla zadaná (obsadená = chyba pri poli), prázdna (ak ju už má iná firma, návrh z názvu) alebo bez zadania
 * návrh z názvu. Celú firmu skopíruje `vytvorKopiuFirmy`.
 */
export async function zalozFirmu(vstup: VstupFirmy): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('zalozFirmu', async (admin) => {
    const v = udajeFirmySchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    const id = await db().transaction((tx) => zalozFirmuDb(tx, v.data, kontext(admin.id, 'firma.zaloz')))
    return firmaAleboChyba(id)
  })
}

/**
 * Údaje firmy do PDF (názov, adresa, IČO, DIČ, IČ DPH a výsledok VIES), platiteľ DPH a predpona čísla ponuky (kolo
 * k10; predpona obsadená inou firmou = chyba pri poli `predponaCisla`) – Admin. `zakazky` = rozpracované zákazky firmy,
 * v ktorých zmena údajov v PDF alebo platiteľa DPH platí hneď (kolo k24 b-C8; iná zmena = prázdne).
 */
export async function ulozUdajeFirmy(id: string, vstup: VstupFirmy, ocakavanaVerzia: number): Promise<Odpoved<{ firma: Firma; zakazky: RozpracovanaZakazka[] }>> {
  return akciaAdmina('ulozUdajeFirmy', async (admin) => {
    if (!jeUuid(id)) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = udajeFirmySchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    const zakazky = await db().transaction(async (tx) => {
      const zmenene = await upravUdajeFirmyDb(tx, id, v.data, kontext(admin.id, 'firma.udaje'), ocakavanaVerzia)
      return zmenene.some((pole) => POLIA_FIRMY_V_PONUKE.includes(pole)) ? rozpracovaneZakazkyFirmyDb(tx, id) : []
    })
    const f = await firmaAleboChyba(id)
    return f.ok ? { ...f, zakazky } : f
  })
}

/** Texty ponuky firmy (úvod, záver, platnosť v dňoch) – Admin. */
export async function ulozTextyPonukyFirmy(id: string, vstup: VstupTextovPonuky, ocakavanaVerzia: number): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('ulozTextyPonukyFirmy', async (admin) => {
    if (!jeUuid(id)) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = textyPonukySchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => upravTextyFirmyDb(tx, id, v.data, kontext(admin.id, 'firma.ponuka'), ocakavanaVerzia))
    return firmaAleboChyba(id)
  })
}

/** Nahratie loga (formulár: `id` firmy, `verzia` = verzia riadku firmy, `logo` = súbor) – Admin. */
export async function nahrajLogoFirmy(formular: FormData): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('nahrajLogoFirmy', async (admin) => {
    const id = formular.get('id')
    const verzia = Number(formular.get('verzia'))
    if (typeof id !== 'string' || !jeUuid(id)) return NEEXISTUJE
    if (!platnaVerzia(verzia)) return ZLA_VERZIA
    const subor = formular.get('logo')
    if (!(subor instanceof Blob) || subor.size === 0) return chyba('neplatne', HLASKY_LOGA.prazdne)
    if (subor.size > MAX_LOGO_B) return chyba('neplatne', HLASKY_LOGA.velke)
    const logo = await spracujLogo(new Uint8Array(await subor.arrayBuffer()))
    if (!logo.ok) return chyba('neplatne', logo.sprava)
    await db().transaction((tx) => nastavLogoFirmyDb(tx, id, { data: logo.data, typ: logo.typ }, kontext(admin.id, 'firma.logo'), verzia))
    return firmaAleboChyba(id)
  })
}

/** Odstránenie loga – v PDF bude znova `[LOGO FIRMY]` – Admin. */
export async function odstranLogoFirmy(id: string, ocakavanaVerzia: number): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('odstranLogoFirmy', async (admin) => {
    if (!jeUuid(id)) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    await db().transaction((tx) => nastavLogoFirmyDb(tx, id, null, kontext(admin.id, 'firma.logo'), ocakavanaVerzia))
    return firmaAleboChyba(id)
  })
}

/** Kópia firmy (údaje, logo, texty, overenie VIES) – vráti novú firmu – Admin. */
export async function vytvorKopiuFirmy(id: string): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('vytvorKopiuFirmy', async (admin) => {
    if (!jeUuid(id)) return NEEXISTUJE
    const nova = await db().transaction((tx) => kopirujFirmuDb(tx, id, kontext(admin.id, 'firma.kopia')))
    return firmaAleboChyba(nova)
  })
}

/** Predvolená firma (nová zákazka bez výberu, sprievodca, import) – vráti všetky firmy – Admin. */
export async function nastavPredvolenuFirmu(id: string): Promise<Odpoved<{ firmy: Firma[] }>> {
  return akciaAdmina('nastavPredvolenuFirmu', async (admin) => {
    if (!jeUuid(id)) return NEEXISTUJE
    await db().transaction((tx) => nastavPredvolenuFirmuDb(tx, id, kontext(admin.id, 'firma.predvolena')))
    return { ok: true, firmy: await zoznamFiriemDb(db()) }
  })
}

/** Deaktivuje (neponúka sa novým zákazkám) alebo znova aktivuje firmu; predvolenú nie – Admin. */
export async function nastavAktivnuFirmu(id: string, aktivna: boolean, ocakavanaVerzia?: number): Promise<Odpoved<{ firma: Firma }>> {
  return akciaAdmina('nastavAktivnuFirmu', async (admin) => {
    if (!jeUuid(id) || typeof aktivna !== 'boolean') return NEEXISTUJE
    if (ocakavanaVerzia !== undefined && !platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    await db().transaction((tx) => nastavAktivnuFirmuDb(tx, id, aktivna, kontext(admin.id, aktivna ? 'firma.aktivuj' : 'firma.deaktivuj'), ocakavanaVerzia))
    return firmaAleboChyba(id)
  })
}

/** Zmaže nepoužitú firmu (nie predvolenú ani poslednú) – vráti zvyšné firmy – Admin. */
export async function zmazFirmu(id: string): Promise<Odpoved<{ firmy: Firma[] }>> {
  return akciaAdmina('zmazFirmu', async (admin) => {
    if (!jeUuid(id)) return NEEXISTUJE
    await db().transaction((tx) => zmazFirmuDb(tx, id, kontext(admin.id, 'firma.zmaz')))
    return { ok: true, firmy: await zoznamFiriemDb(db()) }
  })
}
