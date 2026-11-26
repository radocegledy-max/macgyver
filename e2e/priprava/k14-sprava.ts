import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterSVolbami, Sucast, Vyskyt } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7.ts'

/**
 * Príprava E2E balíka Správa – konfigurátor 03 Zdravotechnika (kolo k14, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6):
 * zákazka so 7 miestnosťami ukážky a zapnutým 03, ktorá pripne aktívnu revíziu (uloženie v Správe potom vytvorí
 * novú revíziu), výskyt veci s kusmi po miestnostiach a pohľady do definície na overenie zápisu. Zálohu a obnovu
 * definície, upratanie zákaziek a čítanie rozpočtu berie z balíka k7.
 *
 * ```ts
 * const zaloha = await zalohaDefinicie('zdravotechnika')
 * const stara = await zakazkaS03(`${PREDPONA} stará`)     // 03 zapnutý, prázdne voľby aktívnej revízie
 * … úpravy v Správe …
 * await upracK7(PREDPONA)
 * await obnovDefiniciu(zaloha)
 * ```
 */

export const KOD_03 = 'zdravotechnika'

/** Zákazka so 7 miestnosťami ukážky (m1 Obývačka … m5 Kúpeľňa, m6 WC, m7 Chodba) a prázdnymi voľbami 03. */
export async function zakazkaS03(nazov: string): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, [KOD_03])
  await nastavVolbyModulu(id, KOD_03, (konfig) => konfig)
  return id
}

/** Výskyt veci: kusy po miestnostiach (kód → počet), voľby parametrov. */
export function vyskytVeci(id: string, kusy: Record<string, number>, parametre: Vyskyt['parametre'] = {}): Vyskyt {
  return {
    id,
    parametre,
    miestnosti: [],
    vlastne: null,
    kusy: null,
    rozmer: null,
    sucasti: {},
    rozmiestnenie: { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: '0' },
  }
}

/** Dlaždica definície podľa id (aj v detailoch). */
export function dlazdica03(def: DefiniciaKonfiguratora, id: string): Dlazdica | undefined {
  return def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === id)
}

/** Súčasť (riadok veci) podľa názvu. */
export function sucast03(def: DefiniciaKonfiguratora, dlazdica: string, nazov: string): Sucast | undefined {
  return dlazdica03(def, dlazdica)?.sucasti.find((s) => s.nazov === nazov)
}

/** Parameter s voľbami podľa názvu. */
export function parameter03(def: DefiniciaKonfiguratora, dlazdica: string, nazov: string): ParameterSVolbami | undefined {
  return dlazdica03(def, dlazdica)?.parametre.find((p): p is ParameterSVolbami => p.nazov === nazov && 'volby' in p)
}

/** Typ radiátora (cenový parameter, ktorého cenu nesie súčasť Radiátor). */
export function typRadiatora(def: DefiniciaKonfiguratora): ParameterCeny | undefined {
  return dlazdica03(def, 'radiator')?.parametre.find((p): p is ParameterCeny => p.id === 'typ' && p.typ === 'cena')
}
