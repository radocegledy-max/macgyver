/**
 * Texty prvku „Overiť vo VIES“ (kolo k9) – čisté funkcie bez Reactu a servera (testuje ich texty.test.ts): riadok
 * výsledku pod poľom IČ DPH a „Použiť názov a adresu“ (čo sa prepíše).
 */
import { fd } from '@/lib/kalkulacia/format'
import { dnesVBratislave } from '@/lib/klient/zostav'
import type { ViesJson } from './typy'

/** Dátum overenia v Europe/Bratislava („24. 11. 2026“). */
export function datumOverenia(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : fd(dnesVBratislave(d))
}

/** Adresa z VIES do poľa: viacriadková ostane po riadkoch, do jednoriadkového poľa sa riadky spoja čiarkou. */
export function adresaZVies(adresa: string, jednoriadkova: boolean): string {
  const riadky = adresa
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
  return riadky.join(jednoriadkova ? ', ' : '\n')
}

/** „Platné IČ DPH · GOOGLE IRELAND LIMITED, 3RD FLOOR … · overené 24. 11. 2026“ */
export function textPlatneho(v: Pick<ViesJson, 'nazov' | 'adresa' | 'kedy'>): string {
  const udaje = [v.nazov, adresaZVies(v.adresa, true)].filter(Boolean).join(', ')
  const datum = datumOverenia(v.kedy)
  return ['Platné IČ DPH', udaje || null, datum ? `overené ${datum}` : null].filter(Boolean).join(' · ')
}

/** „IČ DPH nie je vo VIES platné · overené 24. 11. 2026“ */
export function textNeplatneho(v: Pick<ViesJson, 'kedy'>): string {
  const datum = datumOverenia(v.kedy)
  return `IČ DPH nie je vo VIES platné${datum ? ` · overené ${datum}` : ''}`
}

export type RozdielPola = { pole: 'nazov' | 'adresa'; popis: string; terajsie: string; nove: string }

/**
 * Čo „Použiť názov a adresu“ vyplní: iba údaje, ktoré VIES vrátil. `rozdiely` = polia, ktoré sú už vyplnené inak
 * (tie sa prepíšu až po potvrdení klikom); `nic` = VIES nič nevrátil alebo je všetko rovnaké.
 */
export function prevzatieZVies(
  v: Pick<ViesJson, 'nazov' | 'adresa'>,
  formular: { nazov: string; adresa: string },
  jednoriadkova: boolean,
): { nove: { nazov: string; adresa: string }; rozdiely: RozdielPola[]; nic: boolean } {
  const zVies = { nazov: v.nazov.trim(), adresa: adresaZVies(v.adresa, jednoriadkova) }
  const nove = { nazov: zVies.nazov || formular.nazov, adresa: zVies.adresa || formular.adresa }
  const rozdiely: RozdielPola[] = []
  const rovnake = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
  for (const [pole, popis] of [
    ['nazov', 'Názov'],
    ['adresa', 'Adresa'],
  ] as const) {
    const terajsie = formular[pole]
    if (zVies[pole] && terajsie.trim() && !rovnake(terajsie, zVies[pole])) rozdiely.push({ pole, popis, terajsie, nove: zVies[pole] })
  }
  const nic = (!zVies.nazov || rovnake(zVies.nazov, formular.nazov)) && (!zVies.adresa || rovnake(zVies.adresa, formular.adresa))
  return { nove, rozdiely, nic }
}
