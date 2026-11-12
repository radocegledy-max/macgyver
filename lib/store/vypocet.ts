/**
 * Zapamätaný výpočet zákazky pre obchod: výsledok zákazky sa pamätá pre každý objekt rozpočtu a výsledok modulu pre
 * každý objekt modulu. Vďaka zdieľaniu nezmenených častí (lib/operacie) sa pri zmene jednej bunky prepočíta iba
 * jej modul a súčty zákazky. Modul s aktívnou väzbou závisí aj od hodnôt naviazaných výmer.
 */
import type { KontextModulu, MinimalnaPrirazka, Modul, Rozpocet, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia'
import { vypocitajModul, vypocitajZakazku } from '@/lib/kalkulacia'

export type Vypocitaj = (rozpocet: Rozpocet) => VysledokZakazky

/** Podpis vstupov modulu, ktoré nie sú v objekte modulu: sadzba DPH a hodnoty (aj chyby) naviazaných výmer. */
function podpis(modul: Modul, kontext: KontextModulu): string {
  const kody = new Set<string>()
  for (const p of modul.polozky) if (p.vazba !== null && !p.vazbaPrerusena) kody.add(p.vazba)
  const vymery = [...kody].map((kod) => {
    const v = kontext.vymery?.vymery[kod]
    return v ? `${kod}=${v.hodnota ?? ''}|${v.chyba?.sprava ?? ''}` : `${kod}?`
  })
  return [kontext.sadzbaDph, ...vymery].join('\n')
}

/**
 * Vytvorí zapamätaný výpočet. Výsledok je vždy rovnaký ako `vypocitajZakazku(rozpocet, { minimalnaPrirazka })`.
 * @param pocitadlo voliteľne dostane kód každého naozaj prepočítaného modulu (testy)
 */
export function vytvorVypocet(minimalnaPrirazka: MinimalnaPrirazka = null, pocitadlo?: (kod: string) => void): Vypocitaj {
  const moduly = new WeakMap<Modul, { podpis: string; vysledok: VysledokModulu }>()
  const zakazky = new WeakMap<Rozpocet, VysledokZakazky>()
  const modul = (m: Modul, kontext: KontextModulu): VysledokModulu => {
    const p = podpis(m, kontext)
    const zapamatany = moduly.get(m)
    if (zapamatany?.podpis === p) return zapamatany.vysledok
    pocitadlo?.(m.kod)
    const vysledok = vypocitajModul(m, kontext)
    moduly.set(m, { podpis: p, vysledok })
    return vysledok
  }
  return (rozpocet) => {
    const zapamatany = zakazky.get(rozpocet)
    if (zapamatany) return zapamatany
    const vysledok = vypocitajZakazku(rozpocet, { minimalnaPrirazka, vypocitajModul: modul })
    zakazky.set(rozpocet, vysledok)
    return vysledok
  }
}
