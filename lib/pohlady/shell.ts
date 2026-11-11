/**
 * Údaje pre shell (horná lišta, mini súčty, paleta).
 *
 * `nacitajShell()` zatiaľ vracia vzorovú zákazku z dizajnu (Main:33, Main:1530; súčty = zlaté hodnoty
 * docs/ANALYZA.md §3). Neskôr ju nahradí dátová vrstva (aktívna zákazka a verzia z cookie, súčty z enginu);
 * typ `UdajeShellu` ostáva.
 */

/** Súčty zákazky – desatinné reťazce s bodkou (napr. „66131.21“), nikdy `number`. */
export type SumyShellu = {
  bezDph: string
  sDph: string
  zisk: string
}

export type UdajeShellu = {
  zakazka: { nazov: string; verzia: number }
  sumy: SumyShellu
}

const VZOROVA_ZAKAZKA: UdajeShellu = {
  zakazka: { nazov: 'VZOR – s klimatizáciami', verzia: 1 },
  sumy: { bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20' },
}

export async function nacitajShell(): Promise<UdajeShellu> {
  return structuredClone(VZOROVA_ZAKAZKA)
}

/** „VZOR – s klimatizáciami · verzia 1“ (riadok zákazky na obrazovkách, Main:72, Main:215). */
export function popisZakazky(zakazka: UdajeShellu['zakazka']): string {
  return `${zakazka.nazov} · verzia ${zakazka.verzia}`
}
