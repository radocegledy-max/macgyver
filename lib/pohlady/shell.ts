/**
 * Údaje pre shell (horná lišta, mini súčty, paleta): aktívna zákazka a verzia (cookie, lib/data/rozpocet)
 * a súčty zákazky z enginu. Bez aktívnej zákazky (prázdna databáza, všetko archivované) sú `zakazka` aj `sumy`
 * `null` – shell sa vykreslí aj na /zakazky a /novy, kam ostatné obrazovky v tom prípade presmerujú.
 */
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { vypocitajZakazku } from '@/lib/kalkulacia'

/** Súčty zákazky – desatinné reťazce s bodkou (napr. „66131.21“), nikdy `number`. */
export type SumyShellu = {
  bezDph: string
  sDph: string
  zisk: string
}

export type ZakazkaShellu = { nazov: string; verzia: number }

export type UdajeShellu = {
  zakazka: ZakazkaShellu | null
  sumy: SumyShellu | null
}

export async function nacitajShell(): Promise<UdajeShellu> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return { zakazka: null, sumy: null }
  return udajeShelluZRozpoctu(aktivny.zakazka.nazov, aktivny.verzia.cislo, aktivny.rozpocet)
}

/** Údaje shellu z rozpočtu (súčty počíta engine). */
export function udajeShelluZRozpoctu(nazov: string, verzia: number, rozpocet: Parameters<typeof vypocitajZakazku>[0]): UdajeShellu {
  const vysledok = vypocitajZakazku(rozpocet)
  return {
    zakazka: { nazov, verzia },
    sumy: { bezDph: vysledok.dph.zaklad, sDph: vysledok.dph.sDph, zisk: vysledok.zisk.zaokruhlene },
  }
}

/** „VZOR – s klimatizáciami · verzia 1“ (riadok zákazky na obrazovkách, Main:72, Main:215); bez zákazky prázdny. */
export function popisZakazky(zakazka: UdajeShellu['zakazka']): string {
  return zakazka ? `${zakazka.nazov} · verzia ${zakazka.verzia}` : ''
}
