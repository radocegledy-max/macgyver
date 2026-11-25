/**
 * Aktívna zákazka spolu s výsledkom enginu pre serverové komponenty rozcestníka a konfigurátora.
 *
 * `cache` = jedno načítanie a jeden výpočet na požiadavku, aj keď ho volá layout rozcestníka aj stránka
 * v prekrytí. Iba server (lib/data/rozpocet číta databázu; bez zákazky presmeruje na /zakazky).
 */
import { cache } from 'react'
import { nacitajAktivnyRozpocet, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { oznacenieVerzie, type VstupPohladu } from './verzia'

/** `{ oznacenie }` iba pri verzii na čítanie (inak pole chýba – rovnaký tvar ako doteraz). */
export function oznacenie(verzia: { uzamknuta: boolean; posledna: boolean }): { oznacenie?: string } {
  const o = oznacenieVerzie(verzia)
  return o ? { oznacenie: o } : {}
}

export type VypocitanaZakazka = VstupPohladu & { aktivny: AktivnyRozpocet }

export const nacitajVypocitanuZakazku = cache(async (): Promise<VypocitanaZakazka> => {
  const aktivny = await nacitajAktivnyRozpocet()
  return {
    aktivny,
    zakazka: { nazov: aktivny.zakazka.nazov, verzia: aktivny.verzia.cislo, ...oznacenie(aktivny.verzia) },
    // minimálna prirážka z Nastavení → upozornenia „prirážka pod minimom“, platiteľ DPH firmy (rovnaké ako obchod na klientovi)
    vysledok: vypocitajZakazku(aktivny.rozpocet, { minimalnaPrirazka: aktivny.minimalnaPrirazka, platitelDph: aktivny.platitelDph }),
  }
})
