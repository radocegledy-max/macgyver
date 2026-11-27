import type { Rozpocet } from '../../lib/kalkulacia/index.ts'
import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import type { Vyskyt } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { zapniDlazdicu } from '../../lib/konfigurator/dynamicky/akcie.ts'
import type { AkciaVolieb, MiestnostE2e } from './k7'
import { rozpocetZakazky } from './plan.ts'

/**
 * Príprava E2E kola k16 / B3 – integrácie konfigurátora 05 Podlaha (`e2e/k16-integracie.spec.ts`). Zákazky zakladá
 * `zalozZakazkuSMiestnostami` (k7 – 7 miestností ukážky s rozmermi vzoru, kódy m1 – m7), voľby `nastavVolbyModulu`
 * (k7 – rýchly štart alebo funkcia nad voľbami, jedna dávka cez strážcu). Tu sú voľby 05 (karty, doplnky), pokládka
 * v 01, iný byt pre skript a stav 05 v uloženej zákazke.
 *
 * ```ts
 * const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, ['stavba-praca', KOD_05])
 * await nastavVolbyModulu(id, 'stavba-praca', pokladka01)                       // plávajúca podlaha ako klik
 * await nastavVolbyModulu(id, KOD_05, volby05([['laminat', ['m1']]], true))      // laminát v Obývačke + 3 doplnky
 * const s = await stav05(id)   // { podlahy: [['laminat', ['m1'], 'r5']], dlazdice: ['podlaha', …], riadky, predaj }
 * ```
 */

export const KOD_05 = 'podlaha'

/** Výskyt podlahy (karta `vyrobok`) s miestnosťami a rezervou. */
function podlaha(id: string, vyrobok: string, miestnosti: string[], rezerva = 'r5'): Vyskyt {
  return { id, parametre: { vyrobok, rezerva }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} }
}

function doplnok(id: string): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }
}

/** Voľby 05: karty `[voľba, kódy miestností]` a voliteľne tri doplnky (ako po „Pridať všetky tri“). */
export function volby05(podlahy: readonly (readonly [string, string[]])[], doplnky = false): AkciaVolieb {
  return (k, { noveId }) => ({
    ...k,
    dlazdice: {
      podlaha: { zapnuta: true, vyskyty: podlahy.map(([v, kody]) => podlaha(noveId(), v, kody)) },
      ...(doplnky ? { podlozka: { zapnuta: true, vyskyty: [doplnok(noveId())] }, sokel: { zapnuta: true, vyskyty: [doplnok(noveId())] }, prechod: { zapnuta: true, vyskyty: [doplnok(noveId())] } } : {}),
    },
  })
}

/** Stavba – práca: plávajúca podlaha ako klik (predvolené miestnosti – bez mokrých, kuchyne a vonkajších). */
export const pokladka01: AkciaVolieb = (k, { definicia, rozpocet, noveId }) =>
  zapniDlazdicu({ definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }, k, 'plavajuca').konfig

/** Iný byt (skript zo zákazky so 7 miestnosťami pustený tu): izba, kuchyňa, kúpeľňa, chodba, pracovňa – kódy m1 – m5. */
export const INY_BYT_05: readonly MiestnostE2e[] = [
  { nazov: 'Izba', dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { nazov: 'Kuchyňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { nazov: 'Kúpeľňa', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { nazov: 'Chodba', dlzka: '3', sirka: '1', vyska: null, dvere: 3, okna: 0, znacky: [] },
  { nazov: 'Pracovňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

export type Stav05 = {
  zapnuty: boolean
  /** karty podláh: [voľba, miestnosti, rezerva] v poradí výskytov */
  podlahy: [string, string[], string][]
  /** zapnuté dlaždice 05 */
  dlazdice: string[]
  /** predmety generovaných riadkov 05 */
  riadky: string[]
  /** predaj 05 bez DPH z enginu */
  predaj: string
  rozpocet: Rozpocet
}

/** Stav 05 v poslednej verzii zákazky. */
export async function stav05(zakazkaId: string): Promise<Stav05> {
  const r = await rozpocetZakazky(zakazkaId)
  const m = r.moduly.find((x) => x.kod === KOD_05)
  const dlazdice = m?.konfig?.dlazdice ?? {}
  return {
    zapnuty: m?.zapnuty ?? false,
    podlahy: (dlazdice.podlaha?.zapnuta ? dlazdice.podlaha.vyskyty : []).map((v) => [String(v.parametre.vyrobok), [...v.miestnosti], String(v.parametre.rezerva)]),
    dlazdice: Object.entries(dlazdice)
      .filter(([, s]) => s.zapnuta)
      .map(([id]) => id)
      .sort(),
    riadky: (m?.polozky ?? []).filter((p) => p.konfigKluc !== null).map((p) => p.predmet),
    predaj: vypocitajZakazku(r).moduly[KOD_05]?.predaj.zaokruhlene ?? '0.00',
    rozpocet: r,
  }
}
