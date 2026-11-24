/**
 * Podklady ponuky pre klienta z databázy (iba server): aktívna zákazka a verzia (cookie, R12), údaje firmy
 * a texty ponuky, klient, číslo ponuky (uložené pri odoslaní, inak `<číslo zákazky>/<verzia>`) a dátum vystavenia.
 * Z nich `zostav.ts` urobí objekt bez nákupných údajov.
 *
 * Hlavička a texty: rozpracovaná verzia (a verzia odoslaná pred zavedením snímok) berie aktuálnu firmu zákazky
 * (`zakazka.firma_id`, kolo k9 – údaje, logo, texty a platnosť) a klienta zákazky; uzamknutá verzia so snímkou
 * (migrácia 0009) presne to, čo klient dostal pri odoslaní – údaje firmy, logo, názov zákazky, klienta, platnosť aj
 * texty zo snímky (`lib/data/jadro/snimka-ponuky.ts`).
 *
 * Volajúci (route handler, server action) musí najprv overiť prihlásenie – tu sa už iba číta.
 * Interný `Rozpocet` odtiaľto nikdy neodchádza ku klientovi: vracia sa iba `PonukaPreKlienta`.
 */
import { eq } from 'drizzle-orm'
import { firmaPonukyDb, logoPonukyDb, snimkaZJson } from '@/lib/data/jadro/snimka-ponuky'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { db } from '@/lib/db/klient'
import { firma as firmaT, verziaRozpoctu, zakazka as zakazkaT, zakazkaKlient } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { HlavickaPonuky, OdberatelPonuky, PonukaPreKlienta, TextyPonukyPreKlienta } from './typy'
import {
  cisloPonukyZakazky,
  dnesVBratislave,
  zostavHlavicku,
  zostavPonuku,
  type VstupHlavicky,
  type VstupPonuky,
} from './zostav'

export type PodkladyPonuky = VstupPonuky & {
  /** na názov súboru: číslo ponuky (iba pridelené pri odoslaní – rozpracovaná verzia má v názve zákazku), zákazka a verzia */
  subor: { cisloPonuky: string | null; zakazka: string; verzia: number }
  /**
   * hlavička a texty sú zo snímky z času odoslania (uzamknutá verzia so snímkou); false = aktuálne údaje
   * (rozpracovaná verzia alebo verzia odoslaná pred zavedením snímok)
   */
  zoSnimky: boolean
}

/**
 * Údaje firmy a texty ponuky firmy (logo ako base64) – aktuálne, pre rozpracovanú verziu a kontrolu hlavičky. `firmaId`
 * = firma zákazky.
 */
export async function firmaPonuky(firmaId: string): Promise<{ id: string; firma: VstupHlavicky['firma']; texty: TextyPonukyPreKlienta; platnostDni: number }> {
  const f = await firmaPonukyDb(db(), firmaId)
  return {
    id: f.id,
    firma: { ...f.firma, logo: f.logo ? { typ: f.logo.typ, base64: f.logo.data.toString('base64') } : null },
    texty: f.texty,
    platnostDni: f.platnostDni,
  }
}

/** Firma zákazky a IČO / DIČ / IČ DPH klienta (firemný odberateľ) – nie sú v `AktivnyRozpocet` (AI ich nedostane). */
export async function firmaAOdberatelZakazky(zakazkaId: string): Promise<{ firmaId: string; odberatel: OdberatelPonuky } | null> {
  const [z] = await db()
    .select({ firmaId: zakazkaT.firmaId, ico: zakazkaKlient.ico, dic: zakazkaKlient.dic, icDph: zakazkaKlient.icDph })
    .from(zakazkaT)
    .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazkaT.id))
    .where(eq(zakazkaT.id, zakazkaId))
  return z ? { firmaId: z.firmaId, odberatel: { ico: z.ico ?? '', dic: z.dic ?? '', icDph: z.icDph ?? '' } } : null
}

/** Verzia a zákazka, ku ktorej sa skladá hlavička ponuky. */
export type VstupHlavickyVerzie = {
  verzia: { cislo: number; cisloPonuky: string | null; uzamknutaKedy: Date | null; snimkaPonuky: unknown; snimkaLogoId: string | null }
  zakazka: { cislo: string; nazov: string; klient: string | null; adresa: string | null; firmaId: string; odberatel: OdberatelPonuky }
}

/**
 * Hlavička a texty ponuky verzie: uzamknutá verzia so snímkou zo snímky (a loga z času odoslania), inak z aktuálnych
 * Nastavení a klienta zákazky. Číslo ponuky je uložené pri odoslaní (staršia verzia bez neho = odvodené), dátum
 * vystavenia = deň odoslania (rozpracovaná = dnes).
 */
