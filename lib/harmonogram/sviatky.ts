/**
 * Dátumové funkcie bez časových zón (čistý `YYYY-MM-DD` v UTC) a slovenské štátne sviatky / dni pracovného pokoja
 * vrátane pohyblivej Veľkej noci (Meeus/Jones/Butcher algoritmus).
 */

const DEN_MS = 86_400_000

const NAZVY_MESIACOV_SK = [
  'JANUÁR',
  'FEBRUÁR',
  'MAREC',
  'APRÍL',
  'MÁJ',
  'JÚN',
  'JÚL',
  'AUGUST',
  'SEPTEMBER',
  'OKTÓBER',
  'NOVEMBER',
  'DECEMBER',
] as const

export const DNI_TYZDNA_SK = ['pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota', 'nedeľa'] as const

/** Overí platný formát `YYYY-MM-DD` a skutočný kalendárny dátum. */
export function jePlatnyDatum(datum: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return false
  const [r, m, d] = datum.split('-').map(Number) as [number, number, number]
  const dt = new Date(Date.UTC(r, m - 1, d))
  return dt.getUTCFullYear() === r && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** Rozparsuje `YYYY-MM-DD` na UTC `Date`. */
export function parsujDatum(datum: string): Date {
  const [r, m, d] = datum.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(r, m - 1, d))
}

