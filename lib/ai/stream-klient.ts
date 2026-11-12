/**
 * Čítanie streamu AI v prehliadači (bez serverových závislostí). Route handlery app/api/ai/** posielajú NDJSON:
 * jeden riadok = jedna `UdalostAi`, posledná je `vysledok` alebo `chyba`.
 *
 *   const odpoved = await fetch('/api/ai/prikaz', { method: 'POST', body: JSON.stringify({ modul, text }),
 *     headers: { 'Content-Type': 'application/json' }, signal })
 *   for await (const u of citajStreamAi<VysledokPrikazu>(odpoved)) { … }
 *
 * Fetch na rovnaký pôvod povoľuje CSP (`connect-src 'self'`). Chybová odpoveď pred streamom (401, 403, 404, 409,
 * 413, 422) je JSON `{ stav: 'chyba', sprava }` – generátor ju vráti ako udalosť `chyba`.
 */
import type { UdalostAi } from './typy'

export async function* citajStreamAi<V>(odpoved: Response): AsyncGenerator<UdalostAi<V>> {
  if (!odpoved.ok || !odpoved.body) {
    let sprava = 'Požiadavku sa nepodarilo spracovať. Skúste to znova.'
    try {
      const j = (await odpoved.json()) as { sprava?: unknown }
      if (typeof j.sprava === 'string') sprava = j.sprava
    } catch {
      // telo nie je JSON
    }
    yield { typ: 'chyba', sprava }
    return
  }
  const citac = odpoved.body.getReader()
  const dekoder = new TextDecoder()
  let zvysok = ''
  for (;;) {
    const { value, done } = await citac.read()
    zvysok += dekoder.decode(value ?? new Uint8Array(), { stream: !done })
    let koniec = zvysok.indexOf('\n')
    while (koniec >= 0) {
      const riadok = zvysok.slice(0, koniec).trim()
      zvysok = zvysok.slice(koniec + 1)
      if (riadok) yield JSON.parse(riadok) as UdalostAi<V>
      koniec = zvysok.indexOf('\n')
    }
    if (done) break
  }
  if (zvysok.trim()) yield JSON.parse(zvysok) as UdalostAi<V>
}
