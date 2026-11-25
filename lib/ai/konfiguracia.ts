/**
 * Konfigurácia AI vrstvy na jednom mieste: modely a ich cenník, úsilie (effort) podľa účelu, limity behu,
 * časové limity a veľkosť PDF. Bez závislosti na serveri (cenník a limity sa dajú použiť aj v testoch a skriptoch).
 *
 * Cenník je z platform.claude.com/docs/en/about-claude/pricing (overené 11. 11. 2026), v USD za milión tokenov.
 * Náklad každého volania sa počíta z neho (`naklad.ts`) a ukladá do `ai_spotreba.naklad_usd`.
 */
import { MAX_SUBOR_B } from '@/lib/subory'

/** Model, ktorý sa použije, ak `ANTHROPIC_MODEL` nie je nastavený (pôvodné zadanie bod 2). */
export const PREDVOLENY_MODEL = 'claude-sonnet-5-5'

/** Cena v USD za 1 milión tokenov. */
export type CennikModelu = {
  vstup: string
  vystup: string
  /** zápis do cache s TTL 5 minút */
  cacheZapis5m: string
  /** zápis do cache s TTL 1 hodina */
  cacheZapis1h: string
  /** čítanie z cache (cache hit) */
  cacheCitanie: string
}

export type Model = {
  id: string
  nazov: string
  /** pásma cien podľa dĺžky promptu (Haiku 5.5 má iné ceny nad 100 000 tokenov); prvé vyhovujúce pásmo platí */
  pasma: { doTokenov: number | null; cennik: CennikModelu }[]
  /** podporuje serverový záložný model pri odmietnutí (`fallbacks: "default"`, beta server-side-fallback-2026-07-01) */
  zaloznyModel: boolean
}

export const MODELY: Readonly<Record<string, Model>> = {
  'claude-sonnet-5-5': {
    id: 'claude-sonnet-5-5',
    nazov: 'Claude Sonnet 5.5',
    pasma: [{ doTokenov: null, cennik: { vstup: '2', vystup: '10', cacheZapis5m: '2.5', cacheZapis1h: '4', cacheCitanie: '0.1' } }],
    zaloznyModel: true,
  },
  'claude-opus-5-5': {
    id: 'claude-opus-5-5',
    nazov: 'Claude Opus 5.5',
    pasma: [{ doTokenov: null, cennik: { vstup: '4', vystup: '20', cacheZapis5m: '5', cacheZapis1h: '8', cacheCitanie: '0.2' } }],
    zaloznyModel: true,
  },
  'claude-haiku-5-5': {
    id: 'claude-haiku-5-5',
    nazov: 'Claude Haiku 5.5',
    pasma: [
      { doTokenov: 100_000, cennik: { vstup: '0.1', vystup: '0.5', cacheZapis5m: '0.125', cacheZapis1h: '0.2', cacheCitanie: '0.01' } },
      { doTokenov: null, cennik: { vstup: '0.5', vystup: '2.5', cacheZapis5m: '0.625', cacheZapis1h: '1', cacheCitanie: '0.05' } },
    ],
    zaloznyModel: false,
  },
  // záložný model Sonnetu 5.5 pri odmietnutí (fallbacks: "default" smeruje kategórie cyber a frontier_llm sem)
  'claude-sonnet-5': {
    id: 'claude-sonnet-5',
    nazov: 'Claude Sonnet 5',
    pasma: [{ doTokenov: null, cennik: { vstup: '2', vystup: '10', cacheZapis5m: '2.5', cacheZapis1h: '4', cacheCitanie: '0.2' } }],
    zaloznyModel: false,
  },
  'claude-opus-5': {
    id: 'claude-opus-5',
    nazov: 'Claude Opus 5',
    pasma: [{ doTokenov: null, cennik: { vstup: '5', vystup: '25', cacheZapis5m: '6.25', cacheZapis1h: '10', cacheCitanie: '0.5' } }],
    zaloznyModel: false,
  },
  'claude-opus-4-8': {
    id: 'claude-opus-4-8',
    nazov: 'Claude Opus 4.8',
    pasma: [{ doTokenov: null, cennik: { vstup: '5', vystup: '25', cacheZapis5m: '6.25', cacheZapis1h: '10', cacheCitanie: '0.5' } }],
    zaloznyModel: false,
  },
}

