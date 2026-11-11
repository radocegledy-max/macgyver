/**
 * Aktívna zákazka spolu s výsledkom enginu pre serverové komponenty rozcestníka a konfigurátora.
 *
 * `cache` = jedno načítanie a jeden výpočet na požiadavku, aj keď ho volá layout rozcestníka aj stránka
 * v prekrytí. Iba server (lib/data/rozpocet číta databázu; bez zákazky presmeruje na /zakazky).
 */
import { cache } from 'react'
import { nacitajAktivnyRozpocet, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { VstupPohladu } from './rozcestnik'

export type VypocitanaZakazka = VstupPohladu & { aktivny: AktivnyRozpocet }

export const nacitajVypocitanuZakazku = cache(async (): Promise<VypocitanaZakazka> => {
  const aktivny = await nacitajAktivnyRozpocet()
  return {
    aktivny,
    zakazka: { nazov: aktivny.zakazka.nazov, verzia: aktivny.verzia.cislo },
    vysledok: vypocitajZakazku(aktivny.rozpocet),
  }
})
