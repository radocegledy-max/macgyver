import type { Rozpocet } from '../../lib/kalkulacia/index.ts'
import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import type { Rozmiestnenie } from '../../lib/kalkulacia/konfigurator/typy.ts'
import type { MiestnostE2e } from './k7'
import { rozpocetZakazky } from './plan.ts'

/**
 * Príprava E2E kola k14 / B3 – integrácie konfigurátora 03 Zdravotechnika s vecami (`e2e/k14-integracie.spec.ts`).
 * Zákazky zakladá `zalozZakazkuSMiestnostami` (k7), voľby `nastavVolbyModulu` (k7 – rýchly štart alebo funkcia nad
 * voľbami, jedna dávka cez strážcu). Tu je iba stav 03 v uloženej zákazke a iný byt pre skript.
 *
 * ```ts
 * const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, [KOD_03])
 * await nastavVolbyModulu(id, KOD_03, 'kompletna')
 * const s = await stav03(id)   // { zapnuty, kusy: { radiator: [{ miestnosti: { m1: '1', … }, inde: '0' }] }, riadky, predaj }
 * ```
 */

export const KOD_03 = 'zdravotechnika'

/**
 * Iný byt (skript zo zákazky so 7 miestnosťami pustený tu): bez WC, kuchyňa a dve izby s oknom, šatník bez okna,
 * kúpeľňa – značky ako šablóny miestností zo Správy, kódy m1 – m5.
 */
export const INY_BYT: readonly MiestnostE2e[] = [
  { nazov: 'Kuchyňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { nazov: 'Izba', dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { nazov: 'Šatník', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['izba'] },
  { nazov: 'Kúpeľňa', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { nazov: 'Spálňa', dlzka: '4', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

export type Stav03 = {
  zapnuty: boolean
  /** kusy po miestnostiach zapnutých vecí (id dlaždice → rozmiestnenie výskytov) */
  kusy: Record<string, (Rozmiestnenie | undefined)[]>
  /** predmety generovaných riadkov 03 */
  riadky: string[]
  /** predaj 03 bez DPH z enginu */
  predaj: string
  rozpocet: Rozpocet
}

/** Stav 03 v poslednej verzii zákazky. */
export async function stav03(zakazkaId: string): Promise<Stav03> {
  const r = await rozpocetZakazky(zakazkaId)
  const m = r.moduly.find((x) => x.kod === KOD_03)
  return {
    zapnuty: m?.zapnuty ?? false,
    kusy: Object.fromEntries(
      Object.entries(m?.konfig?.dlazdice ?? {})
        .filter(([, s]) => s.zapnuta && s.vyskyty.length > 0)
        .map(([id, s]) => [id, s.vyskyty.map((v) => v.rozmiestnenie)]),
    ),
    riadky: (m?.polozky ?? []).filter((p) => p.konfigKluc !== null).map((p) => p.predmet),
    predaj: vypocitajZakazku(r).moduly[KOD_03]?.predaj.zaokruhlene ?? '0.00',
    rozpocet: r,
  }
}
