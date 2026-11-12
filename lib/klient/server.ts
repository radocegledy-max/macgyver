/**
 * Podklady ponuky pre klienta z databázy (iba server): aktívna zákazka a verzia (cookie, R12), údaje firmy
 * a texty ponuky z Nastavení, číslo ponuky (uložené pri odoslaní, inak `<číslo zákazky>/<verzia>`) a dátum vystavenia. Z nich `zostav.ts` urobí objekt bez nákupných údajov.
 *
 * Volajúci (route handler, server action) musí najprv overiť prihlásenie – tu sa už iba číta.
 * Interný `Rozpocet` odtiaľto nikdy neodchádza ku klientovi: vracia sa iba `ModulPreKlienta` / `PonukaPreKlienta`.
 */
import { eq } from 'drizzle-orm'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { db } from '@/lib/db/klient'
import { nastavenia, verziaRozpoctu } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { ModulPreKlienta, PonukaPreKlienta, TextyPonukyPreKlienta } from './typy'
import {
  cisloPonukyZakazky,
  dnesVBratislave,
  PLATNOST_PONUKY_DNI,
  zostavHlavicku,
  zostavModulPreKlienta,
  zostavPonuku,
  type VstupHlavicky,
  type VstupPonuky,
} from './zostav'

export type PodkladyPonuky = VstupPonuky & {
  /** na názov súboru: číslo ponuky (iba pridelené pri odoslaní – rozpracovaná verzia má v názve zákazku), zákazka a verzia */
  subor: { cisloPonuky: string | null; zakazka: string; verzia: number }
}

/** Údaje firmy a texty ponuky z Nastavení (logo ako base64) – spoločné pre aktívnu aj vydanú verziu. */
export async function nastaveniaPonuky(): Promise<{ firma: VstupHlavicky['firma']; texty: TextyPonukyPreKlienta; platnostDni: number }> {
  const [n] = await db()
    .select({
      nazov: nastavenia.firmaNazov,
      adresa: nastavenia.firmaAdresa,
      ico: nastavenia.firmaIco,
      dic: nastavenia.firmaDic,
      icDph: nastavenia.firmaIcDph,
      logo: nastavenia.firmaLogo,
      logoTyp: nastavenia.firmaLogoTyp,
      uvod: nastavenia.ponukaUvod,
      zaver: nastavenia.ponukaZaver,
      platnostDni: nastavenia.ponukaPlatnostDni,
    })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  return {
    firma: {
      nazov: n?.nazov,
      adresa: n?.adresa,
      ico: n?.ico,
      dic: n?.dic,
      icDph: n?.icDph,
      logo: n?.logo && n.logoTyp ? { typ: n.logoTyp, base64: Buffer.from(n.logo).toString('base64') } : null,
    },
    texty: { uvod: n?.uvod ?? '', zaver: n?.zaver ?? '' },
    platnostDni: n?.platnostDni ?? PLATNOST_PONUKY_DNI,
  }
}

/** Podklady ponuky aktívnej zákazky; null = v databáze nie je žiadna zákazka. */
export async function nacitajPodkladyPonuky(): Promise<PodkladyPonuky | null> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return null
  const { firma, texty, platnostDni } = await nastaveniaPonuky()
  const [verzia] = await db()
    .select({ cisloPonuky: verziaRozpoctu.cisloPonuky })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.id, aktivny.verzia.id))
  const odoslana = aktivny.verzia.uzamknutaKedy
  const hlavicka = zostavHlavicku({
    firma,
    zakazka: aktivny.zakazka.nazov,
    verzia: aktivny.verzia.cislo,
    klient: aktivny.zakazka.klient,
    adresa: aktivny.zakazka.adresa,
    // uložené pri odoslaní, dovtedy odvodené zo zákazky a verzie
    cisloPonuky: verzia?.cisloPonuky ?? cisloPonukyZakazky(aktivny.zakazka.cislo, aktivny.verzia.cislo),
    datum: dnesVBratislave(odoslana ? new Date(odoslana) : new Date()),
    platnostDni,
  })
  return {
    rozpocet: aktivny.rozpocet,
    vysledok: vypocitajZakazku(aktivny.rozpocet),
    hlavicka,
    texty,
    subor: { cisloPonuky: verzia?.cisloPonuky ?? null, zakazka: aktivny.zakazka.nazov, verzia: aktivny.verzia.cislo },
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
