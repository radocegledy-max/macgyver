/**
 * Slučka nástrojov (manuálna, so streamovaním): požiadavka → text a volania nástrojov → výsledky nástrojov → …
 * až po koncovú odpoveď alebo horný počet krokov. Každá odpoveď API sa zapíše do `ai_spotreba`.
 *
 * Prompt caching (docs: build-with-claude/prompt-caching): poradie vykreslenia je tools → system → messages.
 * - bod cache 1: koniec statického systémového promptu (cachuje definície nástrojov + prompt),
 * - bod cache 2: koniec bloku katalógu (mení sa iba so zmenou katalógu),
 * - automatický bod (top-level `cache_control`) na konci rozhovoru – ďalší krok slučky číta celý predchádzajúci.
 * Nástroje aj prompt sú nemenné (žiadny dátum ani id) a v pevnom poradí. Úspech sa meria v `usage`
 * (`cache_read_input_tokens`, `cache_creation_input_tokens`) – ukladá sa do `ai_spotreba`.
 *
 * Súkromie: systémový prompt a každá správa používateľa (aj výsledky nástrojov) prejdú `maskujPoziadavku`.
 * Odmietnutie (`stop_reason: refusal`) sa nevykoná – vráti sa pokojná hláška. Pre Sonnet / Opus 5.5 je zapnutý
 * serverový záložný model (`fallbacks: "default"`, beta server-side-fallback-2026-07-01).
 *
 * Text pre používateľa (bez štruktúrovaného výstupu) prejde poistkou `ocista.ts` – stream po celých vetách aj koncová
 * odpoveď: bez názvov nástrojov a interných kódov. Štruktúrovaný výstup (JSON) očistí volajúci po poliach.
 */
import { z } from '@/lib/zod'
import type {
  BetaContentBlock,
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  BetaMessageStreamParams,
  BetaTextBlockParam,
  BetaTool,
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages'

import { cislo, d } from '@/lib/kalkulacia/desatinne'

import type { KontextBehu } from './beh'
import { HLASKY } from './hlasky'
import type { TransportModelu } from './klient'
import { jePrechodnaChyba, popisChyby } from './klient'
import type { Ucel } from './konfiguracia'
import { BEH, MODELY, POCET_OPAKOVANI, ZAKLAD_CAKANIA_MS } from './konfiguracia'
import { maskujPoziadavku } from './kontext'
import { nakladVolania, tokenyZUsage, type Tokeny } from './naklad'
import { ChybaNastroja, type NastrojAi } from './nastroje'
import { ocistiText, ocistovacPrudu } from './ocista'
import type { BezAi } from './typy'

/** Záznam spotreby jedného volania (stĺpce `ai_spotreba`). */
export type ZaznamSpotreby = {
  model: string
  ucel: Ucel
  tokeny: Tokeny
  nakladUsd: string
}

export type UdalostSlucky = { typ: 'stav'; text: string } | { typ: 'text'; text: string } | { typ: 'nastroj'; nazov: string; popis: string }

export type VstupSlucky = {
  transport: TransportModelu
  model: string
  ucel: Ucel
  /** statický systémový prompt (cachovaný) */
  system: string
  /** voliteľný druhý blok systému (katalóg) – cachovaný zvlášť */
  katalog?: string | null
  /**
   * voliteľný tretí blok systému – definície dynamických konfigurátorov (`textKonfiguratorovPrac`, kolo k11); mení sa
   * iba so zmenou definície v Správe, preto je za katalógom a cachuje sa zvlášť
   */
  konfiguratory?: string | null
  /** interné id dynamických konfigurátorov → názov pre rozpočtára (poistka textu `ocista.ts`) */
  kody?: ReadonlyMap<string, string>
  /** nástroje (null = bez nástrojov) */
  nastroje: readonly NastrojAi[] | null
  /** prvá správa používateľa (pokyny úlohy + kontext + príkaz); smie obsahovať PDF dokument */
  sprava: string | BetaContentBlockParam[]
  kontext: KontextBehu | null
  /** citlivé reťazce zákazky na maskovanie */
  citlive: readonly string[]
  /** JSON schéma koncovej odpovede (štruktúrovaný výstup) */
  format?: Record<string, unknown> | null
  /** kontrola limitov pred každou požiadavkou; vráti dôvod, prečo nepokračovať */
  skontrolujLimit: () => Promise<BezAi | null>
  zapisSpotrebu: (z: ZaznamSpotreby) => Promise<number | null>
  udalost?: (u: UdalostSlucky) => void
  signal?: AbortSignal
  /** testy: čakanie pred opakovaním */
  cakaj?: (ms: number) => Promise<void>
  /** prepíše BEH[ucel] (testy, evaluácie) */
  maxKrokov?: number
}

export type VysledokSlucky =
  | {
      stav: 'ok' | 'max_krokov' | 'max_tokenov'
      /** text koncovej odpovede (pri `format` JSON) */
      text: string
      krokov: number
      spotrebaIds: number[]
      tokeny: Tokeny
      nakladUsd: string
    }
  | { stav: 'odmietnute'; sprava: string; spotrebaIds: number[] }
  | (BezAi & { spotrebaIds: number[]; ciastocne: boolean })

// ---------------------------------------------------------------------------------------------------------------

const pamatSchem = new WeakMap<object, Record<string, unknown>>()

/** JSON schéma vstupu nástroja zo Zod (bez `$schema`). */
export function schemaNastroja(n: NastrojAi): Record<string, unknown> {
  let s = pamatSchem.get(n.schema)
  if (!s) {
    const { $schema: _, ...zvysok } = z.toJSONSchema(n.schema, { io: 'input' }) as Record<string, unknown>
    void _
    s = zvysok
    pamatSchem.set(n.schema, s)
  }
  return s
}

/** Definície nástrojov pre API (pevné poradie, deterministický JSON). */
export function definicieNastrojov(nastroje: readonly NastrojAi[]): BetaTool[] {
  return nastroje.map((n) => ({ name: n.nazov, description: n.popis, input_schema: schemaNastroja(n) as BetaTool['input_schema'] }))
}

/**
 * Systémové bloky s bodmi cache: prompt, katalóg a (v dynamickom konfigurátore) definície prác – spolu s automatickým
 * bodom rozhovoru najviac 4 body cache, ako API dovoľuje.
 */
export function systemoveBloky(system: string, katalog: string | null | undefined, konfiguratory?: string | null): BetaTextBlockParam[] {
  const bloky: BetaTextBlockParam[] = [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }]
  if (katalog) bloky.push({ type: 'text', text: katalog, cache_control: { type: 'ephemeral' } })
  if (konfiguratory) bloky.push({ type: 'text', text: konfiguratory, cache_control: { type: 'ephemeral' } })
  return bloky
}

