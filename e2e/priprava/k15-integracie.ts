import type { Rozpocet } from '../../lib/kalkulacia/index.ts'
import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import type { Rozmiestnenie } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { MIESTNOSTI_UKAZKY, type MiestnostE2e } from './k7'
import { rozpocetZakazky } from './plan.ts'

/**
 * Príprava E2E kola k15 / B3 – integrácie konfigurátora 04 Elektroinštalácia s mriežkou miestností
 * (`e2e/k15-integracie.spec.ts`). Zákazky zakladá `zalozZakazkuSMiestnostami` (k7), voľby `nastavVolbyModulu`
 * (k7 – rýchly štart alebo funkcia nad voľbami, jedna dávka cez strážcu). Tu sú miestnosti so značkami šablón po
 * seede 04, iný byt pre skript a stav 04 v uloženej zákazke.
 *
 * ```ts
 * const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_04, [KOD_04])
 * await nastavVolbyModulu(id, KOD_04, 'kompletna')
 * const s = await stav04(id)   // { zapnuty, kusy: { zasuvky: [{ miestnosti: { m1: '6', … }, inde: '0' }] }, riadky, predaj }
 * ```
 */

export const KOD_04 = 'elektroinstalacia'

/**
 * 7 miestností ukážky (Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC, Chodba – m1 – m7) so značkami šablón po
 * seede 04 – Chodba so značkou `chodba` (zvyčajné počty nad šablónou: 25 zásuviek, 12 vypínačov, 16 svetiel, 3 internet).
 */
export const MIESTNOSTI_04: readonly MiestnostE2e[] = MIESTNOSTI_UKAZKY.map((m) => (m.nazov === 'Chodba' && !m.znacky.includes('chodba') ? { ...m, znacky: [...m.znacky, 'chodba'] } : m))

/** Iný byt (skript zo zákazky so 7 miestnosťami pustený tu): kuchyňa, dve izby, kúpeľňa, chodba – kódy m1 – m5. */
export const INY_BYT_04: readonly MiestnostE2e[] = [
  { nazov: 'Kuchyňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { nazov: 'Izba', dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { nazov: 'Kúpeľňa', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { nazov: 'Chodba', dlzka: '3', sirka: '1', vyska: null, dvere: 3, okna: 0, znacky: ['chodba'] },
  { nazov: 'Pracovňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

export type Stav04 = {
  zapnuty: boolean
  /** kusy po miestnostiach zapnutých vecí (id dlaždice → rozmiestnenie výskytov) */
  kusy: Record<string, (Rozmiestnenie | undefined)[]>
  /** predmety generovaných riadkov 04 (zlúčené riadky = názov položky cenníka) */
  riadky: string[]
  /** predaj 04 bez DPH z enginu */
  predaj: string
  rozpocet: Rozpocet
}

/** Stav 04 v poslednej verzii zákazky (iba veci s kusmi po miestnostiach v `kusy`). */
export async function stav04(zakazkaId: string): Promise<Stav04> {
  const r = await rozpocetZakazky(zakazkaId)
  const m = r.moduly.find((x) => x.kod === KOD_04)
  return {
    zapnuty: m?.zapnuty ?? false,
    kusy: Object.fromEntries(
      Object.entries(m?.konfig?.dlazdice ?? {})
        .filter(([, s]) => s.zapnuta && s.vyskyty.length > 0 && s.vyskyty.some((v) => v.rozmiestnenie !== undefined))
        .map(([id, s]) => [id, s.vyskyty.map((v) => v.rozmiestnenie)]),
    ),
    riadky: (m?.polozky ?? []).filter((p) => p.konfigKluc !== null).map((p) => p.predmet),
    predaj: vypocitajZakazku(r).moduly[KOD_04]?.predaj.zaokruhlene ?? '0.00',
    rozpocet: r,
  }
}
