import { describe, expect, it } from 'vitest'

import { HLASKY } from './hlasky'
import { streamujNdjson } from './stream'
import { citajStreamAi, jePokojnaChyba } from './stream-klient'

async function vsetko<V>(r: Response) {
  const out = []
  for await (const u of citajStreamAi<V>(r)) out.push(u)
  return out
}

describe('stream NDJSON (server → prehliadač)', () => {
  it('udalosti v poradí, výsledok posledný; hlavičky bez bufferovania a cache', async () => {
    const r = streamujNdjson(
      async (udalost) => {
        udalost({ typ: 'stav', text: 'Hľadám…' })
        udalost({ typ: 'text', text: 'Ahoj ' })
        udalost({ typ: 'text', text: 'svet' })
        return { stav: 'ok' }
      },
      { kde: 'test' },
    )
    expect(r.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8')
    expect(r.headers.get('x-accel-buffering')).toBe('no')
    expect(r.headers.get('cache-control')).toContain('no-store')
    expect(await vsetko(r)).toEqual([
      { typ: 'stav', text: 'Hľadám…' },
      { typ: 'text', text: 'Ahoj ' },
      { typ: 'text', text: 'svet' },
      { typ: 'vysledok', vysledok: { stav: 'ok' } },
    ])
  })

  it('riadok rozdelený medzi kúsky prenosu a chyba práce', async () => {
    const kodovac = new TextEncoder()
    const telo = new ReadableStream({
      start(c) {
        c.enqueue(kodovac.encode('{"typ":"text","te'))
        c.enqueue(kodovac.encode('xt":"á"}\n{"typ":"vysledok","vysledok":1}'))
        c.close()
      },
    })
    expect(await vsetko(new Response(telo))).toEqual([{ typ: 'text', text: 'á' }, { typ: 'vysledok', vysledok: 1 }])
    const zle = streamujNdjson(
      async () => {
        throw new Error('x')
      },
      { kde: 'test' },
    )
    const povodna = console.error
    console.error = () => {}
    expect(await vsetko(zle)).toEqual([{ typ: 'chyba', sprava: 'Požiadavku sa nepodarilo spracovať. Skúste to znova.' }])
    console.error = povodna
  })

  it('chybová odpoveď pred streamom → udalosť chyba so správou servera a stavom http', async () => {
    const r = Response.json({ stav: 'chyba', sprava: 'Máte prístup len na čítanie.' }, { status: 403 })
    expect(await vsetko(r)).toEqual([{ typ: 'chyba', sprava: 'Máte prístup len na čítanie.', http: 403 }])
    expect(await vsetko(new Response('x', { status: 500 }))).toEqual([{ typ: 'chyba', sprava: 'Požiadavku sa nepodarilo spracovať. Skúste to znova.', http: 500 }])
  })

  it('bez slovenskej správy v tele (401 z proxy, 403) → pokojná veta podľa stavu; pokojná vs. porucha', async () => {
    const proxy = Response.json({ chyba: 'Neprihlásený používateľ.' }, { status: 401 })
    const [neprihlaseny] = await vsetko(proxy)
    expect(neprihlaseny).toEqual({ typ: 'chyba', sprava: HLASKY.neprihlaseny, http: 401 })
    const [bezPrava] = await vsetko(new Response(null, { status: 403 }))
    expect(bezPrava).toEqual({ typ: 'chyba', sprava: HLASKY.pristup, http: 403 })
    expect(jePokojnaChyba(neprihlaseny!)).toBe(true)
    expect(jePokojnaChyba(bezPrava!)).toBe(true)
    expect(jePokojnaChyba({ typ: 'chyba', http: 409 })).toBe(true)
    expect(jePokojnaChyba({ typ: 'chyba', http: 500 })).toBe(false)
    expect(jePokojnaChyba({ typ: 'chyba' })).toBe(false)
  })
})
