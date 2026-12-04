/**
 * Per-firma skladačka číslovania projektov v Diktátorovi (odkukaná z Terminátora):
 * 6 rýchlych 1-klik predvolieb + detailné parametre + vlastná maska s premennými
 * `{PISMENA}`, `{RRRR}`, `{RR}`, `{CISLO}`, `{SUFIX}` a živým náhľadom radu.
 */
import type { CislovanieFirmyDiktator, FirmaDiktatora, PredvolbaCislovaniaDiktatora } from './typy'

export const PREDVOLBY_CISLOVANIA: readonly {
  id: PredvolbaCislovaniaDiktatora
  nazov: string
  ukazka: string
}[] = [
  { id: 'prefix_year_seq', nazov: 'Písmená - Rok / Číslo', ukazka: 'SPR-2026/001' },
  { id: 'year_seq', nazov: 'Rok / Číslo', ukazka: '2026/001' },
  { id: 'seq_year', nazov: 'Číslo / Rok', ukazka: '1/2026' },
  { id: 'short_compact', nazov: 'Skrátený rok + číslo', ukazka: '26001' },
  { id: 'prefix_short_seq', nazov: 'Písmená / RR / Číslo', ukazka: 'SPR/26/001' },
  { id: 'prefix_seq', nazov: 'Písmená - Číslo', ukazka: 'SPR-001' },
]

export const TOKENY_MASKY = ['{PISMENA}', '{RRRR}', '{RR}', '{CISLO}', '{SUFIX}'] as const

const PLATNE_PREDVOLBY = new Set<string>([
  'year_seq',
  'seq_year',
  'short_compact',
  'prefix_year_seq',
  'prefix_short_seq',
  'prefix_seq',
  'custom',
])

