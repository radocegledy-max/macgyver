/**
 * Záložky nastavenia konfigurátora (Koncept 3 §4.7) – poradie, názvy a stav v adrese `?zalozka=…` (bez parametra
 * Položky a ceny). Čisté funkcie (server aj prehliadač).
 */

export const ZALOZKY_KONFIGURATORA = [
  { kluc: 'polozky', nazov: 'Položky a ceny' },
  { kluc: 'dlazdice', nazov: 'Dlaždice a voľby' },
  { kluc: 'zostavy', nazov: 'Zostavy' },
  { kluc: 'kroky', nazov: 'Kroky' },
  { kluc: 'prirazka', nazov: 'Prirážka a zobrazenie' },
  { kluc: 'texty', nazov: 'Texty ponuky' },
] as const

export type ZalozkaKonfiguratora = (typeof ZALOZKY_KONFIGURATORA)[number]['kluc']

const KLUCE = new Set<string>(ZALOZKY_KONFIGURATORA.map((z) => z.kluc))

/** Záložka z adresy; neznáma alebo žiadna = Položky a ceny. */
export function zalozkaZAdresy(hodnota: string | string[] | undefined | null): ZalozkaKonfiguratora {
  const x = Array.isArray(hodnota) ? hodnota[0] : hodnota
  return x && KLUCE.has(x) ? (x as ZalozkaKonfiguratora) : 'polozky'
}

/** Adresa záložky: `/sprava/konfiguratory/okna?zalozka=kroky`; Položky a ceny bez parametra. */
export function adresaZalozky(trasa: string, zalozka: ZalozkaKonfiguratora): string {
  return zalozka === 'polozky' ? trasa : `${trasa}?zalozka=${zalozka}`
}
