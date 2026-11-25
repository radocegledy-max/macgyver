/**
 * Overenie IČ DPH vo VIES (kolo k9) – iba server. Oficiálne REST rozhranie Európskej komisie bez kľúča:
 * `GET https://ec.europa.eu/taxation_customs/vies/rest-api/ms/{krajina}/vat/{číslo}` (`Accept: application/json`),
 * odpoveď `isValid`, `userError` (`VALID`, `INVALID`, `INVALID_INPUT`, stavy nedostupnosti `MS_UNAVAILABLE`,
 * `MS_MAX_CONCURRENT_REQ`, `GLOBAL_MAX_CONCURRENT_REQ`, `SERVICE_UNAVAILABLE`, `TIMEOUT` …), `name`, `address` (riadky
 * oddelené `\n`, „---“ = krajina údaj neposkytuje) a `requestDate`.
 *
 * Do VIES ide **iba overované IČ DPH** (žiadne číslo žiadateľa, nič o zákazke). Tvar sa skontroluje pred volaním,
 * časový limit je 8 s na celé overenie a pri okamžitej sieťovej chybe sa volanie raz zopakuje (po vypršaní limitu nie –
 * používateľ nečaká dvakrát 8 s). Adresa služby je iba tu – klient ju nikdy nevidí (strážca „žiadna cudzia doména“
 * v E2E).
 *
 * Testy nikdy nevolajú skutočnú službu: Vitest vstrekne `fetch`, E2E a ručné skúšky nastavia `VIES_MOCK_SUBOR`
 * (JSON: IČ DPH → odpoveď VIES alebo `{ "siet": true }` = sieťová chyba, voliteľne `"cakatMs"`; neznáme číslo =
 * neplatné). Bez mocku a bez vstreknutého `fetch` Vitest skončí chybou.
 */
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { normalizujIcDph } from './normalizuj'
import { HLASKA_NEDOSTUPNE, type VysledokVies } from './typy'

const ADRESA = 'https://ec.europa.eu/taxation_customs/vies/rest-api/ms'
export const LIMIT_MS = 8000

type OdpovedVies = { isValid?: unknown; userError?: unknown; name?: unknown; address?: unknown; requestDate?: unknown }

export type MoznostiVies = {
  /** vstreknutý `fetch` (testy); predvolene globálny */
  fetch?: typeof fetch
  /** čas „teraz“ pre odpoveď bez `requestDate` */
  teraz?: () => Date
}

/** „---“ alebo prázdne = bez údaja; adresa po riadkoch bez prázdnych. */
function text(x: unknown): string {
  if (typeof x !== 'string') return ''
  return x
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter((r) => r !== '' && r !== '---')
    .join('\n')
}

function cas(x: unknown, teraz: () => Date): string {
  const d = typeof x === 'string' ? new Date(x) : null
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : teraz().toISOString()
}

/** Odpoveď VIES → výsledok (mapovanie overené na živej odpovedi 24. 11. 2026). */
export function vysledokZOdpovede(o: OdpovedVies, icDph: string, teraz: () => Date = () => new Date()): VysledokVies {
  const chyba = typeof o.userError === 'string' ? o.userError : ''
  if (o.isValid === true) return { stav: 'platne', icDph, kedy: cas(o.requestDate, teraz), nazov: text(o.name), adresa: text(o.address) }
  if (chyba === 'INVALID') return { stav: 'neplatne', icDph, kedy: cas(o.requestDate, teraz), nazov: '', adresa: '' }
  if (chyba === 'INVALID_INPUT') return { stav: 'zly-tvar', sprava: 'VIES číslo odmietol ako neúplné – skontrolujte ho.' }
  return { stav: 'nedostupne', sprava: HLASKA_NEDOSTUPNE }
}

/**
 * Cesta k súboru mocku: relatívna sa hľadá od pracovného priečinka a od priečinka, z ktorého bol proces spustený
 * (`PWD` – standalone server Next.js mení pracovný priečinok na .next/standalone; rovnako ako `AI_MOCK_SUBOR`).
 */
