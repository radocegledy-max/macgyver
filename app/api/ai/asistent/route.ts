import { HLASKY } from '@/lib/ai/hlasky'
import { cakajuceNavrhyDb } from '@/lib/ai/navrhy'
import { kontrolaModulu, skontrolujSuvislosti } from '@/lib/ai/poradca'
import { kontextAktivnejZakazky } from '@/lib/ai/poziadavka'
import { stavAiPre } from '@/lib/ai/prevadzka'
import { chybaJson } from '@/lib/ai/stream'
import type { NavrhAi, StavAi, VysledokKontrolyModulu, VysledokSuvislosti } from '@/lib/ai/typy'

/** Odpoveď automatickej kontroly asistenta (`POST /api/ai/asistent`). */
export type OdpovedKontrolyAsistenta = {
  stavAi: StavAi | null
  /** čakajúce návrhy modulu (iba pri `cakajuce: true`) */
  cakajuce: NavrhAi[] | null
  kontrola: VysledokKontrolyModulu
  /** návrhy „Pridať položku“ (iba pri `suvislosti` a práve meniť) */
  suvislosti: VysledokSuvislosti | null
}

/**
 * POST /api/ai/asistent – automatická kontrola modulu pre panel „Asistent a kontrola“ jednou požiadavkou, bez AI:
 * stav AI, čakajúce návrhy (po otvorení Stavby), kontrola modulu (`kontrolaModulu` – ceny mimo rozsahu katalógu
 * a histórie) a návrhy „Pridať položku“ (`skontrolujSuvislosti`, zapíše čakajúce AI návrhy – iba s právom meniť).
 * Telo: `{ "modul": "stavba-praca", "cakajuce": true, "suvislosti": true }`; `suvislosti` môže byť aj zoznam kódov
 * pravidiel – návrh sa pripraví iba pre ne (kolo k12: pravidlo s „Pridať prácu“ v dynamickom konfigurátore ho nemá).
 *
 * Route handler, nie server actions: tie klient posiela po jednej, takže kontrola na pozadí (čítanie katalógu
 * a histórie zákaziek) by zdržala ukladanie zmien (`ulozDavku`).
 */
export async function POST(poziadavka: Request): Promise<Response> {
  let telo: { modul?: unknown; cakajuce?: unknown; suvislosti?: unknown }
  try {
    telo = (await poziadavka.json()) as typeof telo
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť JSON.')
  }
  const modul = typeof telo.modul === 'string' && /^[a-z0-9-]{1,80}$/.test(telo.modul) ? telo.modul : null
  if (!modul) return chybaJson(422, HLASKY.modulNeexistuje)
  const p = await kontextAktivnejZakazky({ zapis: false })
  if (!p.ok) return chybaJson(p.http, p.sprava)
  if (!p.aktivny.rozpocet.moduly.some((m) => m.kod === modul)) return chybaJson(404, HLASKY.modulNeexistuje)

  try {
    const [stavAi, cakajuce, kontrola] = await Promise.all([
      stavAiPre(p.k.db, p.pouzivatel.id, p.aktivny.zakazka.id),
      telo.cakajuce === true && p.k.verziaId && p.k.rozpocet ? cakajuceNavrhyDb(p.k.db, p.k.verziaId, p.k.rozpocet, modul) : Promise.resolve(null),
      kontrolaModulu(p.k, modul),
    ])
    // návrhy „Pridať položku“ sa ukladajú ako čakajúce AI návrhy – iba s právom meniť túto (poslednú, neodoslanú) verziu
    const pravidla = Array.isArray(telo.suvislosti)
      ? telo.suvislosti.filter((x): x is string => typeof x === 'string' && /^[a-z0-9-]{1,80}$/.test(x)).slice(0, 50)
      : null
    const chce = telo.suvislosti === true || (pravidla !== null && pravidla.length > 0)
    const suvislosti = chce && p.aktivny.smieUpravovat ? await skontrolujSuvislosti(p.k, modul, pravidla ? { pravidla } : {}) : null
    const odpoved: OdpovedKontrolyAsistenta = { stavAi, cakajuce, kontrola, suvislosti }
    return Response.json(odpoved, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error(`AI asistent (kontrola): ${e instanceof Error ? e.name : 'chyba'}.`)
    return chybaJson(500, HLASKY.chyba)
  }
}