/** Odvodí krátku skratku (písmená) z predpony alebo názvu firmy. */
export function navrhniPismenaFirmy(firma?: Pick<FirmaDiktatora, 'nazov' | 'predponaCisla'> | null): string {
  const predpona = (firma?.predponaCisla ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (predpona) return predpona.slice(0, 6)
  const nazov = (firma?.nazov ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
  if (!nazov) return 'PRJ'
  const slova = nazov.split(/\s+/).filter(Boolean)
  if (slova.length >= 2) {
    return slova
      .slice(0, 3)
      .map((s) => s[0] ?? '')
      .join('')
      .slice(0, 4)
  }
  return (slova[0] ?? 'PRJ').slice(0, 3)
}

/** Zloží masku číslovania z parametrov skladačky. */
export function zostavMaskuCislovania(
  cfg: Pick<
    CislovanieFirmyDiktator,
    'prefix' | 'sufix' | 'formatRoka' | 'poziciaRoka' | 'oddelovacPrefix' | 'oddelovacRokCislo'
  >,
): string {
  const tokenRoka = cfg.formatRoka === '4' ? '{RRRR}' : cfg.formatRoka === '2' ? '{RR}' : ''
  let jadro = '{CISLO}'
  if (tokenRoka) {
    jadro =
      cfg.poziciaRoka === 'after'
        ? `{CISLO}${cfg.oddelovacRokCislo}${tokenRoka}`
        : `${tokenRoka}${cfg.oddelovacRokCislo}{CISLO}`
  }
  const zaciatok = cfg.prefix ? `{PISMENA}${cfg.oddelovacPrefix}` : ''
  const koniec = cfg.sufix ? '{SUFIX}' : ''
  return `${zaciatok}${jadro}${koniec}`
}

/** Predvolená konfigurácia číslovania pre firmu v MacGyverovi. */
export function predvoleneCislovanieFirmy(
  firma?: Pick<FirmaDiktatora, 'nazov' | 'predponaCisla'> | null,
  aktualnyRok = new Date().getUTCFullYear() || 2026,
): CislovanieFirmyDiktator {
  const pismena = (firma?.predponaCisla ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  if (pismena) {
    return {
      predvolba: 'prefix_year_seq',
      prefix: pismena,
      sufix: '',
      formatRoka: '4',
      poziciaRoka: 'before',
      oddelovacPrefix: '-',
      oddelovacRokCislo: '/',
      pocetNul: 3,
      rokSerie: aktualnyRok,
      dalsieCislo: 1,
      nulovatRocne: true,
      povolitRucnyPrepis: true,
      pouzitVlastnuMasku: false,
      maska: '{PISMENA}-{RRRR}/{CISLO}',
    }
  }
  return {
    predvolba: 'year_seq',
    prefix: '',
    sufix: '',
    formatRoka: '4',
    poziciaRoka: 'before',
    oddelovacPrefix: '',
    oddelovacRokCislo: '/',
    pocetNul: 3,
    rokSerie: aktualnyRok,
    dalsieCislo: 1,
    nulovatRocne: true,
    povolitRucnyPrepis: true,
    pouzitVlastnuMasku: false,
    maska: '{RRRR}/{CISLO}',
  }
}

/** Aplikuje 1-klik predvoľbu na konfiguráciu číslovania firmy. */
export function aplikujPredvolbuCislovania(
  prev: CislovanieFirmyDiktator,
  predvolba: PredvolbaCislovaniaDiktatora,
  firma?: Pick<FirmaDiktatora, 'nazov' | 'predponaCisla'> | null,
): CislovanieFirmyDiktator {
  const dalsie: CislovanieFirmyDiktator = {
    ...prev,
    predvolba,
    pouzitVlastnuMasku: false,
  }
  const zaloznePismena = navrhniPismenaFirmy(firma)

  if (predvolba === 'year_seq') {
    dalsie.prefix = ''
    dalsie.sufix = ''
    dalsie.formatRoka = '4'
    dalsie.poziciaRoka = 'before'
    dalsie.oddelovacPrefix = ''
    dalsie.oddelovacRokCislo = '/'
    dalsie.pocetNul = 3
  } else if (predvolba === 'seq_year') {
    dalsie.prefix = ''
    dalsie.sufix = ''
    dalsie.formatRoka = '4'
    dalsie.poziciaRoka = 'after'
    dalsie.oddelovacPrefix = ''
    dalsie.oddelovacRokCislo = '/'
    dalsie.pocetNul = 1
  } else if (predvolba === 'short_compact') {
    dalsie.prefix = ''
    dalsie.sufix = ''
    dalsie.formatRoka = '2'
    dalsie.poziciaRoka = 'before'
    dalsie.oddelovacPrefix = ''
    dalsie.oddelovacRokCislo = ''
    dalsie.pocetNul = 3
  } else if (predvolba === 'prefix_year_seq') {
    if (!dalsie.prefix.trim()) dalsie.prefix = zaloznePismena
    dalsie.formatRoka = '4'
    dalsie.poziciaRoka = 'before'
    dalsie.oddelovacPrefix = '-'
    dalsie.oddelovacRokCislo = '/'
    dalsie.pocetNul = 3
  } else if (predvolba === 'prefix_short_seq') {
    if (!dalsie.prefix.trim()) dalsie.prefix = zaloznePismena
    dalsie.formatRoka = '2'
    dalsie.poziciaRoka = 'before'
    dalsie.oddelovacPrefix = '/'
    dalsie.oddelovacRokCislo = '/'
    dalsie.pocetNul = 3
  } else if (predvolba === 'prefix_seq') {
    if (!dalsie.prefix.trim()) dalsie.prefix = zaloznePismena
    dalsie.formatRoka = 'none'
    dalsie.oddelovacPrefix = '-'
    dalsie.pocetNul = 3
  } else if (predvolba === 'custom') {
    dalsie.pouzitVlastnuMasku = true
  }

  if (!dalsie.pouzitVlastnuMasku) {
    dalsie.maska = zostavMaskuCislovania(dalsie)
  }
  return dalsie
}

/** Normalizuje ľubovoľnú surovú konfiguráciu číslovania firmy na platný tvar. */
export function normalizujCislovanieFirmy(
  surove: unknown,
  firma?: Pick<FirmaDiktatora, 'nazov' | 'predponaCisla'> | null,
): CislovanieFirmyDiktator {
  const def = predvoleneCislovanieFirmy(firma)
  if (!surove || typeof surove !== 'object') return def
  const r = surove as Partial<CislovanieFirmyDiktator>
  const predvolba: PredvolbaCislovaniaDiktatora =
    typeof r.predvolba === 'string' && PLATNE_PREDVOLBY.has(r.predvolba)
      ? (r.predvolba as PredvolbaCislovaniaDiktatora)
      : def.predvolba
  const nulRaw = Number(r.pocetNul)
  const pocetNul: 1 | 2 | 3 | 4 = nulRaw === 1 || nulRaw === 2 || nulRaw === 3 || nulRaw === 4 ? nulRaw : def.pocetNul
  const formatRoka: '4' | '2' | 'none' =
    r.formatRoka === '4' || r.formatRoka === '2' || r.formatRoka === 'none' ? r.formatRoka : def.formatRoka
  const poziciaRoka: 'before' | 'after' = r.poziciaRoka === 'after' ? 'after' : 'before'
  const oddelovacPrefix = typeof r.oddelovacPrefix === 'string' ? r.oddelovacPrefix.slice(0, 4) : def.oddelovacPrefix
  const oddelovacRokCislo =
    typeof r.oddelovacRokCislo === 'string' ? r.oddelovacRokCislo.slice(0, 4) : def.oddelovacRokCislo
  const prefix = typeof r.prefix === 'string' ? r.prefix.trim().slice(0, 12) : def.prefix
  const sufix = typeof r.sufix === 'string' ? r.sufix.trim().slice(0, 12) : def.sufix
  const rokSerie =
    typeof r.rokSerie === 'number' && Number.isFinite(r.rokSerie) && r.rokSerie >= 2020 && r.rokSerie <= 2100
      ? Math.round(r.rokSerie)
      : def.rokSerie
  const dalsieCislo =
    typeof r.dalsieCislo === 'number' && Number.isFinite(r.dalsieCislo) && r.dalsieCislo >= 1
      ? Math.round(r.dalsieCislo)
      : def.dalsieCislo
  const pouzitVlastnuMasku = Boolean(r.pouzitVlastnuMasku)
  const zlozena = zostavMaskuCislovania({
    prefix,
    sufix,
    formatRoka,
    poziciaRoka,
    oddelovacPrefix,
    oddelovacRokCislo,
  })
  const maska =
    pouzitVlastnuMasku && typeof r.maska === 'string' && r.maska.trim() ? r.maska.trim().slice(0, 60) : zlozena

  return {
    predvolba,
    prefix,
    sufix,
    formatRoka,
    poziciaRoka,
    oddelovacPrefix,
    oddelovacRokCislo,
    pocetNul,
    rokSerie,
    dalsieCislo,
    nulovatRocne: r.nulovatRocne !== false,
    povolitRucnyPrepis: r.povolitRucnyPrepis !== false,
    pouzitVlastnuMasku,
    maska,
  }
}

/** Vygeneruje konkrétne číslo projektu podľa konfigurácie firmy, poradia a roka. */
export function formatujCisloProjektuDiktatora(
  cfg: CislovanieFirmyDiktator,
  poradieOverride?: number,
  aktualnyRokOverride?: number,
): string {
  const cielovyRok =
    aktualnyRokOverride && Number.isFinite(aktualnyRokOverride) ? Math.round(aktualnyRokOverride) : cfg.rokSerie || 2026
  const efektivnePoradie =
    poradieOverride !== undefined
      ? Math.max(1, Math.round(poradieOverride))
      : cfg.nulovatRocne && cielovyRok > cfg.rokSerie
        ? 1
        : Math.max(1, Math.round(cfg.dalsieCislo || 1))

  const pad = cfg.pocetNul || 1
  const cisloStr = pad <= 1 ? String(efektivnePoradie) : String(efektivnePoradie).padStart(pad, '0')
  const rokPlny = String(cielovyRok)
  const rokKratky = rokPlny.slice(-2)
  const aktivnaMaska = cfg.pouzitVlastnuMasku && cfg.maska.trim() ? cfg.maska : zostavMaskuCislovania(cfg)

  return aktivnaMaska
    .replace(/\{PISMENA\}/g, cfg.prefix || '')
    .replace(/\{RRRR\}/g, rokPlny)
    .replace(/\{RR\}/g, rokKratky)
    .replace(/\{CISLO\}/g, cisloStr)
    .replace(/\{SUFIX\}/g, cfg.sufix || '')
}
