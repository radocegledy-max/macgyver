// Krátke overenie skutočného Claude API: streamovanie a prompt caching (2 malé požiadavky).
//   corepack pnpm ai:overenie
// Pošle dvakrát tú istú požiadavku (systémový prompt + definície nástrojov s bodom cache, krátka otázka bez údajov
// zákazky) a vypíše počet streamovaných kúskov textu a `usage` oboch odpovedí: prvá má zapisovať do cache
// (cache_creation_input_tokens > 0), druhá z nej čítať (cache_read_input_tokens > 0). Kľúč sa nikdy nevypisuje.
import { ziskajTransport } from '../../lib/ai/klient.ts'
import { modelZProstredia } from '../../lib/ai/konfiguracia.ts'
import { nakladVolania } from '../../lib/ai/naklad.ts'
import { NASTROJE } from '../../lib/ai/nastroje.ts'
import { SYSTEMOVY_PROMPT } from '../../lib/ai/prompty.ts'
import { definicieNastrojov, systemoveBloky } from '../../lib/ai/slucka.ts'

const transport = ziskajTransport()
if (!transport || transport.druh !== 'claude') {
  console.error('Chýba ANTHROPIC_API_KEY (alebo je nastavený AI_MOCK_SUBOR) – overenie skutočného API sa nedá spustiť.')
  process.exit(1)
}
const model = modelZProstredia()
const params = {
  model,
  max_tokens: 300,
  system: systemoveBloky(SYSTEMOVY_PROMPT, null),
  tools: definicieNastrojov(NASTROJE),
  tool_choice: { type: 'none' as const },
  cache_control: { type: 'ephemeral' as const },
  output_config: { effort: 'low' as const },
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default' as const,
  messages: [{ role: 'user' as const, content: 'Jednou vetou: aký je rozdiel medzi prirážkou a maržou?' }],
}

for (const poradie of [1, 2]) {
  const zaciatok = Date.now()
  let kusov = 0
  let prvy: number | null = null
  const prud = transport.spusti(params, { ucel: 'overenie' })
  for await (const u of prud) {
    if (u.type === 'content_block_delta' && u.delta.type === 'text_delta') {
      kusov++
      prvy ??= Date.now() - zaciatok
    }
  }
  const sprava = await prud.finalMessage()
  const text = sprava.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim()
  console.log(`Požiadavka ${poradie}: model ${sprava.model}, stop ${sprava.stop_reason}, ${kusov} kúskov textu, prvý po ${prvy ?? '–'} ms, spolu ${Date.now() - zaciatok} ms`)
  console.log(`  usage: vstup ${sprava.usage.input_tokens}, výstup ${sprava.usage.output_tokens}, zápis cache ${sprava.usage.cache_creation_input_tokens ?? 0}, čítanie cache ${sprava.usage.cache_read_input_tokens ?? 0}, náklad ${nakladVolania(sprava.usage, model)} USD`)
  console.log(`  text: ${text.slice(0, 200)}`)
}
