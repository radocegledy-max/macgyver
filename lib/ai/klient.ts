/**
 * Transport ku Claude API (iba server): oficiálne SDK `@anthropic-ai/sdk`, streamovanie (`beta.messages.stream`),
 * časový limit a opakovanie prechodných chýb (SDK opakuje začiatok požiadavky, `slucka.ts` celý krok, kým sa nič
 * nevypísalo).
 *
 * Výber transportu (`ziskajTransport`):
 * 1. podstrčený transport (`nastavTransport`, Vitest),
 * 2. `AI_MOCK_SUBOR` = cesta k JSON s nahranými odpoveďami (E2E – lib/ai/mock.ts),
 * 3. vo Vitest (NODE_ENV=test) **nikdy** skutočné API (aj keď .env kľúč má),
 * 4. `ANTHROPIC_API_KEY` → Claude API; bez kľúča `null` (AI nedostupná, aplikácia funguje ďalej).
 */
import Anthropic from '@anthropic-ai/sdk'
import type { BetaMessage, BetaMessageStreamParams, BetaRawMessageStreamEvent } from '@anthropic-ai/sdk/resources/beta/messages/messages'

import { CASOVY_LIMIT_MS, POCET_OPAKOVANI, type Ucel } from './konfiguracia'
import { mockZoSuboru } from './mock'

export type PrudModelu = AsyncIterable<BetaRawMessageStreamEvent> & { finalMessage(): Promise<BetaMessage> }

export type MoznostiVolania = { signal?: AbortSignal; ucel: Ucel }

export type TransportModelu = {
  /** „claude“ = skutočné API, „mock“ = nahrané odpovede */
  druh: 'claude' | 'mock'
  spusti(params: BetaMessageStreamParams, moznosti: MoznostiVolania): PrudModelu
}

const globalne = globalThis as typeof globalThis & {
  __rozpocetAiTransport?: TransportModelu | null
  __rozpocetAiKlient?: { kluc: string; klient: Anthropic }
}

/** Testy: podstrčí transport (null = späť na výber z prostredia). */
export function nastavTransport(t: TransportModelu | null | undefined): void {
  globalne.__rozpocetAiTransport = t ?? undefined
}

function claude(kluc: string): TransportModelu {
  if (globalne.__rozpocetAiKlient?.kluc !== kluc) {
    globalne.__rozpocetAiKlient = {
      kluc,
      klient: new Anthropic({ apiKey: kluc, timeout: CASOVY_LIMIT_MS, maxRetries: POCET_OPAKOVANI }),
    }
  }
  const klient = globalne.__rozpocetAiKlient.klient
  return {
    druh: 'claude',
    spusti: (params, { signal }) => klient.beta.messages.stream(params, { signal }),
  }
}

/** Transport podľa prostredia; null = AI nedostupná (chýba kľúč). */
export function ziskajTransport(env: Record<string, string | undefined> = process.env): TransportModelu | null {
  if (globalne.__rozpocetAiTransport !== undefined) return globalne.__rozpocetAiTransport
  const mock = env.AI_MOCK_SUBOR?.trim()
  if (mock) {
    try {
      return mockZoSuboru(mock)
    } catch {
      console.error('AI: súbor AI_MOCK_SUBOR sa nedá načítať – AI je nedostupná.')
      return null
    }
  }
  if (env.NODE_ENV === 'test' && env.AI_SKUTOCNE_VOLANIA !== '1') return null
  const kluc = env.ANTHROPIC_API_KEY?.trim()
  return kluc ? claude(kluc) : null
}

/**
 * Prechodná chyba (oplatí sa zopakovať): spojenie, časový limit, 408, 409, 429, 5xx a „overloaded“ počas streamu.
 * Chyby požiadavky (400, 401, 403, 404, 413) prechodné nie sú.
 */
export function jePrechodnaChyba(e: unknown): boolean {
  if (e instanceof Anthropic.APIConnectionError) return true
  if (e instanceof Anthropic.APIError) {
    const s = e.status
    if (s === undefined) {
      const typ = (e.error as { error?: { type?: string }; type?: string } | undefined)?.error?.type ?? (e.error as { type?: string } | undefined)?.type
      return typ === 'overloaded_error' || typ === 'api_error' || typ === undefined
    }
    return s === 408 || s === 409 || s === 429 || s >= 500
  }
  return (e as { prechodna?: boolean } | null)?.prechodna === true
}

/** Krátky popis chyby do logu (bez obsahu požiadavky – môže niesť údaje zákazky). */
export function popisChyby(e: unknown): string {
  if (e instanceof Anthropic.APIError) return `${e.constructor.name}${e.status ? ` ${e.status}` : ''}${e.requestID ? ` (${e.requestID})` : ''}`
  if (e instanceof Error) return e.name
  return 'neznáma chyba'
}