function textOdpovede(content: readonly BetaContentBlock[]): string {
  return content
    .filter((b): b is Extract<BetaContentBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim()
}

const MAX_VYSLEDKU = 24_000

function vysledokNaText(x: unknown): string {
  const t = JSON.stringify(x ?? null)
  return t.length > MAX_VYSLEDKU ? `${t.slice(0, MAX_VYSLEDKU)}… (skrátené)` : t
}

function sucetTokenov(a: Tokeny, b: Tokeny): Tokeny {
  return {
    vstup: a.vstup + b.vstup,
    vystup: a.vystup + b.vystup,
    cacheCitanie: a.cacheCitanie + b.cacheCitanie,
    cacheZapis: a.cacheZapis + b.cacheZapis,
    cacheZapis1h: a.cacheZapis1h + b.cacheZapis1h,
  }
}

const NULOVE: Tokeny = { vstup: 0, vystup: 0, cacheCitanie: 0, cacheZapis: 0, cacheZapis1h: 0 }

async function spustiNastroje(
  bloky: BetaToolUseBlock[],
  nastroje: readonly NastrojAi[],
  kontext: KontextBehu | null,
  udalost: VstupSlucky['udalost'],
): Promise<BetaToolResultBlockParam[]> {
  const vysledky: BetaToolResultBlockParam[] = []
  for (const b of bloky) {
    const n = nastroje.find((x) => x.nazov === b.name)
    if (!n || !kontext) {
      vysledky.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: `Nástroj „${b.name}“ neexistuje.` })
      continue
    }
    udalost?.({ typ: 'nastroj', nazov: n.nazov, popis: n.stav })
    const vstup = n.schema.safeParse(b.input)
    if (!vstup.success) {
      const chyby = vstup.error.issues.map((i) => `${i.path.join('.') || 'vstup'}: ${i.message}`).join('; ')
      vysledky.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: `Neplatný vstup nástroja: ${chyby}` })
      continue
    }
    try {
      vysledky.push({ type: 'tool_result', tool_use_id: b.id, content: vysledokNaText(await n.spusti(vstup.data, kontext)) })
    } catch (e) {
      if (e instanceof ChybaNastroja) {
        vysledky.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: e.message })
      } else {
        console.error(`AI nástroj ${n.nazov}: neočakávaná chyba ${e instanceof Error ? e.name : ''}.`)
        vysledky.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'Nástroj zlyhal – pokračuj bez neho.' })
      }
    }
  }
  return vysledky
}