/** Naformátuje UTC `Date` späť na `YYYY-MM-DD`. */
export function formatujDatumIso(dt: Date): string {
  const r = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${r}-${m}-${d}`
}

/** Naformátuje `YYYY-MM-DD` do slovenského formátu `22. 2. 2027`. */
export function formatujDatumSk(datum: string): string {
  if (!jePlatnyDatum(datum)) return datum
  const [r, m, d] = datum.split('-').map(Number) as [number, number, number]
  return `${d}. ${m}. ${r}`
}

/** Krátky slovenský formát bez roka (`22. 2.`). */
export function formatujDatumKratky(datum: string): string {
  if (!jePlatnyDatum(datum)) return datum
  const [, m, d] = datum.split('-').map(Number) as [number, number, number]
  return `${d}. ${m}.`
}

/** Slovenský názov mesiaca (1–12) verzálkami: `FEBRUÁR`, `MAREC`… */
export function nazovMesiacaSk(mesiac: number): string {
  return NAZVY_MESIACOV_SK[mesiac - 1] ?? ''
}

/** Posunie dátum o N kalendárnych dní (aj záporných). */
export function pridajKalendarneDni(datum: string, dni: number): string {
  const dt = parsujDatum(datum)
  dt.setUTCDate(dt.getUTCDate() + dni)
  return formatujDatumIso(dt)
}

/** Rozdiel kalendárnych dní (`do - od`); rovnaký deň = 0. */
export function rozdielKalendarnychDni(od: string, doDatumu: string): number {
  return Math.round((parsujDatum(doDatumu).getTime() - parsujDatum(od).getTime()) / DEN_MS)
}

/** Deň v týždni: 1 = pondelok … 5 = piatok, 6 = sobota, 7 = nedeľa. */
export function denVTyzniIso(datum: string): number {
  const d = parsujDatum(datum).getUTCDay()
  return d === 0 ? 7 : d
}

/** Sobota alebo nedeľa. */
export function jeVikend(datum: string): boolean {
  const d = denVTyzniIso(datum)
  return d === 6 || d === 7
}

/** Veľkonočná nedeľa v danom roku (Meeus/Jones/Butcher algoritmus pre gregoriánsky kalendár). */
function velkonocnaNedela(rok: number): string {
  const a = rok % 19
  const b = Math.floor(rok / 100)
  const c = rok % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mesiac = Math.floor((h + l - 7 * m + 114) / 31)
  const den = ((h + l - 7 * m + 114) % 31) + 1
  return `${rok}-${String(mesiac).padStart(2, '0')}-${String(den).padStart(2, '0')}`
}

const pamatSviatkov = new Map<number, ReadonlyMap<string, string>>()

/** Mapa slovenských dní pracovného pokoja pre daný rok (`YYYY-MM-DD` → názov sviatku). */
export function slovenskeSviatky(rok: number): ReadonlyMap<string, string> {
  const existuje = pamatSviatkov.get(rok)
  if (existuje) return existuje
  const velkaNoc = velkonocnaNedela(rok)
  const velkyPiatok = pridajKalendarneDni(velkaNoc, -2)
  const velkonocnyPondelok = pridajKalendarneDni(velkaNoc, 1)
  const mapa = new Map<string, string>([
    [`${rok}-01-01`, 'Deň vzniku SR'],
    [`${rok}-01-06`, 'Zjavenie Pána (Traja králi)'],
    [velkyPiatok, 'Veľký piatok'],
    [velkonocnyPondelok, 'Veľkonočný pondelok'],
    [`${rok}-05-01`, 'Sviatok práce'],
    [`${rok}-05-08`, 'Deň víťazstva nad fašizmom'],
    [`${rok}-07-05`, 'Sviatok sv. Cyrila a Metoda'],
    [`${rok}-08-29`, 'Výročie SNP'],
    [`${rok}-09-15`, 'Sedembolestná Panna Mária'],
    [`${rok}-11-01`, 'Sviatok Všetkých svätých'],
    [`${rok}-11-17`, 'Deň boja za slobodu a demokraciu'],
    [`${rok}-12-24`, 'Štedrý deň'],
    [`${rok}-12-25`, 'Prvý sviatok vianočný'],
    [`${rok}-12-26`, 'Druhý sviatok vianočný'],
  ])
  pamatSviatkov.set(rok, mapa)
  return mapa
}

/** Názov slovenského sviatku pre daný dátum, alebo `null`. */
export function nazovSviatkuSk(datum: string): string | null {
  const rok = Number(datum.slice(0, 4))
  return slovenskeSviatky(rok).get(datum) ?? null
}

/** Je deň pracovný (nie je sobota/nedeľa a pri `preskakovatSviatky` ani SK štátny sviatok)? */
export function jePracovnyDen(datum: string, preskakovatSviatky = true): boolean {
  if (jeVikend(datum)) return false
  if (preskakovatSviatky && nazovSviatkuSk(datum) !== null) return false
  return true
}

/** Ak je dátum nepracovný, posunie ho na najbližší pracovný deň v smere `1` (dopredu) alebo `-1` (dozadu). */
export function najblizsiPracovnyDen(datum: string, smer: 1 | -1 = 1, preskakovatSviatky = true): string {
  let aktualny = datum
  for (let i = 0; i < 30; i++) {
    if (jePracovnyDen(aktualny, preskakovatSviatky)) return aktualny
    aktualny = pridajKalendarneDni(aktualny, smer)
  }
  return aktualny
}

/**
 * Posunie dátum o `pracovneDni` pracovných dní (0 = zarovná na pracovný deň dopredu; +1 = nasledujúci pracovný deň;
 * -1 = predošlý pracovný deň). Pri trvaní N pracovných dní je koniec = `pridajPracovneDni(start, N - 1)`.
 */
export function pridajPracovneDni(datum: string, pracovneDni: number, preskakovatSviatky = true): string {
  const zaklad = najblizsiPracovnyDen(datum, pracovneDni < 0 ? -1 : 1, preskakovatSviatky)
  if (pracovneDni === 0) return zaklad
  const krok: 1 | -1 = pracovneDni > 0 ? 1 : -1
  let zostava = Math.abs(pracovneDni)
  let aktualny = zaklad
  while (zostava > 0) {
    aktualny = pridajKalendarneDni(aktualny, krok)
    if (jePracovnyDen(aktualny, preskakovatSviatky)) zostava--
  }
  return aktualny
}

/** Počet pracovných dní medzi `od` a `doDatumu` vrátane oboch koncových dní. */
export function pocetPracovnychDni(od: string, doDatumu: string, preskakovatSviatky = true): number {
  if (doDatumu < od) return 0
  let n = 0
  let aktualny = od
  while (aktualny <= doDatumu) {
    if (jePracovnyDen(aktualny, preskakovatSviatky)) n++
    aktualny = pridajKalendarneDni(aktualny, 1)
  }
  return n
}

/** ISO číslo kalendárneho týždňa (1–53) a ISO rok (napr. pre poznámku „v 50. kalendárnom týždni 2026“). */
export function isoTyzden(datum: string): { rok: number; tyzden: number } {
  const dt = parsujDatum(datum)
  const den = dt.getUTCDay() || 7
  dt.setUTCDate(dt.getUTCDate() + 4 - den)
  const zaciatokRoka = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1))
  const tyzden = Math.ceil(((dt.getTime() - zaciatokRoka.getTime()) / DEN_MS + 1) / 7)
  return { rok: dt.getUTCFullYear(), tyzden }
}

/** Najbližší nasledujúci pondelok (vrátane dneška, ak je pondelok) zarovnaný na pracovný deň. */
export function najblizsiPondelok(dnesIso?: string, preskakovatSviatky = true): string {
  const zaklad = dnesIso && jePlatnyDatum(dnesIso) ? dnesIso : formatujDatumIso(new Date())
  const den = denVTyzniIso(zaklad)
  const posun = den === 1 ? 0 : 8 - den
  return najblizsiPracovnyDen(pridajKalendarneDni(zaklad, posun), 1, preskakovatSviatky)
}
