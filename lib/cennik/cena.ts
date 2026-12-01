/**
 * Ceny cenníka: aktuálna cena k dátumu, režim ceny položky zákazky, predaj / MJ pri prirážke modulu (počíta engine
 * lib/kalkulacia, nie vlastný vzorec) a hromadná zmena ceny o percento.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { vypocitajPolozku } from '@/lib/kalkulacia'
import { nasaCena } from '@/lib/kalkulacia/konfigurator/ceny'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import { novaPolozka } from '@/lib/operacie'
import type { CenaCennika, RezimCennika, ZakladCeny } from './typy'

/** Dnešný dátum v Europe/Bratislava (`YYYY-MM-DD`) – platnosť cien sa počíta v miestnom čase. */
export function dnesnyDatum(teraz: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava' }).format(teraz)
}

/**
 * Hranica starej ceny (Správa → Ceny a prirážky): deň pred `mesiacov` kalendárnymi mesiacmi k dátumu `dnes`
 * (31. 8. − 6 mesiacov = 28. 2.). Cena platná od skoršieho dňa je stará.
 */
export function hranicaStarejCeny(mesiacov: number, dnes: string = dnesnyDatum()): string {
  const [r, m, d] = dnes.split('-').map(Number) as [number, number, number]
  const index = r * 12 + (m - 1) - mesiacov
  const rok = Math.floor(index / 12)
  const mesiac = index - rok * 12 + 1
  const posledny = new Date(Date.UTC(rok, mesiac, 0)).getUTCDate()
  return `${String(rok).padStart(4, '0')}-${String(mesiac).padStart(2, '0')}-${String(Math.min(d, posledny)).padStart(2, '0')}`
}

/** Je cena stará? (platí od dňa pred hranicou; bez ceny alebo bez hranice nie) */
export function jeStaraCena(platnostOd: string | null, hranica: string | null): boolean {
  return platnostOd !== null && hranica !== null && platnostOd < hranica
}

/**
 * Aktuálna cena k dátumu = záznam s najneskorším `platnostOd` ≤ dátum; pri rovnakom dátume neskôr zapísaný
 * (`vytvorene`, potom id). Cena s budúcou platnosťou sa ešte nepoužije. Žiadna platná cena → null.
 */
export function aktualnaCena<T extends Pick<CenaCennika, 'id' | 'platnostOd' | 'vytvorene'>>(
  ceny: readonly T[],
  datum: string = dnesnyDatum(),
): T | null {
  let najlepsia: T | null = null
  for (const c of ceny) {
    if (c.platnostOd > datum) continue
    if (
      najlepsia === null ||
      c.platnostOd > najlepsia.platnostOd ||
      (c.platnostOd === najlepsia.platnostOd &&
        (c.vytvorene > najlepsia.vytvorene || (c.vytvorene === najlepsia.vytvorene && c.id > najlepsia.id)))
    ) {
      najlepsia = c
    }
  }
  return najlepsia
}

/** Režim ceny podľa docs/KONCEPT-2.md §3.2: cenníková cena → `list`, inak nákup → `inherit`, inak `bezCeny`. */
export function rezimCeny(cena: ZakladCeny | null): RezimCennika {
  if (cena?.cennikovaCena != null) return 'list'
  if (cena?.nakupMj != null) return 'inherit'
  return 'bezCeny'
}

/** Polia ceny položky zákazky (`NovaPolozka`) z ceny cenníka. */
export function cenyPolozky(cena: ZakladCeny | null): {
  rezim: 'list' | 'inherit'
  nakupMj: Cislo | null
  cennikovaCena: Cislo | null
  rabat: Cislo | null
} {
  const rezim = rezimCeny(cena)
  if (rezim === 'list') {
    return { rezim: 'list', nakupMj: cena?.nakupMj ?? null, cennikovaCena: cena?.cennikovaCena ?? null, rabat: cena?.rabat ?? null }
  }
  return { rezim: 'inherit', nakupMj: cena?.nakupMj ?? null, cennikovaCena: null, rabat: null }
}

