/**
 * Podklady ponuky pre klienta z databázy (iba server): aktívna zákazka a verzia (cookie, R12), údaje firmy
 * z Nastavení, číslo ponuky a dátum vystavenia. Z nich `zostav.ts` urobí objekt bez nákupných údajov.
 *
 * Volajúci (route handler, server action) musí najprv overiť prihlásenie – tu sa už iba číta.
 * Interný `Rozpocet` odtiaľto nikdy neodchádza ku klientovi: vracia sa iba `ModulPreKlienta` / `PonukaPreKlienta`.
 */
import { eq } from 'drizzle-orm'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { db } from '@/lib/db/klient'
import { nastavenia, verziaRozpoctu } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { ModulPreKlienta, PonukaPreKlienta } from './typy'
import { dnesVBratislave, zostavHlavicku, zostavModulPreKlienta, zostavPonuku, type VstupPonuky } from './zostav'

export type PodkladyPonuky = VstupPonuky & {
  /** na názov súboru: číslo ponuky (ak je pridelené), zákazka a verzia */
  subor: { cisloPonuky: string | null; zakazka: string; verzia: number }
}

/** Podklady ponuky aktívnej zákazky; null = v databáze nie je žiadna zákazka. */
export async function nacitajPodkladyPonuky(): Promise<PodkladyPonuky | null> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return null
  const [firma] = await db()
    .select({
      nazov: nastavenia.firmaNazov,
      adresa: nastavenia.firmaAdresa,
      ico: nastavenia.firmaIco,
      dic: nastavenia.firmaDic,
      icDph: nastavenia.firmaIcDph,
      logo: nastavenia.firmaLogo,
      logoTyp: nastavenia.firmaLogoTyp,
    })
    .from(nastavenia)
    .where(eq(nastavenia.id, 1))
  const [verzia] = await db()
    .select({ cisloPonuky: verziaRozpoctu.cisloPonuky })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.id, aktivny.verzia.id))
  const odoslana = aktivny.verzia.uzamknutaKedy
  const hlavicka = zostavHlavicku({
    firma: {
      nazov: firma?.nazov,
      adresa: firma?.adresa,
      ico: firma?.ico,
      dic: firma?.dic,
      icDph: firma?.icDph,
      logo: firma?.logo && firma.logoTyp ? { typ: firma.logoTyp, base64: Buffer.from(firma.logo).toString('base64') } : null,
    },
    zakazka: aktivny.zakazka.nazov,
    verzia: aktivny.verzia.cislo,
    klient: aktivny.zakazka.klient,
    adresa: aktivny.zakazka.adresa,
    cisloPonuky: verzia?.cisloPonuky ?? null,
    datum: dnesVBratislave(odoslana ? new Date(odoslana) : new Date()),
  })
  return {
    rozpocet: aktivny.rozpocet,
    vysledok: vypocitajZakazku(aktivny.rozpocet),
    hlavicka,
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
