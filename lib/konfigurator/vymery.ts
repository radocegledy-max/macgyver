/**
 * Čipy výmer v konfigurátore (Main:1745–1752, rozbor §3.3.2): odvodená výmera ako výraz z čipov, počty naviazaných
 * položiek a zvýraznenie riadkov pri hoveri / focuse čipu.
 */
import type { Polozka, VyhodnoteneVymery, Vymera } from '@/lib/kalkulacia'
import { fcislo, NB, plural, tokenizujVyraz, zavisiOd } from '@/lib/kalkulacia'

/**
 * Krátke názvy výmer v čipoch výrazu (prototyp ich má natvrdo vo `VYM[].expr`: „Laminát“, „Dlažba“, „Steny“,
 * „Stropy“, „Zelená“). Výmera bez krátkeho názvu sa v čipe zobrazí celým názvom.
 */
export const KRATKE_NAZVY: Readonly<Record<string, string>> = {
  steny: 'Steny',
  stropy: 'Stropy',
  podlaha_laminat: 'Laminát',
  dlazba: 'Dlažba',
  podlahy_spolu: 'Podlahy',
  obklad_120x60: 'Obklad',
  mozaika: 'Mozaika',
  malba_zelena: 'Zelená',
  malba_biela: 'Biela',
}

export type CastVyrazu = { druh: 'vymera'; kod: string; text: string } | { druh: 'text'; text: string }

/** Zobrazenie operátorov ako v dizajne: „−“ (U+2212), „×“. */
const OPERATOR: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '/' }

/** Výraz odvodenej výmery ako čipy (výmera) a text (operátor, číslo, zátvorka). Chybný výraz → celý text. */
export function castiVyrazu(vyraz: string, vymery: readonly Vymera[]): CastVyrazu[] {
  const { tokeny, chyba } = tokenizujVyraz(vyraz)
  if (chyba) return [{ druh: 'text', text: vyraz }]
  return tokeny.map((t): CastVyrazu => {
    switch (t.typ) {
      case 'vymera':
        return { druh: 'vymera', kod: t.kod, text: KRATKE_NAZVY[t.kod] ?? vymery.find((v) => v.kod === t.kod)?.nazov ?? t.kod }
      case 'operator':
        return { druh: 'text', text: OPERATOR[t.znak] as string }
      case 'cislo':
        return { druh: 'text', text: fcislo(t.hodnota, 0, 3) }
      case 'zatvorka':
        return { druh: 'text', text: t.znak }
    }
  })
}

/**
 * Ukázať pás „Výmery bytu“ v module (R50)? Áno, ak má modul aspoň jednu položku s väzbou na výmeru (aj prerušenou –
 * „vrátiť väzbu“ ju obnoví). Počíta sa z obchodu, takže pás sa objaví s prvou väzbou a zmizne s poslednou.
 */
export function maVazbyNaVymery(polozky: readonly Pick<Polozka, 'vazba'>[]): boolean {
  return polozky.some((p) => p.vazba !== null)
}

/** Počet položiek naviazaných priamo na výmeru: aktívne väzby a prerušené (ručne prepísané). */
export function pocetVazieb(polozky: readonly Polozka[], kod: string): { aktivne: number; prerusene: number } {
  let aktivne = 0
  let prerusene = 0
  for (const p of polozky) {
    if (p.vazba !== kod) continue
    if (p.vazbaPrerusena) prerusene++
    else aktivne++
  }
  return { aktivne, prerusene }
}

/** „4 položky · 1 prepísaná“, „2 položky“, „0 položiek“ (Main:1750). */
export function textPoctuVazieb({ aktivne, prerusene }: { aktivne: number; prerusene: number }): string {
  const prepisane = prerusene ? ' · ' + prerusene + NB + (prerusene === 1 ? 'prepísaná' : 'prepísané') : ''
  return plural(aktivne, 'položka', 'položky', 'položiek') + prepisane
}

/**
 * Je riadok zvýraznený čipom výmery? Áno, ak má aktívnu väzbu na danú výmeru alebo na výmeru, ktorá od nej závisí
 * (hover na „Steny“ zvýrazní aj bielu maľbu, Main:1740).
 */
export function zvyraznenyRiadok(
  p: Pick<Polozka, 'vazba' | 'vazbaPrerusena'>,
  aktivnaVymera: string | null,
  vymery: VyhodnoteneVymery,
): boolean {
  return aktivnaVymera !== null && p.vazba !== null && !p.vazbaPrerusena && zavisiOd(vymery, p.vazba, aktivnaVymera)
}