export type PredajCennika = {
  rezim: RezimCennika
  /** efektívny nákup / MJ (pri `list` = cenník × (1 − rabat)) */
  nakupMj: Cislo | null
  /** predaj / MJ (pri `list` = cenníková cena, pri `inherit` = nákup × (1 + prirážka)) */
  predajMj: Cislo | null
  /** prirážka, ktorou sa predaj počítal (iba `inherit`) */
  prirazka: Cislo | null
}

/**
 * Predaj a nákup / MJ položky cenníka pri prirážke modulu – výpočet robí engine (`vypocitajPolozku`). `cennikAkoNakup`
 * (aktívna definícia konfigurátora s cenou z cenníka dodávateľa ako nákupom – kolo k25 R3, fáza C): cenníková cena −
 * rabat je nákup a predaj = nákup × (1 + prirážka), ako riadok v zákazke; režim ostáva `list` (formulár ceny ponúkne
 * „Cenník a rabat“).
 */
export function predajCennika(cena: ZakladCeny | null, prirazkaModulu: Cislo, cennikAkoNakup = false): PredajCennika {
  const polia =
    cennikAkoNakup && cena?.cennikovaCena != null
      ? { rezim: 'inherit' as const, nakupMj: nasaCena(cena.cennikovaCena, cena.rabat), cennikovaCena: null, rabat: null }
      : cenyPolozky(cena)
  const p = novaPolozka('cennik', { ...polia, mnozstvo: '1' })
  const v = vypocitajPolozku({ ...p, sekciaId: 'cennik', poradie: 0 }, { prirazkaModulu, vymery: null })
  return { rezim: rezimCeny(cena), nakupMj: v.nakupMj, predajMj: v.predajMj, prirazka: v.pouzitaPrirazka }
}

/** Najmenšia zmena ceny v percentách (−100 % by cenu vynulovalo). */
const MIN_PERCENTO = '-99.99'
const MAX_PERCENTO = '1000'

/**
 * Hromadná zmena ceny o percento (napr. „5“ = +5 %, „-3,5“ = −3,5 %): nákup aj cenníková cena × (1 + p / 100),
 * zaokrúhlené na 4 desatinné miesta (ROUND_HALF_UP), rabat ostáva. Bez ceny → null (nie je čo meniť).
 * Percento mimo −99,99 až 1 000 → null.
 */
export function cenaZmenenaOPercento(cena: ZakladCeny | null, percento: Cislo): ZakladCeny | null {
  if (cena === null || (cena.nakupMj === null && cena.cennikovaCena === null)) return null
  const p = d(percento)
  if (p.lt(MIN_PERCENTO) || p.gt(MAX_PERCENTO)) return null
  const koef = d('1').plus(p.div(100))
  const zmen = (x: Cislo | null) => (x === null ? null : cislo(d(x).times(koef).toDecimalPlaces(4, D.ROUND_HALF_UP)))
  return { nakupMj: zmen(cena.nakupMj), cennikovaCena: zmen(cena.cennikovaCena), rabat: cena.rabat }
}

/**
 * Rovnaké ceny – import a hromadné akcie nezapíšu cenu bez zmeny. Nákup a cenník: „12.5“ = „12.50“, null iba s null;
 * rabat: null = 0 (rovnako ako v engine).
 */
export function rovnakaCena(a: ZakladCeny | null, b: ZakladCeny | null): boolean {
  const rovne = (x: Cislo | null | undefined, y: Cislo | null | undefined) =>
    x == null || y == null ? (x ?? null) === (y ?? null) : d(x).eq(d(y))
  return rovne(a?.nakupMj, b?.nakupMj) && rovne(a?.cennikovaCena, b?.cennikovaCena) && d(a?.rabat ?? '0').eq(d(b?.rabat ?? '0'))
}
