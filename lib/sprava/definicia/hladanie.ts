/**
 * Výber položky cenníka v editore dlaždice (kolo k24 b-B1): pri položke iného konfigurátora jeho meno („03
 * Zdravotechnika“) a cena tak, ako ju bude rátať tento konfigurátor („tu 20,40 € / ks“) – tú dá server
 * (`polozkyPreDefiniciu` – prirážka a predaj z cenníka tohto konfigurátora), tu sa nič neráta. Položky tohto
 * konfigurátora sú navrchu.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { eur, mjL } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, MODULY } from '@/lib/moduly'

/** „03 Zdravotechnika“; položka bez konfigurátora „mimo konfigurátorov“. */
export function menoKonfiguratora(kod: string | null | undefined): string {
  const m = MODULY.find((x) => x.kod === kod)
  return m ? `${cisloNaDveMiesta(m.cislo)} ${m.nazov}` : 'mimo konfigurátorov'
}

/** Výsledok hľadania – to, čo riadok potrebuje. */
export type VysledokHladania = { modulKod: string | null; sekcia: string; mj: string; predajMj: Cislo | null }

/** Položka patrí inému konfigurátoru (alebo žiadnemu) ako ten, ktorého dlaždicu Admin upravuje. */
export const jeZInehoKonfiguratora = (x: Pick<VysledokHladania, 'modulKod'>, kod: string) => (x.modulKod || null) !== kod

/**
 * Tichý riadok pod názvom výsledku: „Obklady · 18,70 € / ks“; pri položke iného konfigurátora „03 Zdravotechnika ·
 * Obklady · tu 20,40 € / ks“ – `tu` = predaj / MJ z tohto konfigurátora (`undefined` = ešte sa načítava, cena sa
 * neukáže; `null` = bez ceny).
 */
export function popisVysledku(x: VysledokHladania, kod: string, tu?: Cislo | null): string {
  const sekcia = x.sekcia || 'nezaradené'
  if (!jeZInehoKonfiguratora(x, kod)) return [sekcia, x.predajMj === null ? 'bez ceny' : `${eur(x.predajMj)} / ${mjL(x.mj)}`].join(' · ')
  const cena = tu === undefined ? null : tu === null ? 'tu bez ceny' : `tu ${eur(tu)} / ${mjL(x.mj)}`
  return [menoKonfiguratora(x.modulKod), sekcia, cena].filter((c): c is string => c !== null).join(' · ')
}

/** Položky tohto konfigurátora navrchu (inak poradie servera ostáva). */
export function zoradVysledky<T extends Pick<VysledokHladania, 'modulKod'>>(vysledky: readonly T[], kod: string): T[] {
  return [...vysledky.filter((x) => !jeZInehoKonfiguratora(x, kod)), ...vysledky.filter((x) => jeZInehoKonfiguratora(x, kod))]
}