function cestaMocku(cesta: string): string {
  if (isAbsolute(cesta)) return cesta
  const kandidati = [resolve(/*turbopackIgnore: true*/ process.cwd(), cesta), ...(process.env.PWD ? [resolve(/*turbopackIgnore: true*/ process.env.PWD, cesta)] : [])]
  return kandidati.find((k) => existsSync(k)) ?? (kandidati[0] as string)
}

/** Náhrada VIES zo súboru `VIES_MOCK_SUBOR` (E2E, ručné skúšky) – správa sa ako `fetch` nad VIES. */
function mockFetch(cesta: string): typeof fetch {
  const subor = cestaMocku(cesta)
  return (async (vstup: string | URL | Request) => {
    const url = String(vstup instanceof Request ? vstup.url : vstup)
    const m = /\/ms\/([A-Z]{2})\/vat\/([^/?]+)$/.exec(url)
    const icDph = m ? `${m[1]}${decodeURIComponent(m[2]!)}` : ''
    const data = JSON.parse(readFileSync(subor, 'utf8')) as Record<string, (OdpovedVies & { siet?: boolean; cakatMs?: number }) | undefined>
    const zaznam = data[icDph]
    if (zaznam?.cakatMs) await new Promise((r) => setTimeout(r, zaznam.cakatMs))
    if (zaznam?.siet) throw new TypeError('fetch failed')
    const telo = zaznam ?? { isValid: false, userError: 'INVALID', name: '---', address: '---' }
    return new Response(JSON.stringify({ requestDate: new Date().toISOString(), ...telo }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
}

function zvolFetch(m: MoznostiVies): typeof fetch {
  if (m.fetch) return m.fetch
  const subor = process.env.VIES_MOCK_SUBOR
  if (subor) return mockFetch(subor)
  if (process.env.VITEST) throw new Error('Testy nesmú volať skutočný VIES – vstreknite fetch alebo nastavte VIES_MOCK_SUBOR.')
  return fetch
}

/** Volanie prerušil časový limit (`AbortSignal.timeout` → `TimeoutError`, prerušenie bez dôvodu → `AbortError`). */
function jeCasovyLimit(e: unknown): boolean {
  const meno = typeof e === 'object' && e !== null && 'name' in e ? e.name : null
  return meno === 'TimeoutError' || meno === 'AbortError'
}

/**
 * Overí IČ DPH vo VIES. Zlý tvar sa do služby neposiela. Časový limit {@link LIMIT_MS} platí pre celé overenie
 * (aj s opakovaním), používateľ teda nečaká dlhšie: okamžitá sieťová chyba (napr. „fetch failed“) sa raz zopakuje
 * v zvyšku limitu, po vypršaní limitu je hneď `nedostupne` (žiadny druhý pokus). Druhá sieťová chyba, HTTP chyba
 * služby a odpoveď, ktorá nie je JSON = `nedostupne`.
 */
export async function overVoVies(vstup: string, moznosti: MoznostiVies = {}): Promise<VysledokVies> {
  const n = normalizujIcDph(vstup)
  if (!n.ok) return { stav: 'zly-tvar', sprava: n.sprava }
  const f = zvolFetch(moznosti)
  const url = `${ADRESA}/${n.krajina}/vat/${encodeURIComponent(n.cislo)}`
  const limit = AbortSignal.timeout(LIMIT_MS)
  for (let pokus = 1; pokus <= 2; pokus++) {
    let odpoved: Response
    try {
      odpoved = await f(url, { headers: { Accept: 'application/json' }, signal: limit, cache: 'no-store' })
    } catch (e) {
      if (pokus === 1 && !jeCasovyLimit(e) && !limit.aborted) continue
      return { stav: 'nedostupne', sprava: HLASKA_NEDOSTUPNE }
    }
    if (!odpoved.ok) return { stav: 'nedostupne', sprava: HLASKA_NEDOSTUPNE }
    let telo: OdpovedVies
    try {
      telo = (await odpoved.json()) as OdpovedVies
    } catch {
      return { stav: 'nedostupne', sprava: HLASKA_NEDOSTUPNE }
    }
    return vysledokZOdpovede(telo ?? {}, n.icDph, moznosti.teraz)
  }
  /* v8 ignore next */
  return { stav: 'nedostupne', sprava: HLASKA_NEDOSTUPNE }
}
