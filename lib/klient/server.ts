/**
 * Podklady ponuky pre klienta z databázy (iba server): aktívna zákazka a verzia (cookie, R12), údaje firmy
 * a texty ponuky, klient, číslo ponuky (uložené pri odoslaní, inak `<číslo zákazky>/<verzia>`) a dátum vystavenia.
 * Z nich `zostav.ts` urobí objekt bez nákupných údajov.
 *
 * Hlavička a texty: rozpracovaná verzia (a verzia odoslaná pred zavedením snímok) berie aktuálne Nastavenia a klienta
 * zákazky; uzamknutá verzia so snímkou (migrácia 0009) presne to, čo klient dostal pri odoslaní – údaje firmy, logo,
 * názov zákazky, klienta, platnosť aj texty zo snímky (`lib/data/jadro/snimka-ponuky.ts`).
 *
 * Volajúci (route handler, server action) musí najprv overiť prihlásenie – tu sa už iba číta.
 * Interný `Rozpocet` odtiaľto nikdy neodchádza ku klientovi: vracia sa iba `ModulPreKlienta` / `PonukaPreKlienta`.
 */
import { eq } from 'drizzle-orm'
import { logoPonukyDb, nastaveniaPonukyDb, snimkaZJson } from '@/lib/data/jadro/snimka-ponuky'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { db } from '@/lib/db/klient'
import { verziaRozpoctu } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { HlavickaPonuky, ModulPreKlienta, PonukaPreKlienta, TextyPonukyPreKlienta } from './typy'
import {
  cisloPonukyZakazky,
  dnesVBratislave,
  zostavHlavicku,
  zostavModulPreKlienta,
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

/** Údaje firmy a texty ponuky z Nastavení (logo ako base64) – aktuálne, pre rozpracovanú verziu a kontrolu hlavičky. */
export async function nastaveniaPonuky(): Promise<{ firma: VstupHlavicky['firma']; texty: TextyPonukyPreKlienta; platnostDni: number }> {
  const n = await nastaveniaPonukyDb(db())
  return {
    firma: { ...n.firma, logo: n.logo ? { typ: n.logo.typ, base64: n.logo.data.toString('base64') } : null },
    texty: n.texty,
    platnostDni: n.platnostDni,
  }
}

/** Verzia a zákazka, ku ktorej sa skladá hlavička ponuky. */
export type VstupHlavickyVerzie = {
  verzia: { cislo: number; cisloPonuky: string | null; uzamknutaKedy: Date | null; snimkaPonuky: unknown; snimkaLogoId: string | null }
  zakazka: { cislo: string; nazov: string; klient: string | null; adresa: string | null }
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
        platnostDni: snimka.platnostDni,
      }),
      texty: snimka.texty,
      zoSnimky: true,
    }
  }
  const { firma, texty, platnostDni } = await nastaveniaPonuky()
  return {
    hlavicka: zostavHlavicku({ ...spolocne, firma, zakazka: zakazka.nazov, klient: zakazka.klient, adresa: zakazka.adresa, platnostDni }),
    texty,
    zoSnimky: false,
  }
}

/** Podklady ponuky aktívnej zákazky; null = v databáze nie je žiadna zákazka. */
export async function nacitajPodkladyPonuky(): Promise<PodkladyPonuky | null> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return null
  const [verzia] = await db()
    .select({ cisloPonuky: verziaRozpoctu.cisloPonuky, snimkaPonuky: verziaRozpoctu.snimkaPonuky, snimkaLogoId: verziaRozpoctu.snimkaLogoId })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.id, aktivny.verzia.id))
  const odoslana = aktivny.verzia.uzamknutaKedy
  const { hlavicka, texty, zoSnimky } = await hlavickaPonukyVerzie({
    verzia: {
      cislo: aktivny.verzia.cislo,
      cisloPonuky: verzia?.cisloPonuky ?? null,
      uzamknutaKedy: odoslana ? new Date(odoslana) : null,
      snimkaPonuky: verzia?.snimkaPonuky ?? null,
      snimkaLogoId: verzia?.snimkaLogoId ?? null,
    },
    zakazka: aktivny.zakazka,
  })
  return {
    rozpocet: aktivny.rozpocet,
    vysledok: vypocitajZakazku(aktivny.rozpocet),
    hlavicka,
    texty,
    zoSnimky,
    subor: { cisloPonuky: verzia?.cisloPonuky ?? null, zakazka: hlavicka.zakazka, verzia: aktivny.verzia.cislo },
  }
}

/** Náhľad pre klienta jedného modulu aktívnej zákazky (z uloženého stavu); null = zákazka alebo modul nie je. */
export async function nacitajModulPreKlienta(kod: string): Promise<ModulPreKlienta | null> {
  const podklady = await nacitajPodkladyPonuky()
  return podklady && zostavModulPreKlienta(podklady, kod)
}

/** Ponuka pre klienta aktívnej zákazky (celá alebo jeden modul) a podklady na názov súboru. */
export async function nacitajPonukuPreKlienta(
  moznosti: { modul?: string } = {},
): Promise<{ ponuka: PonukaPreKlienta; subor: PodkladyPonuky['subor'] } | null> {
  const podklady = await nacitajPodkladyPonuky()
  if (!podklady) return null
  const ponuka = zostavPonuku(podklady, moznosti)
  return ponuka && { ponuka, subor: podklady.subor }
}
