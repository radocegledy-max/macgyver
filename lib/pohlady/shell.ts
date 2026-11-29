/**
 * Údaje pre shell (horná lišta, mini súčty, paleta): aktívna zákazka a verzia (cookie, lib/data/rozpocet)
 * a súčty zákazky z enginu. Bez aktívnej zákazky (prázdna databáza, všetko archivované) sú `zakazka` aj `sumy`
 * `null` – shell sa vykreslí aj na /zakazky a /novy, kam ostatné obrazovky v tom prípade presmerujú.
 */
import { smieUpravovat } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { oznacenieVerzie } from './verzia'

/**
 * Súčty zákazky – desatinné reťazce s bodkou (napr. „66131.21“), nikdy `number`. `platitelDph` = firma zákazky je
 * platiteľ DPH (false: panel ukáže sumu bez „bez DPH“ – je to celá suma ponuky).
 */
export type SumyShellu = {
  bezDph: string
  sDph: string
  zisk: string
  platitelDph: boolean
}

/**
 * `oznacenie` = „odoslaná“ / „staršia verzia“ pri verzii iba na čítanie (lib/pohlady/verzia `oznacenieVerzie`);
 * `novaVerzia` = posledná verzia je odoslaná a používateľ smie vytvoriť novú – pás odoslanej verzie v Skladaní a vo
 * Výmerách ponúkne „Vytvoriť novú verziu“ (kolo k20 B4, `components/zakazky/NovaVerzia`).
 */
export type ZakazkaShellu = { nazov: string; verzia: number; oznacenie?: string; novaVerzia?: { zakazkaId: string } }

export type UdajeShellu = {
  zakazka: ZakazkaShellu | null
  sumy: SumyShellu | null
}

export async function nacitajShell(): Promise<UdajeShellu> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return { zakazka: null, sumy: null }
  const o = oznacenieVerzie(aktivny.verzia)
  const udaje = udajeShelluZRozpoctu(aktivny.zakazka.nazov, aktivny.verzia.cislo, aktivny.rozpocet, o, aktivny.platitelDph)
  if (udaje.zakazka && aktivny.verzia.uzamknuta && aktivny.verzia.posledna && (await smieUpravovat())) {
    udaje.zakazka.novaVerzia = { zakazkaId: aktivny.zakazka.id }
  }
  return udaje
}

/** Údaje shellu z rozpočtu (súčty počíta engine; `platitelDph` = firma zákazky je platiteľ DPH). */
export function udajeShelluZRozpoctu(
  nazov: string,
  verzia: number,
  rozpocet: Parameters<typeof vypocitajZakazku>[0],
  oznacenie: string | null = null,
  platitelDph = true,
): UdajeShellu {
  const vysledok = vypocitajZakazku(rozpocet, { platitelDph })
  return {
    zakazka: { nazov, verzia, ...(oznacenie ? { oznacenie } : {}) },
    sumy: { bezDph: vysledok.dph.zaklad, sDph: vysledok.dph.sDph, zisk: vysledok.zisk.zaokruhlene, platitelDph: vysledok.platitelDph },
  }
}

/** „VZOR – s klimatizáciami · verzia 1“ (riadok zákazky na obrazovkách, Main:72, Main:215); bez zákazky prázdny. */
export function popisZakazky(zakazka: UdajeShellu['zakazka']): string {
  return zakazka ? `${zakazka.nazov} · verzia ${zakazka.verzia}${zakazka.oznacenie ? ` · ${zakazka.oznacenie}` : ''}` : ''
}