/** Neznámy model (napr. nový záložný) sa počíta najdrahším známym cenníkom, aby limit nákladov nepodcenil spotrebu. */
export const CENNIK_NEZNAMEHO: CennikModelu = { vstup: '5', vystup: '25', cacheZapis5m: '6.25', cacheZapis1h: '10', cacheCitanie: '0.5' }

/** Účel volania (stĺpec `ai_spotreba.ucel`). */
export type Ucel =
  | 'poradca'
  /** agent mimo konfigurátora (kolo k10) – voľný príkaz v zákazke, keď ho nevyriešil skript ani pravidlo */
  | 'agent'
  | 'navrh_ceny'
  | 'suvislosti'
  | 'sprievodca'
  | 'text_ponuky'
  | 'poznamky'
  | 'email'
  | 'zhrnutie_zmien'
  | 'import_ponuky'
  | 'evaluacia'
  | 'overenie'

export type Usilie = 'low' | 'medium' | 'high'

/** Nastavenie behu podľa účelu: úsilie modelu, najviac tokenov odpovede a najviac krokov slučky nástrojov. */
export const BEH: Readonly<Record<Ucel, { usilie: Usilie; maxTokenov: number; maxKrokov: number }>> = {
  poradca: { usilie: 'low', maxTokenov: 8_000, maxKrokov: 6 },
  agent: { usilie: 'low', maxTokenov: 8_000, maxKrokov: 6 },
  navrh_ceny: { usilie: 'low', maxTokenov: 8_000, maxKrokov: 6 },
  suvislosti: { usilie: 'low', maxTokenov: 4_000, maxKrokov: 4 },
  sprievodca: { usilie: 'medium', maxTokenov: 16_000, maxKrokov: 8 },
  text_ponuky: { usilie: 'low', maxTokenov: 4_000, maxKrokov: 3 },
  poznamky: { usilie: 'low', maxTokenov: 4_000, maxKrokov: 3 },
  email: { usilie: 'low', maxTokenov: 4_000, maxKrokov: 3 },
  zhrnutie_zmien: { usilie: 'low', maxTokenov: 4_000, maxKrokov: 2 },
  import_ponuky: { usilie: 'medium', maxTokenov: 32_000, maxKrokov: 1 },
  evaluacia: { usilie: 'medium', maxTokenov: 16_000, maxKrokov: 8 },
  overenie: { usilie: 'low', maxTokenov: 200, maxKrokov: 1 },
}

/** Časový limit jednej požiadavky na Claude API (ms) a počet opakovaní pri prechodnej chybe. */
export const CASOVY_LIMIT_MS = 120_000
export const POCET_OPAKOVANI = 2
/** Základ exponenciálneho čakania pred opakovaním (ms): 500, 1000, 2000 … + náhodná zložka. */
export const ZAKLAD_CAKANIA_MS = 500

/**
 * Najväčší PDF (výkres v sprievodcovi, ponuka dodávateľa): 10 MB ako ostatné importy (lib/subory.ts). Proxy Next.js
 * (proxy.ts) bufferuje telo s rezervou na multipart (`proxyClientMaxBodySize` v next.config.ts); v base64 je to
 * ≈ 14 MB, pod limitom požiadavky Claude API (32 MB).
 */
export const MAX_PDF_BAJTOV = MAX_SUBOR_B
/** Najviac položiek importovaných z jednej ponuky dodávateľa. */
export const MAX_POLOZIEK_IMPORTU = 300

/** História cien zákaziek: obdobie a najmenší počet zákaziek pre priemer. */
export const OBDOBIE_HISTORIE_MESIACOV = 12

/** Tolerancia „ceny mimo rozsahu“ katalógu a histórie (podiel): 0.1 = o viac než 10 % mimo [min, max]. */
export const TOLERANCIA_ROZSAHU = '0.1'

/** Model z prostredia (`ANTHROPIC_MODEL`), inak predvolený. */
export function modelZProstredia(env: Record<string, string | undefined> = process.env): string {
  const m = env.ANTHROPIC_MODEL?.trim()
  return m ? m : PREDVOLENY_MODEL
}