const predvoleneCakanie = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Spustí slučku. Nikdy nevyhodí výnimku kvôli API (výpadok → `nedostupne`); výnimku prepustí iba pri zrušení
 * požiadavky (`signal`).
 */
export async function spustiSlucku(v: VstupSlucky): Promise<VysledokSlucky> {
  const beh = BEH[v.ucel]
  const maxKrokov = v.maxKrokov ?? beh.maxKrokov
  const nastroje = v.nastroje ?? []
  const tools = nastroje.length > 0 ? definicieNastrojov(nastroje) : undefined
  const system = maskujPoziadavku(systemoveBloky(v.system, v.katalog, v.konfiguratory), v.citlive)
  const messages: BetaMessageParam[] = [maskujPoziadavku({ role: 'user', content: v.sprava } as BetaMessageParam, v.citlive)]
  const model = MODELY[v.model]
  const cakaj = v.cakaj ?? predvoleneCakanie
  const spotrebaIds: number[] = []
  let tokeny = NULOVE
  let naklad = '0'

  for (let krok = 0; krok < maxKrokov; krok++) {
    const limit = await v.skontrolujLimit()
    if (limit) return { ...limit, spotrebaIds, ciastocne: krok > 0 }

    const poslednyKrok = krok === maxKrokov - 1
    const params: BetaMessageStreamParams = {
      model: v.model,
      max_tokens: beh.maxTokenov,
      system,
      messages,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: beh.usilie, ...(v.format ? { format: { type: 'json_schema', schema: v.format } } : {}) },
      ...(tools ? { tools, ...(poslednyKrok && krok > 0 ? { tool_choice: { type: 'none' } as const } : {}) } : {}),
      ...(model?.zaloznyModel ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    }

    let sprava: BetaMessage | null = null
    for (let pokus = 0; ; pokus++) {
      let vypisane = false
      const ocista = ocistovacPrudu(v.kody)
      const posliText = (text: string) => {
        if (text !== '' && !v.format) v.udalost?.({ typ: 'text', text })
      }
      try {
        const prud = v.transport.spusti(params, { signal: v.signal, ucel: v.ucel })
        for await (const e of prud) {
          if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
            vypisane = true
            posliText(ocista.pridaj(e.delta.text))
          }
        }
        posliText(ocista.dokonci())
        sprava = await prud.finalMessage()
        break
      } catch (e) {
        if (v.signal?.aborted) throw e
        if (!vypisane && jePrechodnaChyba(e) && pokus < POCET_OPAKOVANI) {
          await cakaj(ZAKLAD_CAKANIA_MS * 2 ** pokus + Math.floor(Math.random() * ZAKLAD_CAKANIA_MS))
          continue
        }
        console.error(`AI (${v.ucel}): požiadavka zlyhala – ${popisChyby(e)}.`)
        return { stav: 'nedostupne', sprava: HLASKY.nedostupne, spotrebaIds, ciastocne: krok > 0 }
      }
    }

    const t = tokenyZUsage(sprava.usage)
    const nakladKroku = nakladVolania(sprava.usage, v.model)
    tokeny = sucetTokenov(tokeny, t)
    naklad = cislo(d(naklad).plus(nakladKroku))
    const id = await v.zapisSpotrebu({ model: sprava.model ?? v.model, ucel: v.ucel, tokeny: t, nakladUsd: nakladKroku }).catch(() => null)
    if (id !== null) spotrebaIds.push(id)

    if (sprava.stop_reason === 'refusal') return { stav: 'odmietnute', sprava: HLASKY.odmietnute, spotrebaIds }

    const pouzitia = sprava.content.filter((b): b is BetaToolUseBlock => b.type === 'tool_use')
    if (sprava.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: sprava.content })
      continue
    }
    if (sprava.stop_reason === 'tool_use' && pouzitia.length > 0) {
      messages.push({ role: 'assistant', content: sprava.content })
      const vysledky = await spustiNastroje(pouzitia, nastroje, v.kontext, v.udalost)
      messages.push(maskujPoziadavku({ role: 'user', content: vysledky } as BetaMessageParam, v.citlive))
      continue
    }
    return {
      stav: sprava.stop_reason === 'max_tokens' ? 'max_tokenov' : 'ok',
      text: v.format ? textOdpovede(sprava.content) : ocistiText(textOdpovede(sprava.content), v.kody),
      krokov: krok + 1,
      spotrebaIds,
      tokeny,
      nakladUsd: naklad,
    }
  }
  return { stav: 'max_krokov', text: '', krokov: maxKrokov, spotrebaIds, tokeny, nakladUsd: naklad }
}
