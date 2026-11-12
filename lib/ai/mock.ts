/**
 * Náhradný transport bez Claude API: nahrané odpovede pre Vitest a E2E (žiadne skutočné volania).
 *
 * E2E: premenná prostredia `AI_MOCK_SUBOR=e2e/ai-mock.json` (cesta od koreňa repozitára). Súbor:
 *
 *   { "scenare": [
 *       { "ucel": "sprievodca", "obsahuje": "garzónka",          ← voliteľne: text (alebo zoznam textov – všetky),
 *                                                                  ktorý musí byť v prvej správe
 *         "kroky": [
 *           { "nastroje": [{ "nazov": "navrhni_moduly", "vstup": { … } }] },
 *           { "text": "{\"dovodVyberu\": \"…\", \"kroky\": [], \"otazky\": []}" }
 *         ] },
 *       { "ucel": "poradca", "kroky": [{ "chyba": "nedostupne" }] }   ← výpadok API
 *   ] }
 *
 * Krok sa vyberá podľa počtu odpovedí asistenta, ktoré už v rozhovore sú (bez stavu – rovnaký súbor zvládne
 * súbežné požiadavky). Prvý scenár, ktorému sedí `ucel` a `obsahuje`, vyhrá. Bez scenára → odpoveď „Mock nemá
 * scenár“ (end_turn), aby test zlyhal čitateľne, nie výnimkou.
 *
 * Id v nahranom vstupe nástroja (nie sú vopred známe – UUID z DB) sa dajú zapísať zástupne a mock ich doplní
 * z doterajšieho rozhovoru (kontext zákazky, výsledky nástrojov):
 *   „{{id:Osadenie interiérových dverí}}“ → id položky s týmto predmetom,
 *   „{{id:ZÁRUBŇA OBLÔŽKOVÁ#2}}“ → id druhej položky s týmto predmetom (rovnaké predmety v moduloch 2 – 18),
 *   „{{sekcia:Práce obkladačské}}“ → id sekcie s týmto názvom.
 * Scenár pre konkrétny konfigurátor: „obsahuje“ s textom z pokynu úlohy, napr. „(kód pre nástroje: dvere)“; pre
 * konfigurátor a príkaz naraz zoznam: ["(kód pre nástroje: stavba-praca)", "<prikaz>pridaj hydroizoláciu"]. Scenár
 * napísaný pre jeden konfigurátor (predmety, sekcie, texty) patrí zúžiť na jeho kód – v inom module by sa inak chytil
 * a navrhoval jeho položky; pre ostatné moduly je za ním neutrálny scenár toho istého účelu.
 */
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'

import type { BetaMessage, BetaMessageParam, BetaMessageStreamParams, BetaRawMessageStreamEvent } from '@anthropic-ai/sdk/resources/beta/messages/messages'

import type { TransportModelu, PrudModelu, MoznostiVolania } from './klient'

export type KrokMocku = {
  /** text odpovede (pri `nastroje` text pred volaním nástrojov) */
  text?: string
  nastroje?: { nazov: string; vstup: unknown }[]
  /** simulovaná chyba: „nedostupne“ = výpadok spojenia, „pretazene“ = 529 počas streamu, „odmietnutie“ = stop_reason refusal */
  chyba?: 'nedostupne' | 'pretazene' | 'odmietnutie'
  /** spotreba (predvolene 1 000 vstup / 200 výstup / 0 cache) */
  usage?: Partial<{ input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }>
}

export type ScenarMocku = { ucel?: string; obsahuje?: string | readonly string[]; kroky: KrokMocku[] }

export type ZaznamVolania = { params: BetaMessageStreamParams; ucel: string }

export type Mock = TransportModelu & {
  /** všetky požiadavky, ktoré mock dostal (testy kontrolujú obsah – súkromie, cache) */
  volania: ZaznamVolania[]
}

function textSpravy(m: BetaMessageParam | undefined): string {
  if (!m) return ''
  const obsah = m.content as unknown
  if (typeof obsah === 'string') return obsah
  if (!Array.isArray(obsah)) return ''
  return obsah.map((b: { type?: string; text?: string }) => (b.type === 'text' ? (b.text ?? '') : '')).join('\n')
}

