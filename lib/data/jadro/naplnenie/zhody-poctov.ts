/**
 * Vynechanie zhôd počtov (`DefiniciaKonfiguratora.zhodyPoctov`, J-N3-2), ktoré so zdrojmi neprešli overením – dlaždica
 * tam v aktívnej definícii iného konfigurátora nie je (Admin ju odobral). Spoločný pomocník naplnenia pozná iba
 * odporúčania a prepojenia; ostatné cesty dá riadku registra (`NaplnenieModulu.vynechaj`). Konfigurátory 07 a 11.
 */
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { menoModulu } from './pomocnik'

/** Definícia bez zhôd počtov, na ktoré ukazujú cesty chýb (`zhodyPoctov.N…`), a vety o vynechaných. */
export function vynechajZhody(def: DefiniciaKonfiguratora, cesty: readonly string[]): { definicia: DefiniciaKonfiguratora; vynechane: string[] } {
  const zle = new Set(cesty.flatMap((c) => /^zhodyPoctov\.(\d+)(?:\.|$)/.exec(c)?.[1] ?? []).map(Number))
  const zhody = def.zhodyPoctov ?? []
  if (zle.size === 0 || zhody.length === 0) return { definicia: def, vynechane: [] }
  const vynechane = zhody.filter((_, i) => zle.has(i)).map((z) => `porovnanie počtu „${z.nazov}“ s konfigurátorom ${menoModulu(z.modul)}`)
  const ostava = zhody.filter((_, i) => !zle.has(i))
  const definicia: DefiniciaKonfiguratora = { ...def }
  if (ostava.length > 0) definicia.zhodyPoctov = ostava
  else delete definicia.zhodyPoctov
  return { definicia, vynechane }
}
