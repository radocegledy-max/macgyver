/**
 * Mená, z ktorých editor definície skladá značky ľudsky (kolo k21 C7): značka voľby alebo dlaždice vznikla z jej
 * názvu bez diakritiky („farebna“ = voľba Farebná, „obklad“ = dlaždica Obklad) – `nazovZnacky` ich porovná rovnako
 * ako názvy miestností šablóny. Čisté dáta, poradie definície (prvá zhoda vyhráva).
 */
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { vsetkyDlazdice } from './upravy'

export function menaPreZnacky(def: DefiniciaKonfiguratora): { nazov: string }[] {
  const out: { nazov: string }[] = []
  for (const { dlazdica } of vsetkyDlazdice(def)) {
    for (const p of dlazdica.parametre) if ('volby' in p) for (const v of p.volby) out.push({ nazov: v.nazov })
    out.push({ nazov: dlazdica.nazov })
  }
  return out
}