/** Celý text požiadaviek používateľa (správy aj výsledky nástrojov) na doplnenie zástupných id. */
function textRozhovoru(params: BetaMessageStreamParams): string {
  return params.messages
    .filter((m) => m.role === 'user')
    .map((m) => JSON.stringify(m.content))
    .join('\n')
    .replace(/\\"/g, '"')
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Doplní „{{id:predmet}}“ a „{{sekcia:názov}}“ v hodnotách vstupu nástroja. Rovnaký predmet alebo názov sekcie
 * má v module viac položiek (Dvere: 3× „ZÁRUBŇA OBLÔŽKOVÁ“, 2× sekcia „Interiérové dvere“) – „{{id:predmet#2}}“ je
 * druhá **iná** položka s týmto predmetom v poradí rozhovoru (opakovanie tej istej v ďalších správach sa nepočíta).
 */
export function doplnZastupne(vstup: unknown, rozhovor: string): unknown {
  if (typeof vstup === 'string') {
    const m = /^\{\{(id|sekcia):(.+?)(?:#(\d+))?\}\}$/.exec(vstup)
    if (!m) return vstup
    const nazov = escapeRe(m[2] as string)
    const poradie = Number(m[3] ?? '1')
    const re =
      m[1] === 'id'
        ? new RegExp(`"id":"([^"]+)"(?:,"sekciaId":"[^"]+")?,"predmet":"${nazov}"`, 'g')
        : new RegExp(`"id":"([^"]+)","nazov":"${nazov}"`, 'g')
    const ids = [...new Set([...rozhovor.matchAll(re)].map((x) => x[1] as string))]
    return ids[poradie - 1] ?? vstup
  }
  if (Array.isArray(vstup)) return vstup.map((x) => doplnZastupne(x, rozhovor))
  if (vstup && typeof vstup === 'object') return Object.fromEntries(Object.entries(vstup).map(([k, v]) => [k, doplnZastupne(v, rozhovor)]))
  return vstup
}

class ChybaMocku extends Error {
  constructor(
    sprava: string,
    readonly prechodna: boolean,
  ) {
    super(sprava)
    this.name = 'ChybaMocku'
  }
}

function sprava(params: BetaMessageStreamParams, krok: KrokMocku, poradie: number): BetaMessage {
  const content: unknown[] = []
  if (krok.text !== undefined) content.push({ type: 'text', text: krok.text, citations: null })
  const rozhovor = (krok.nastroje?.length ?? 0) > 0 ? textRozhovoru(params) : ''
  for (const [i, n] of (krok.nastroje ?? []).entries()) {
    content.push({ type: 'tool_use', id: `toolu_mock_${poradie}_${i}`, name: n.nazov, input: doplnZastupne(n.vstup, rozhovor), caller: { type: 'direct' } })
  }
  const odmietnutie = krok.chyba === 'odmietnutie'
  return {
    id: `msg_mock_${poradie}`,
    type: 'message',
    role: 'assistant',
    model: params.model,
    content,
    stop_reason: odmietnutie ? 'refusal' : (krok.nastroje?.length ?? 0) > 0 ? 'tool_use' : 'end_turn',
    stop_sequence: null,
    stop_details: odmietnutie ? { type: 'refusal', category: null, explanation: null } : null,
    container: null,
    context_management: null,
    usage: {
      input_tokens: krok.usage?.input_tokens ?? 1000,
      output_tokens: krok.usage?.output_tokens ?? 200,
      cache_read_input_tokens: krok.usage?.cache_read_input_tokens ?? 0,
      cache_creation_input_tokens: krok.usage?.cache_creation_input_tokens ?? 0,
      cache_creation: null,
      inference_geo: null,
      server_tool_use: null,
      service_tier: 'standard',
      speed: 'standard',
      iterations: null,
      output_tokens_details: null,
      fallback_credit: null,
    },
  } as unknown as BetaMessage
}

/** Scenár pre požiadavku: prvý, ktorému sedí účel a ktorého všetky texty `obsahuje` sú v prvej správe. */
export function vyberScenar(scenare: readonly ScenarMocku[], ucel: string, prvaSprava: string): ScenarMocku | undefined {
  return scenare.find((s) => {
    if (s.ucel && s.ucel !== ucel) return false
    const texty = s.obsahuje === undefined ? [] : typeof s.obsahuje === 'string' ? [s.obsahuje] : s.obsahuje
    return texty.every((t) => prvaSprava.includes(t))
  })
}

/** Mock z pole scenárov (Vitest). */
export function vytvorMock(scenare: ScenarMocku[]): Mock {
  const volania: ZaznamVolania[] = []
  let poradie = 0
  const mock: Mock = {
    druh: 'mock',
    volania,
    spusti(params: BetaMessageStreamParams, { ucel }: MoznostiVolania): PrudModelu {
      volania.push({ params: structuredClone(params), ucel })
      const scenar = vyberScenar(scenare, ucel, textSpravy(params.messages[0]))
      const index = params.messages.filter((m) => m.role === 'assistant').length
      const krok: KrokMocku = scenar?.kroky[index] ?? scenar?.kroky.at(-1) ?? { text: 'Mock nemá scenár pre túto požiadavku.' }
      const cislo = ++poradie
      if (krok.chyba === 'nedostupne') {
        const chyba = new ChybaMocku('Mock: API je nedostupné.', true)
        return {
          [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(chyba) }),
          finalMessage: () => Promise.reject(chyba),
        }
      }
      const odpoved = sprava(params, krok, cislo)
      const udalosti: BetaRawMessageStreamEvent[] = [
        { type: 'message_start', message: { ...odpoved, content: [] } } as unknown as BetaRawMessageStreamEvent,
      ]
      if (krok.text !== undefined) {
        udalosti.push({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: null } } as unknown as BetaRawMessageStreamEvent)
        // text po kúskoch, ako ho posiela API
        for (const kus of krok.text.match(/[\s\S]{1,40}/g) ?? []) {
          udalosti.push({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: kus } } as unknown as BetaRawMessageStreamEvent)
        }
        udalosti.push({ type: 'content_block_stop', index: 0 } as unknown as BetaRawMessageStreamEvent)
      }
      udalosti.push({ type: 'message_stop' } as unknown as BetaRawMessageStreamEvent)
      const pretazene = krok.chyba === 'pretazene'
      return {
        async *[Symbol.asyncIterator]() {
          for (const u of udalosti) {
            if (pretazene && u.type === 'message_stop') throw new ChybaMocku('Mock: API je preťažené.', true)
            yield u
          }
        },
        finalMessage: async () => {
          if (pretazene) throw new ChybaMocku('Mock: API je preťažené.', true)
          return odpoved
        },
      }
    },
  }
  return mock
}

const nacitane = new Map<string, Mock>()

/**
 * Mock zo súboru (E2E, `AI_MOCK_SUBOR`); súbor sa načíta raz za proces. Relatívna cesta sa hľadá od pracovného
 * priečinka a od priečinka, z ktorého bol proces spustený (`PWD` – standalone server Next.js mení pracovný priečinok
 * na .next/standalone). Nenájdený alebo chybný súbor → výnimka.
 */
export function mockZoSuboru(cesta: string): Mock {
  const kandidati = isAbsolute(cesta)
    ? [cesta]
    : [resolve(/*turbopackIgnore: true*/ process.cwd(), cesta), ...(process.env.PWD ? [resolve(/*turbopackIgnore: true*/ process.env.PWD, cesta)] : [])]
  const plna = kandidati.find((k) => existsSync(k)) ?? (kandidati[0] as string)
  let m = nacitane.get(plna)
  if (!m) {
    const obsah = JSON.parse(readFileSync(plna, 'utf8')) as { scenare: ScenarMocku[] }
    m = vytvorMock(obsah.scenare)
    nacitane.set(plna, m)
  }
  return m
}
