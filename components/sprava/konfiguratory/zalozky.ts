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

export type Zalozka = { kluc: ZalozkaKonfiguratora; nazov: string }

/** Názov záložky sekcií pri konfigurátore s dlaždicami – kroky skladania sú v Dlaždiciach a voľbách (kolo k21 B4). */
export const NAZOV_SEKCII_PONUKY = 'Sekcie ponuky'

/**
 * Záložky konfigurátora podľa toho, či má definíciu (dlaždice a voľby) – rozhoduje tvar, nie kód modulu (kolo k21):
 * - **B5:** dynamické skladanie zostavy nepoužíva – záložka Zostavy nie je (dáta zostáv ostávajú v databáze);
 * - **B4:** sekcie nie sú kroky skladania, iba zoskupenie riadkov v Tabuľke, PDF a Exceli – záložka „Sekcie ponuky“
 *   (kľúč v adrese ostáva `kroky`).
 * Konfigurátor bez definície má záložky ako doteraz.
 */
export function zalozkyKonfiguratora(maDefiniciu: boolean): readonly Zalozka[] {
  if (!maDefiniciu) return ZALOZKY_KONFIGURATORA
  return ZALOZKY_KONFIGURATORA.filter((z) => z.kluc !== 'zostavy').map((z) => (z.kluc === 'kroky' ? { ...z, nazov: NAZOV_SEKCII_PONUKY } : z))
}

const KLUCE = new Set<string>(ZALOZKY_KONFIGURATORA.map((z) => z.kluc))

/** Záložka z adresy; neznáma alebo žiadna = Položky a ceny. */
export function zalozkaZAdresy(hodnota: string | string[] | undefined | null): ZalozkaKonfiguratora {
  const x = Array.isArray(hodnota) ? hodnota[0] : hodnota
  return x && KLUCE.has(x) ? (x as ZalozkaKonfiguratora) : 'polozky'
}

/** Konfigurátor záložku nemá (Zostavy pri konfigurátore s dlaždicami) – stránka presmeruje na Položky a ceny. */
export function bezZalozky(zalozka: ZalozkaKonfiguratora, maDefiniciu: boolean): boolean {
  return !zalozkyKonfiguratora(maDefiniciu).some((z) => z.kluc === zalozka)
}

/** Adresa záložky: `/sprava/konfiguratory/okna?zalozka=kroky`; Položky a ceny bez parametra. */
export function adresaZalozky(trasa: string, zalozka: ZalozkaKonfiguratora): string {
  return zalozka === 'polozky' ? trasa : `${trasa}?zalozka=${zalozka}`
}
