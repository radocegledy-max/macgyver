import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterRezervy, PravidloSpotreby, Sucast } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7.ts'

/**
 * Príprava E2E balíka Správa – konfigurátor 02 Stavba – materiál (kolo k13, docs/KONFIGURATOR-MATERIAL.md §7):
 * zákazka, ktorá pripne aktívnu revíziu 02 (uloženie v Správe potom vytvorí novú revíziu), a pohľady do definície
 * na overenie zápisu. Zálohu a obnovu definície, upratanie zákaziek a čítanie rozpočtu berie z balíka k7.
 *
 * ```ts
 * const zaloha = await zalohaDefinicie('stavba-material')
 * const stara = await zakazkaS02(`${PREDPONA} stará`)     // 01 aj 02 zapnuté, 02 má voľby aktívnej revízie
 * … úpravy v Správe …
 * await upracK7(PREDPONA)
 * await obnovDefiniciu(zaloha)
 * ```
 */

export const KOD_02 = 'stavba-material'

/** Zákazka so 7 miestnosťami ukážky, zapnutými 01 a 02 a prázdnymi voľbami 02 (pripnutá aktívna revízia 02). */
export async function zakazkaS02(nazov: string): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, ['stavba-praca', KOD_02])
  await nastavVolbyModulu(id, KOD_02, (konfig) => konfig)
  return id
}

/** Dlaždica definície podľa id (aj v detailoch). */
export function dlazdica(def: DefiniciaKonfiguratora, id: string): Dlazdica | undefined {
  return def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === id)
}

/** Riadok materiálu skupiny podľa názvu. */
export function riadok(def: DefiniciaKonfiguratora, skupina: string, nazov: string): Sucast | undefined {
  return dlazdica(def, skupina)?.sucasti.find((s) => s.nazov === nazov)
}

/** Pravidlo spotreby riadku (iba riadok so spotrebou z práce). */
export function spotrebaRiadku(def: DefiniciaKonfiguratora, skupina: string, nazov: string): PravidloSpotreby | undefined {
  const s = riadok(def, skupina, nazov)
  return s?.mnozstvo.druh === 'spotreba' ? s.mnozstvo : undefined
}

/** Variant (cenový parameter) skupiny podľa id. */
export function variant(def: DefiniciaKonfiguratora, skupina: string, id: string): ParameterCeny | undefined {
  return dlazdica(def, skupina)?.parametre.find((p): p is ParameterCeny => p.id === id && p.typ === 'cena')
}

/** Rezerva skupiny. */
export function rezerva(def: DefiniciaKonfiguratora, skupina: string): ParameterRezervy | undefined {
  return dlazdica(def, skupina)?.parametre.find((p): p is ParameterRezervy => p.typ === 'rezerva')
}
