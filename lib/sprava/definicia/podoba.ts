/**
 * Ktoré zákazky si po uložení definície nechajú starú podobu (kolo k24 b-B3, R8 – strana editora). Rozpracovaná
 * zákazka si drží podobu definície, kým v konfigurátore niečo z dlaždíc je; prázdny konfigurátor (aj po „Začať
 * odznova“) berie najnovšiu podobu. Uzamknutá (odoslaná) verzia sa nemení nikdy. Editor po uložení menuje rozpracované
 * zákazky, ktoré starú podobu majú ďalej, a povie, že prázdne konfigurátory dostanú novú.
 *
 * Kritérium „niečo z dlaždíc“ musí sedieť so stranou zákazky (balík B2 kola k24): zapnutá dlaždica alebo vlastná
 * dlaždica (práca) v konfigurátore. Pôvodné položky (riadky bez dlaždice) sa nerátajú – podoba ich nemení.
 */
import { plural } from '@/lib/kalkulacia/format'

/** Rozpracovaná zákazka menom a číslom rozpracovanej verzie (ako „koho sa týka“ pri cenníku – k23 b-B4). */
export type ZakazkaNaPodobe = { nazov: string; verzia: number }

/** Voľby modulu (jsonb `modul.volby`) majú obsah z dlaždíc: zapnutá dlaždica alebo vlastná dlaždica. */
export function maObsahZDlazdic(volby: unknown): boolean {
  if (volby === null || typeof volby !== 'object') return false
  const v = volby as { dlazdice?: unknown; vlastneDlazdice?: unknown }
  const dlazdice = v.dlazdice !== null && typeof v.dlazdice === 'object' ? Object.values(v.dlazdice as Record<string, unknown>) : []
  if (dlazdice.some((d) => d !== null && typeof d === 'object' && (d as { zapnuta?: unknown }).zapnuta === true)) return true
  return Array.isArray(v.vlastneDlazdice) && v.vlastneDlazdice.length > 0
}

/** „P6b R“, druhá a ďalšia rozpracovaná verzia s číslom („P6b O v2“). */
export const nazovZakazkyNaPodobe = (z: ZakazkaNaPodobe) => (z.verzia > 1 ? `${z.nazov} v${z.verzia}` : z.nazov)

/** „A“, „A a B“, „A, B a C“; viac ako `max` mien = „A, B, C a 2 ďalšie“. */
function zoznam(mena: readonly string[], max = 5): string {
  if (mena.length > max) return `${mena.slice(0, max).join(', ')} a ${plural(mena.length - max, 'ďalšia', 'ďalšie', 'ďalších')}`
  return mena.length <= 1 ? (mena[0] ?? '') : `${mena.slice(0, -1).join(', ')} a ${mena[mena.length - 1]}`
}

/**
 * Dovetok oznamu po uložení definície (kolo k24 b-B3, b-B6): rozpracované zákazky, ktoré si nechajú starú podobu,
 * lebo v konfigurátore už niečo majú, a že prázdne konfigurátory dostanú novú. Bez takých zákaziek: pri novej podobe
 * (starú používala zákazka) iba druhá veta; inak nič (null).
 */
export function vetaStarejPodoby(stara: readonly ZakazkaNaPodobe[], novaPodoba: boolean): string | null {
  if (stara.length === 0) return novaPodoba ? 'Zákazky s prázdnym konfigurátorom dostanú novú podobu, odoslané ponuky sa nemenia.' : null
  const jedna = stara.length === 1
  return `Starú podobu si ${jedna ? 'nechá zákazka' : 'nechajú zákazky'} ${zoznam(stara.map(nazovZakazkyNaPodobe))} – v konfigurátore už niečo ${jedna ? 'má' : 'majú'}. Zákazky s prázdnym konfigurátorom dostanú novú podobu.`
}
