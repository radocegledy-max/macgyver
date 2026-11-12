import { describe, expect, it, vi } from 'vitest'

import { polozka } from '@/lib/testy/data'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { novyKontextBehu, type DataAi } from './beh'
import type { KatalogovaPolozka } from './ceny'
import { vytvorMock, type KrokMocku } from './mock'
import { NASTROJE } from './nastroje'
import { spustiSlucku, type UdalostSlucky, type VstupSlucky, type ZaznamSpotreby } from './slucka'
import { SYSTEMOVY_PROMPT } from './prompty'

const KATALOG: KatalogovaPolozka[] = [
  {
    id: 'k1',
    nazov: 'Osadenie interiérových dverí',
    mj: 'ks',
    modulKod: 'stavba-praca',
    ceny: [{ id: 'c1', platnostOd: '2026-03-01', nakupMj: '35', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: 'Majer' }],
  },
  {
    id: 'k2',
    nazov: 'Kúpeľňa Mrkvička – dlažba',
    mj: 'm2',
    modulKod: 'stavba-praca',
    ceny: [{ id: 'c2', platnostOd: '2026-03-01', nakupMj: '20', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: '' }],
  },
]

const data: DataAi = {
  katalog: async () => KATALOG,
  historiaCien: async () => [],
  podobneZakazky: async () => [],
  vzor: async () => null,
}

function vstup(kroky: KrokMocku[], doplnok: Partial<VstupSlucky> = {}) {
  const mock = vytvorMock([{ kroky }])
  const spotreba: ZaznamSpotreby[] = []
  const udalosti: UdalostSlucky[] = []
  const kontext = novyKontextBehu({ rozpocet: vzorovaZakazka(), modulKod: 'stavba-praca', data, dnes: '2026-11-11' })
  const cakaj = vi.fn(async () => {})
  const v: VstupSlucky = {
    transport: mock,
    model: 'claude-sonnet-5-5',
    ucel: 'poradca',
    system: SYSTEMOVY_PROMPT,
    katalog: 'katalóg',
    nastroje: NASTROJE,
    sprava: 'Úloha: test. Klient Jozef Mrkvička.',
    kontext,
    citlive: ['Jozef Mrkvička', 'Mrkvička'],
    skontrolujLimit: async () => null,
    zapisSpotrebu: async (z) => {
      spotreba.push(z)
      return spotreba.length
    },
    udalost: (u) => udalosti.push(u),
    cakaj,
    ...doplnok,
  }
  return { v, mock, spotreba, udalosti, kontext, cakaj }
}

const dvere = () => polozka(vzorovaZakazka(), 'stavba-praca', 39).id

