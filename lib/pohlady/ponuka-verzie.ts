/**
 * Ponuka pre klienta konkrétnej verzie (vydané ponuky – PDF odoslanej verzie z detailu zákazky alebo obrazovky
 * Ponuka) – iba server. Ako `lib/klient/server.ts` pre aktívnu verziu: odoslaná verzia so snímkou má hlavičku a texty
 * z času odoslania (údaje firmy, logo, klient, platnosť, úvod, záver), inak aktuálne z firmy a klienta zákazky;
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
import { zakazka, zakazkaKlient } from '@/lib/db/schema'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { hlavickaPonukyVerzie, type PodkladyPonuky } from '@/lib/klient/server'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { zostavPonuku } from '@/lib/klient/zostav'

/** Podklady ponuky verzie; null = verzia neexistuje (alebo neplatné id). */
export async function nacitajPodkladyVerzie(verziaId: string): Promise<PodkladyPonuky | null> {
  if (!jeUuid(verziaId)) return null
  const nacitana = await nacitajVerziu(db(), verziaId.toLowerCase())
  if (!nacitana) return null
  const { verzia, rozpocet } = nacitana
  const [z] = await db()
    .select({
      cislo: zakazka.cislo,
      nazov: zakazka.nazov,
      firmaId: zakazka.firmaId,
      klient: zakazkaKlient.meno,
      adresa: zakazkaKlient.adresa,
      ico: zakazkaKlient.ico,
      dic: zakazkaKlient.dic,
      icDph: zakazkaKlient.icDph,
    })
    .from(zakazka)
    .leftJoin(zakazkaKlient, eq(zakazkaKlient.zakazkaId, zakazka.id))
    .where(eq(zakazka.id, verzia.zakazkaId))
  if (!z) return null
  const { hlavicka, texty, zoSnimky, platitelDph } = await hlavickaPonukyVerzie({
    verzia,
    zakazka: {
      cislo: z.cislo,
      nazov: z.nazov,
      klient: z.klient || null,
      adresa: z.adresa || null,
      firmaId: z.firmaId,
      odberatel: { ico: z.ico ?? '', dic: z.dic ?? '', icDph: z.icDph ?? '' },
    },
  })
  return {
    rozpocet,
    vysledok: vypocitajZakazku(rozpocet, { platitelDph }),
    hlavicka,
    texty,
    zoSnimky,
    subor: { cisloPonuky: verzia.cisloPonuky, zakazka: hlavicka.zakazka, verzia: verzia.cislo },
  }
}

/** Celá ponuka pre klienta verzie (PDF vydanej ponuky) a podklady na názov súboru; null = verzia neexistuje. */
export async function nacitajPonukuVerzie(verziaId: string): Promise<{ ponuka: PonukaPreKlienta; subor: PodkladyPonuky['subor'] } | null> {
  const podklady = await nacitajPodkladyVerzie(verziaId)
  if (!podklady) return null
  const ponuka = zostavPonuku(podklady)
  return ponuka && { ponuka, subor: podklady.subor }
}