export async function hlavickaPonukyVerzie({ verzia, zakazka }: VstupHlavickyVerzie): Promise<{ hlavicka: HlavickaPonuky; texty: TextyPonukyPreKlienta; zoSnimky: boolean }> {
  const snimka = verzia.uzamknutaKedy ? snimkaZJson(verzia.snimkaPonuky) : null
  const spolocne = {
    verzia: verzia.cislo,
    cisloPonuky: verzia.cisloPonuky ?? cisloPonukyZakazky(zakazka.cislo, verzia.cislo),
    datum: dnesVBratislave(verzia.uzamknutaKedy ?? new Date()),
  }
  if (snimka) {
    const logo = await logoPonukyDb(db(), verzia.snimkaLogoId)
    return {
      hlavicka: zostavHlavicku({
        ...spolocne,
        firma: { ...snimka.firma, logo },
        zakazka: snimka.zakazka,
        klient: snimka.klient,
        adresa: snimka.adresa,
        odberatel: snimka.odberatel,
        platnostDni: snimka.platnostDni,
      }),
      texty: snimka.texty,
      zoSnimky: true,
    }
  }
  const { firma, texty, platnostDni } = await firmaPonuky(zakazka.firmaId)
  return {
    hlavicka: zostavHlavicku({ ...spolocne, firma, zakazka: zakazka.nazov, klient: zakazka.klient, adresa: zakazka.adresa, odberatel: zakazka.odberatel, platnostDni }),
    texty,
    zoSnimky: false,
  }
}

/** Existuje firma? (ukážka ponuky firmy v Správe – neznáme id = 404) */
export async function existujeFirma(firmaId: string): Promise<boolean> {
  const [f] = await db().select({ id: firmaT.id }).from(firmaT).where(eq(firmaT.id, firmaId))
  return f !== undefined
}

/**
 * Podklady ponuky aktívnej zákazky; null = v databáze nie je žiadna zákazka. `firmaId` = ukážka ponuky firmy
 * (Správa → Firmy a ponuka): aktívna zákazka nakreslená ako rozpracovaná verzia s touto firmou – bez snímky odoslanej
 * verzie a bez prideleného čísla ponuky, dátum dnes. Volajúci overí, že firma existuje (`existujeFirma`).
 */
export async function nacitajPodkladyPonuky(moznosti: { firmaId?: string } = {}): Promise<PodkladyPonuky | null> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return null
  const [verzia] = await db()
    .select({ cisloPonuky: verziaRozpoctu.cisloPonuky, snimkaPonuky: verziaRozpoctu.snimkaPonuky, snimkaLogoId: verziaRozpoctu.snimkaLogoId })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.id, aktivny.verzia.id))
  const ukazka = moznosti.firmaId !== undefined
  const odoslana = ukazka ? null : aktivny.verzia.uzamknutaKedy
  const cisloPonuky = ukazka ? null : (verzia?.cisloPonuky ?? null)
  const zakazka = await firmaAOdberatelZakazky(aktivny.zakazka.id)
  if (!zakazka) return null
  const { hlavicka, texty, zoSnimky } = await hlavickaPonukyVerzie({
    verzia: {
      cislo: aktivny.verzia.cislo,
      cisloPonuky,
      uzamknutaKedy: odoslana ? new Date(odoslana) : null,
      snimkaPonuky: ukazka ? null : (verzia?.snimkaPonuky ?? null),
      snimkaLogoId: ukazka ? null : (verzia?.snimkaLogoId ?? null),
    },
    zakazka: { ...aktivny.zakazka, ...zakazka, ...(moznosti.firmaId ? { firmaId: moznosti.firmaId } : {}) },
  })
  return {
    rozpocet: aktivny.rozpocet,
    vysledok: vypocitajZakazku(aktivny.rozpocet),
    hlavicka,
    texty,
    zoSnimky,
    subor: { cisloPonuky, zakazka: hlavicka.zakazka, verzia: aktivny.verzia.cislo },
  }
}

/**
 * Ponuka pre klienta aktívnej zákazky (celá alebo jeden modul) a podklady na názov súboru; `firmaId` = ukážka ponuky
 * s touto firmou (`nacitajPodkladyPonuky`).
 */
export async function nacitajPonukuPreKlienta(
  moznosti: { modul?: string; firmaId?: string } = {},
): Promise<{ ponuka: PonukaPreKlienta; subor: PodkladyPonuky['subor'] } | null> {
  const { firmaId, ...zostavenie } = moznosti
  const podklady = await nacitajPodkladyPonuky(firmaId ? { firmaId } : {})
  if (!podklady) return null
  const ponuka = zostavPonuku(podklady, zostavenie)
  return ponuka && { ponuka, subor: podklady.subor }
}
