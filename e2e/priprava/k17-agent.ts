import type { KonfigModulu, Vyskyt } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { obsahDefinicie, pridajZoStartu } from '../../lib/kalkulacia/konfigurator/index.ts'
import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import type { AkciaVolieb } from './k7'
import { rozpocetZakazky } from './plan.ts'

/**
 * Príprava E2E kola k17 / B-ag – agent, skripty a súvislosti pri konfigurátoroch 06 – 18 (`e2e/k17-agent.spec.ts`).
 * Zákazky zakladá `zalozZakazkuSMiestnostami` (k7), voľby `nastavVolbyModulu` (k7 – rýchly štart alebo funkcia).
 */

export const KOD_07 = 'okna'
export const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
export const KOD_18 = 'rezijne-naklady'

/** Výskyt kusovej dlaždice s počtom (činnosť réžie v hodinách). */
const kusovy = (id: string, kusy: string): Vyskyt => ({ id, parametre: {}, miestnosti: [], vlastne: null, kusy, rozmer: null, sucasti: {} })

/** Réžia s činnosťami `[id dlaždice, hodiny]` (iba ony, zapnuté). */
export function rezia(cinnosti: readonly (readonly [string, string])[]): AkciaVolieb {
  return (k, { noveId }) => ({ ...k, dlazdice: Object.fromEntries(cinnosti.map(([id, h]) => [id, { zapnuta: true, vyskyty: [kusovy(noveId(), h)] }])) })
}

/** Štart „Podľa zákazky“ ako klik (obsah ostatných konfigurátorov zákazky – väzby dlaždíc). */
export const reziaPodlaZakazky: AkciaVolieb = (k, { definicia, rozpocet, noveId }) => {
  const start = definicia.rychleStarty.find((s) => s.podlaZakazky === true)
  if (!start) throw new Error('Definícia nemá štart „Podľa zákazky“.')
  return pridajZoStartu(definicia, start, k, rozpocet.miestnosti, rozpocet.vypocetMiestnosti, noveId, undefined, undefined, obsahDefinicie(rozpocet, definicia)).konfig
}

export type StavModulu = { zapnuty: boolean; dlazdice: string[]; kusy: Record<string, string | null>; predaj: string; konfig: KonfigModulu | null }

/** Stav modulu v poslednej verzii zákazky: zapnuté dlaždice, kusy prvého výskytu, predaj z enginu. */
export async function stavModulu(zakazkaId: string, kod: string): Promise<StavModulu> {
  const r = await rozpocetZakazky(zakazkaId)
  const m = r.moduly.find((x) => x.kod === kod)
  const dlazdice = Object.entries(m?.konfig?.dlazdice ?? {}).filter(([, s]) => s.zapnuta && s.vyskyty.length > 0)
  return {
    zapnuty: m?.zapnuty ?? false,
    dlazdice: dlazdice.map(([id]) => id).sort(),
    kusy: Object.fromEntries(dlazdice.map(([id, s]) => [id, s.vyskyty[0]?.kusy ?? null])),
    predaj: vypocitajZakazku(r).moduly[kod]?.predaj.zaokruhlene ?? '0.00',
    konfig: m?.konfig ?? null,
  }
}
