/**
 * Ponuka pre klienta konkrétnej verzie (vydané ponuky – PDF odoslanej verzie z detailu zákazky alebo obrazovky
 * Ponuka) – iba server. Ako `lib/klient/server.ts` pre aktívnu verziu: údaje firmy z Nastavení, klient zákazky,
 * číslo ponuky a dátum vystavenia (odoslaná verzia = deň odoslania). Výsledok je iba objekt pre klienta
 * (`PonukaPreKlienta`) – interný rozpočet odtiaľto neodchádza.
 *
 * Volajúci (route handler) musí najprv overiť prihlásenie. Verziu smie vidieť každý prihlásený (ako Prehľad zákaziek),
 * aj verziu archivovanej zákazky.
 */
import { eq } from 'drizzle-orm'
import { jeUuid } from '@/lib/data/jadro/prevod'
import { nacitajVerziu } from '@/lib/data/jadro/riadky'
import { db } from '@/lib/db/klient'
import { nastavenia, zakazka, zakazkaKlient } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { PodkladyPonuky } from '@/lib/klient/server'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { dnesVBratislave, zostavHlavicku, zostavPonuku } from '@/lib/klient/zostav'

/** Podklady ponuky verzie; null = verzia neexistuje (alebo neplatné id). */
export async function nacitajPodkladyVerzie(verziaId: string): Promise<PodkladyPonuky | null> {
  if (!jeUuid(verziaId)) return null
  const nacitana = await nacitajVerziu(db(), verziaId.toLowerCase())
  if (!nacitana) return null
  const { verzia, rozpocet } = nacitana
  const [[z], [firma]] = await Promise.all([
    db()
      .select({ nazov: zakazka.nazov, klient: zakazkaKlient.meno, adresa: zakazkaKlient.adresa })
      .from(zakazka)
      .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazka.id))
      .where(eq(zakazka.id, verzia.zakazkaId)),
    db()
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
      .where(eq(nastavenia.id, 1)),
  ])
  if (!z) return null
  const hlavicka = zostavHlavicku({
    firma: {
      nazov: firma?.nazov,
      adresa: firma?.adresa,
      ico: firma?.ico,
      dic: firma?.dic,
      icDph: firma?.icDph,
      logo: firma?.logo && firma.logoTyp ? { typ: firma.logoTyp, base64: Buffer.from(firma.logo).toString('base64') } : null,
    },
    zakazka: z.nazov,
    verzia: verzia.cislo,
    klient: z.klient || null,
    adresa: z.adresa || null,
    cisloPonuky: verzia.cisloPonuky,
    datum: dnesVBratislave(verzia.uzamknutaKedy ?? new Date()),
  })
  return {
    rozpocet,
    vysledok: vypocitajZakazku(rozpocet),
    hlavicka,
    subor: { cisloPonuky: verzia.cisloPonuky, zakazka: z.nazov, verzia: verzia.cislo },
  }
}

/** Celá ponuka pre klienta verzie (PDF vydanej ponuky) a podklady na názov súboru; null = verzia neexistuje. */
export async function nacitajPonukuVerzie(verziaId: string): Promise<{ ponuka: PonukaPreKlienta; subor: PodkladyPonuky['subor'] } | null> {
  const podklady = await nacitajPodkladyVerzie(verziaId)
  if (!podklady) return null
  const ponuka = zostavPonuku(podklady)
  return ponuka && { ponuka, subor: podklady.subor }
}