describe('slučka nástrojov (mock API)', () => {
  it('nástroje → návrh ceny zo záznamu katalógu → koncový text; spotreba každej odpovede', async () => {
    const t = vstup([
      { nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'osadenie interiérových dverí', mj: 'ks' } }] },
      { nastroje: [{ nazov: 'navrhni_cenu', vstup: { polozkaId: dvere(), zdrojId: 'K1' } }] },
      { text: 'Navrhol som cenu z katalógu.', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 9000 } },
    ])
    const r = await spustiSlucku(t.v)
    expect(r).toMatchObject({ stav: 'ok', text: 'Navrhol som cenu z katalógu.', krokov: 3, spotrebaIds: [1, 2, 3] })
    expect(t.kontext.operacie).toEqual([{ typ: 'polozka.uprav', modul: 'stavba-praca', id: dvere(), zmeny: { nakupMj: '35' } }])
    expect(t.kontext.zdroje).toMatchObject([{ typ: 'katalog', katalogCenaId: 'c1', nakupMj: '35' }])
    expect(t.spotreba).toHaveLength(3)
    expect(t.spotreba[2]).toEqual({
      model: 'claude-sonnet-5-5',
      ucel: 'poradca',
      tokeny: { vstup: 10, vystup: 5, cacheCitanie: 9000, cacheZapis: 0, cacheZapis1h: 0 },
      nakladUsd: '0.00097',
    })
    expect(t.udalosti.filter((u) => u.typ === 'nastroj').map((u) => (u as { nazov: string }).nazov)).toEqual(['hladaj_v_katalogu', 'navrhni_cenu'])
    expect(t.udalosti.filter((u) => u.typ === 'text').map((u) => (u as { text: string }).text).join('')).toBe('Navrhol som cenu z katalógu.')
    // výsledok nástroja sa vráti modelu v ďalšej požiadavke
    const druha = t.mock.volania[1]!.params.messages
    expect(JSON.stringify(druha.at(-1))).toContain('"zdrojId\\":\\"K1\\"')
  })

  it('poistka: názov nástroja ani kód modulu sa nedostane do streamu ani do koncového textu', async () => {
    const t = vstup([
      { text: 'Najprv spustím hladaj_v_katalogu. ', nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'dvere' } }] },
      { text: 'Cenu som našiel nástrojom hladaj_v_katalogu v module stavba-praca. Ďalej treba spustiť skontroluj_modul.' },
    ])
    const r = await spustiSlucku(t.v)
    expect(r).toMatchObject({ stav: 'ok', text: 'Cenu som našiel v module „Stavba – práca“. Ďalej treba skontrolovať konfigurátor.' })
    const stream = t.udalosti.filter((u) => u.typ === 'text').map((u) => (u as { text: string }).text).join('')
    expect(stream).toBe('Cenu som našiel v module „Stavba – práca“. Ďalej treba skontrolovať konfigurátor.')
    expect(stream).not.toMatch(/hladaj_v_katalogu|skontroluj_modul|stavba-praca/)
  })

  it('cenu bez zdroja nástroj odmietne: neznámy zdrojId aj cena v argumente (striktná schéma)', async () => {
    const t = vstup([
      {
        nastroje: [
          { nazov: 'navrhni_cenu', vstup: { polozkaId: dvere(), zdrojId: 'K7' } },
          { nazov: 'navrhni_cenu', vstup: { polozkaId: dvere(), zdrojId: 'K1', nakupMj: '999' } },
        ],
      },
      { text: 'Bez zdroja cenu nenavrhujem.' },
    ])
    const r = await spustiSlucku(t.v)
    expect(r.stav).toBe('ok')
    expect(t.kontext.operacie).toEqual([])
    const vysledky = t.mock.volania[1]!.params.messages.at(-1)!.content as { is_error?: boolean; content: string }[]
    expect(vysledky.map((x) => x.is_error)).toEqual([true, true])
    expect(vysledky[0]!.content).toContain('nevrátil žiadny nástroj')
    expect(vysledky[1]!.content).toContain('Neplatný vstup nástroja')
  })

  it('MJ záznamu musí sedieť s MJ položky', async () => {
    const t = vstup([
      { nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'dlažba Mrkvička' } }] },
      { nastroje: [{ nazov: 'navrhni_cenu', vstup: { polozkaId: dvere(), zdrojId: 'K1' } }] },
      { text: 'ok' },
    ])
    // K1 je tu dlažba v m2 (prvý vrátený záznam), položka je v ks
    await spustiSlucku(t.v)
    expect(t.kontext.operacie).toEqual([])
    expect(JSON.stringify(t.mock.volania[2]!.params.messages.at(-1))).toContain('MJ nesedí')
  })

  it('prompt caching: 2 cachované bloky systému, automatický bod pre rozhovor, nemenné nástroje; úsilie a záložný model', async () => {
    const t = vstup([{ nastroje: [{ nazov: 'citaj_zakazku', vstup: {} }] }, { text: 'hotovo' }])
    await spustiSlucku(t.v)
    const [a, b] = t.mock.volania.map((x) => x.params)
    expect(a!.system).toEqual([
      { type: 'text', text: SYSTEMOVY_PROMPT, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: 'katalóg', cache_control: { type: 'ephemeral' } },
    ])
    expect(a!.cache_control).toEqual({ type: 'ephemeral' })
    expect(JSON.stringify(a!.tools)).toBe(JSON.stringify(b!.tools))
    expect(a!.tools?.map((x) => (x as { name: string }).name)).toEqual(NASTROJE.map((n) => n.nazov))
    expect(a!.output_config).toEqual({ effort: 'low' })
    expect(a).toMatchObject({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    expect(a).not.toHaveProperty('thinking')
    expect(a).not.toHaveProperty('temperature')
    // predpona druhej požiadavky = prvá požiadavka (append-only rozhovor)
    expect(b!.messages.slice(0, 1)).toEqual(a!.messages)

    const h = vstup([{ text: 'x' }], { model: 'claude-haiku-5-5' })
    await spustiSlucku(h.v)
    expect(h.mock.volania[0]!.params).not.toHaveProperty('fallbacks')
  })

  it('súkromie: citlivé reťazce sa nahradia v správe aj vo výsledkoch nástrojov', async () => {
    const t = vstup([{ nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'dlažba' } }] }, { text: 'ok' }])
    await spustiSlucku(t.v)
    const odoslane = JSON.stringify(t.mock.volania.map((x) => [x.params.system, x.params.messages]))
    expect(odoslane).not.toContain('Mrkvička')
    expect(odoslane).toContain('[OSOBNÝ ÚDAJ]')
  })

  it('horný počet krokov: posledná požiadavka bez nástrojov (tool_choice none)', async () => {
    const t = vstup([{ nastroje: [{ nazov: 'citaj_zakazku', vstup: {} }] }], { maxKrokov: 2 })
    const r = await spustiSlucku(t.v)
    expect(t.mock.volania).toHaveLength(2)
    expect(t.mock.volania[0]!.params).not.toHaveProperty('tool_choice')
    expect(t.mock.volania[1]!.params.tool_choice).toEqual({ type: 'none' })
    expect(r.stav).toBe('max_krokov')
  })

  it('výpadok API: opakovanie s čakaním, potom pokojný stav „nedostupne“ (bez výnimky)', async () => {
    const t = vstup([{ chyba: 'nedostupne' }])
    const chyby = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await spustiSlucku(t.v)
    expect(r).toMatchObject({ stav: 'nedostupne', sprava: expect.stringContaining('nedostupný'), ciastocne: false })
    expect(t.mock.volania).toHaveLength(3)
    expect(t.cakaj).toHaveBeenCalledTimes(2)
    expect(t.spotreba).toHaveLength(0)
    chyby.mockRestore()
  })

  it('chyba po vypísanom texte sa neopakuje (text by sa zdvojil)', async () => {
    const t = vstup([{ text: 'Začínam…', chyba: 'pretazene' }])
    const chyby = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await spustiSlucku(t.v)
    expect(r.stav).toBe('nedostupne')
    expect(t.mock.volania).toHaveLength(1)
    chyby.mockRestore()
  })

  it('odmietnutie modelu sa nevykoná; limit pred požiadavkou API nezavolá', async () => {
    const t = vstup([{ chyba: 'odmietnutie' }])
    expect(await spustiSlucku(t.v)).toMatchObject({ stav: 'odmietnute' })
    const l = vstup([{ text: 'x' }], { skontrolujLimit: async () => ({ stav: 'limit', sprava: 'Limit.' }) })
    expect(await spustiSlucku(l.v)).toMatchObject({ stav: 'limit', sprava: 'Limit.' })
    expect(l.mock.volania).toHaveLength(0)
  })

  it('štruktúrovaný výstup: format v output_config a text sa nestreamuje', async () => {
    const schema = { type: 'object', properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: false }
    const t = vstup([{ text: '{"a":"b"}' }], { format: schema, nastroje: null, kontext: null })
    const r = await spustiSlucku(t.v)
    expect(r).toMatchObject({ stav: 'ok', text: '{"a":"b"}' })
    expect(t.mock.volania[0]!.params.output_config).toEqual({ effort: 'low', format: { type: 'json_schema', schema } })
    expect(t.mock.volania[0]!.params).not.toHaveProperty('tools')
    expect(t.udalosti.filter((u) => u.typ === 'text')).toEqual([])
  })
})
