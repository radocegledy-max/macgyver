/**
 * Spoločný kontext požiadavky AI (iba server) a príprava behu slučky: dostupnosť, transport, model, katalóg
 * do cachovaného bloku, maskovanie, limity a záznam spotreby. Funkcie poradcu, sprievodcu a generovania dostanú
 * `KontextPoziadavky` – zostaví ho `akcie.ts` z prihláseného používateľa a aktívnej zákazky, testy priamo.
 */
import type { Databaza } from '@/lib/db/klient'
import type { MinimalnaPrirazka, Rozpocet } from '@/lib/kalkulacia'

import { dnesVBratislave, sPamatou, type DataAi } from './beh'
import { dataZDatabazy, textKatalogu } from './data'
import { ziskajTransport, type TransportModelu } from './klient'
import { modelZProstredia, type Ucel } from './konfiguracia'
import { citliveRetazce, type CitliveUdaje } from './kontext'
import { dostupnostAi, priradNavrhSpotrebe, skontrolujLimit, zapisSpotrebu } from './prevadzka'
import type { UdalostSlucky, VstupSlucky } from './slucka'
import { SYSTEMOVY_PROMPT } from './prompty'
import type { BezAi } from './typy'

export type KontextPoziadavky = {
  db: Databaza
  pouzivatelId: string
  /** null = mimo zákazky (sprievodca) */
  zakazkaId: string | null
  verziaId: string | null
  rozpocet: Rozpocet | null
  citlive: CitliveUdaje
  minimalnaPrirazka: MinimalnaPrirazka
  /**
   * firma zákazky je platiteľ DPH (kolo k10; `AktivnyRozpocet.platitelDph`); vynechané = áno. Neplatiteľ: kontext pre
   * model povie, že sumy sú konečné, a texty pre klienta nepíšu „s DPH / bez DPH“.
   */
  platitelDph?: boolean
  /** testy podstrčia vlastné dáta, dátum a id */
  data?: DataAi
  dnes?: string
  noveId?: () => string
  udalost?: (u: UdalostSlucky) => void
  signal?: AbortSignal
  /** testy: čakanie pred opakovaním po prechodnej chybe */
  cakaj?: (ms: number) => Promise<void>
}

export function dataPoziadavky(k: KontextPoziadavky): DataAi {
  return sPamatou(k.data ?? dataZDatabazy(k.db, k.zakazkaId))
}

export function dnesPoziadavky(k: KontextPoziadavky): string {
  return k.dnes ?? dnesVBratislave()
}

export type PripravenyBeh = Pick<
  VstupSlucky,
  'transport' | 'model' | 'system' | 'katalog' | 'citlive' | 'skontrolujLimit' | 'zapisSpotrebu' | 'udalost' | 'signal' | 'cakaj'
> & { transport: TransportModelu; ucel: Ucel; priradNavrh: (ids: number[], navrhId: string) => Promise<void> }

/** Overí dostupnosť AI a pripraví spoločné vstupy slučky; BezAi = AI nebeží (pokojná hláška). */
export async function pripravBeh(k: KontextPoziadavky, ucel: Ucel, data: DataAi, sKatalogom = true): Promise<PripravenyBeh | BezAi> {
  const dovod = await dostupnostAi(k.db, k.pouzivatelId, k.zakazkaId)
  if (dovod) return dovod
  const transport = ziskajTransport()
  if (!transport) return { stav: 'nedostupne', sprava: 'AI asistent nie je nastavený.' }
  const katalog = sKatalogom ? textKatalogu(await data.katalog()) : null
  return {
    transport,
    ucel,
    model: modelZProstredia(),
    system: SYSTEMOVY_PROMPT,
    katalog,
    citlive: citliveRetazce(k.citlive),
    skontrolujLimit: () => skontrolujLimit(k.db, k.pouzivatelId),
    zapisSpotrebu: (z) => zapisSpotrebu(k.db, { pouzivatelId: k.pouzivatelId, zakazkaId: k.zakazkaId }, z),
    priradNavrh: (ids, navrhId) => priradNavrhSpotrebe(k.db, ids, navrhId),
    udalost: k.udalost,
    signal: k.signal,
    cakaj: k.cakaj,
  }
}

export function jeBezAi(x: unknown): x is BezAi {
  const s = (x as { stav?: unknown } | null)?.stav
  return s === 'nedostupne' || s === 'vypnute' || s === 'limit'
}
