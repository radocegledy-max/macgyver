/**
 * Dá sa výsledok importu uložiť? Databáza drží ceny MJ na 4 desatinné miesta, množstvá na 3 a prirážky a rabaty položiek na 10
 * (lib/db/schema – rovnako ako `PRAVIDLA_CISEL` operácií). Číslo s viac miestami by prevod do riadkov odmietol
 * technickou hláškou („Cena MJ „30.800000000000004“ má viac ako 4 desatinných miest …“). Importér hodnoty Excelu
 * potichu nezaokrúhľuje – zákazka by mala iné čísla, než aké ukázal náhľad (výnimka: pevná cena z opravy chybného
 * vzorca, `harok.ts`). Preto sa pred založením nájde prvá taká hodnota a rozpočtár dostane vetu s hárkom a riadkom.
 */
import type { Cislo, Polozka } from '@/lib/kalkulacia'
import { plural } from '@/lib/kalkulacia/format'
import { PRAVIDLA_CISEL, pocetDesatinnych, type DruhCisla } from '@/lib/operacie/cisla'
import type { VysledokImportu } from './typy'

/** Číselné polia položky, ktoré sa ukladajú, s druhom presnosti a názvom pre vetu. */
const POLIA: readonly { pole: keyof Polozka; druh: DruhCisla; nazov: string; ho: 'ho' | 'ju' }[] = [
  { pole: 'mnozstvo', druh: 'mnozstvo', nazov: 'množstvo', ho: 'ho' },
  { pole: 'nakupMj', druh: 'cena', nazov: 'nákup za MJ', ho: 'ho' },
  { pole: 'pevnaCena', druh: 'cena', nazov: 'predaj za MJ', ho: 'ho' },
  { pole: 'cennikovaCena', druh: 'cena', nazov: 'cenníková cena', ho: 'ju' },
  { pole: 'vlastnaPrirazka', druh: 'prirazka', nazov: 'prirážka', ho: 'ju' },
  { pole: 'rabat', druh: 'rabat', nazov: 'rabat', ho: 'ho' },
]

/** „30.800000000000004“ → „30,800000000000004“ (celé číslo, ako je v Exceli – bez zaokrúhlenia). */
const cisloVoVete = (x: Cislo) => x.replace('.', ',')

const desatinne = (miest: number) => plural(miest, 'desatinné miesto', 'desatinné miesta', 'desatinných miest')

/**
 * Prvá hodnota importu, ktorú databáza neuloží bez straty presnosti, ako veta pre rozpočtára; null = zákazka sa dá
 * založiť. „Položku „hrebeň“ (hárok Elektro, riadok 38) sa nepodarilo prevziať – predaj za MJ 30,800000000000004 má
 * viac ako 4 desatinné miesta. Upravte ho v Exceli a zákazku založte znova.“
 */
export function chybaUlozenia(v: Pick<VysledokImportu, 'rozpocet' | 'zdroj'>): string | null {
  for (const m of v.rozpocet.moduly) {
    for (const p of m.polozky) {
      for (const { pole, druh, nazov, ho } of POLIA) {
        const x = p[pole] as Cislo | null
        const miest = PRAVIDLA_CISEL[druh].miest
        if (x === null || pocetDesatinnych(x) <= miest) continue
        const z = v.zdroj[p.id]
        const kde = z ? ` (hárok ${z.harok}, riadok ${z.riadok})` : ''
        return (
          `Položku „${p.predmet || 'bez názvu'}“${kde} sa nepodarilo prevziať – ${nazov} ${cisloVoVete(x)} má viac ako ` +
          `${desatinne(miest)}. Upravte ${ho} v Exceli a zákazku založte znova.`
        )
      }
    }
  }
  return null
}
