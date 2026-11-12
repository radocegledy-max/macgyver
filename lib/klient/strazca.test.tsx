/**
 * Strážny test (ANALYZA R40, PROMPT bod 5): objekt pre klienta, jeho JSON, HTML náhľadu (ClientPreview) ani HTML
 * šablóny PDF neobsahujú žiadnu nákupnú cenu, náklad, zisk, prirážku, maržu ani rabat vzorovej zákazky – ani
 * formátované („7 411,32 €“, „20,0 %“), ani surové („7411.31936“). Text PDF stráži integračný test lib/export/pdf.
 *
 * Ako sa vyhýba náhodným zhodám: zakázané sú iba podoby nákupných hodnôt, ktoré sa nezhodujú so žiadnou podobou
 * predajnej hodnoty z enginu (lib/testy/strazca.ts) – napr. pri prirážke 0 % je nákup rovný predaju a taká cena
 * je predajná. Hľadá sa s hranicami čísel. Krátke celé čísla (do 3 číslic) stráži kontrola kľúčov a hodnôt JSON.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { htmlPonuky } from '@/lib/export/pdf/sablona'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { INTERNE_TEXTY, podkladyStraze } from '@/lib/testy/ponuka'
import { ciselneListy, klucePonuky, najdiZakazane, nakupneHodnoty, povolenePodoby, textHtml } from '@/lib/testy/strazca'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { ModulPreKlienta, PonukaPreKlienta } from './typy'

vi.mock('@/lib/klient/akcie', () => ({ nahladModuluPreKlienta: vi.fn() }))
const { ClientPreview } = await import('@/components/modul/ClientPreview')

/** Všetky kľúče objektu do hĺbky (typová úroveň). */
type Kluce<T> = T extends readonly (infer U)[] ? Kluce<U> : T extends object ? { [K in keyof T]: K | Kluce<T[K]> }[keyof T] : never
type ZakazaneKluce =
  | `${string}nakup${string}`
  | `${string}Nakup${string}`
  | `${string}naklad${string}`
  | `${string}prirazk${string}`
  | `${string}Prirazk${string}`
  | `${string}marz${string}`
  | `${string}zisk${string}`
  | `${string}rezim${string}`
  | `${string}cennik${string}`
  | `${string}rabat${string}`
  | `${string}dodavatel${string}`
  | `${string}interna${string}`

const POVOLENE_KLUCE = new Set([
  ...['hlavicka', 'prenesenieDanovejPovinnosti', 'zhrnutie', 'moduly', 'firma', 'nazov', 'adresa', 'ico', 'dic', 'icDph', 'logo', 'typ', 'base64'],
  ...['klient', 'cisloPonuky', 'datum', 'platnostDo', 'zakazka', 'verzia', 'spoluBezRezie', 'zaokruhlenieModulov', 'rezia'],
  ...['zaokruhlenieCelku', 'sumy', 'zaklad', 'sadzbaDph', 'dph', 'sDph', 'cislo', 'kod', 'skupina', 'suma', 'sekcie', 'spolu'],
  ...['polozky', 'predmet', 'mnozstvo', 'mj', 'cenaMj', 'vykres', 'poznamka', 'poznamky', 'termin', 'splatky', 'podiel', 'udalost'],
  'upozornenia',
])
const ZAKAZANE_SLOVA = /nakup|naklad|prirazk|marz|zisk|rezim|cennik|rabat|dodavatel|interna/i

const P = await podkladyStraze()
const json = JSON.stringify({ ponuka: P.ponuka, nahlady: P.nahlady })

describe('strážca: objekt pre klienta nemá nákupné údaje', () => {
  it('typy nemajú žiadne pole pre nákup, náklad, prirážku, maržu, zisk, režim, cenník, rabat, dodávateľa ani internú poznámku', () => {
    expectTypeOf<Extract<Kluce<PonukaPreKlienta>, ZakazaneKluce>>().toEqualTypeOf<never>()
    expectTypeOf<Extract<Kluce<ModulPreKlienta>, ZakazaneKluce>>().toEqualTypeOf<never>()
  })

  it('serializovaný objekt má iba povolené kľúče', () => {
    const kluce = klucePonuky(JSON.parse(JSON.stringify([P.ponuka, ...P.nahlady])))
    expect([...kluce].filter((k) => !POVOLENE_KLUCE.has(k))).toEqual([])
    expect([...kluce].filter((k) => ZAKAZANE_SLOVA.test(k))).toEqual([])
  })

  it('stráž je citlivá: zakázaných podôb je dosť a podstrčená nákupná cena sa nájde', () => {
    expect(P.zakazane.length).toBeGreaterThan(1000)
    const nakupStavby = '7 411,32 €'
    expect(P.zakazane.some((z) => z.podoba === nakupStavby)).toBe(true)
    expect(najdiZakazane(`Spolu ${nakupStavby.replace(' ', ' ')}`, P.zakazane).map((z) => z.podoba)).toContain(nakupStavby)
    // hranica čísla: „411,32 €“ nie je zhoda vo vnútri „7 411,32 €“ a „1,2“ nie je vo „21,2“
    expect(najdiZakazane('17 411,32 €', P.zakazane).map((z) => z.podoba)).not.toContain(nakupStavby)
    // nákup / MJ v ponuke namiesto predajnej ceny: v texte („22,98 €“, „22.98“) aj medzi číselnými hodnotami
    const podstrcene = JSON.parse(JSON.stringify(P.ponuka)) as PonukaPreKlienta
    const r = podstrcene.moduly[0]?.sekcie[1]?.polozky.find((x) => x.predmet === 'Montáž sádrokartónových stien')
    expect(r?.cenaMj).toBe('27.576')
    if (r) r.cenaMj = '22.98'
    expect(najdiZakazane(JSON.stringify(podstrcene), P.zakazane).map((z) => z.podoba)).toContain('22.98')
    expect(najdiZakazane(textHtml(htmlPonuky(podstrcene, null)), P.zakazane).map((z) => z.podoba)).toContain('22,98 €')
  })

  it('JSON: žiadna číselná hodnota nie je nákupná (ak nie je zároveň predajná) a žiadna zakázaná podoba v texte', () => {
    const v = vypocitajZakazku(P.rozpocet)
    const povolene = povolenePodoby(P.rozpocet, v, [P.ponuka.zhrnutie?.zaokruhlenieModulov ?? '0'])
    const nakupne = new Set(nakupneHodnoty(P.rozpocet, v).map((h) => cislo(d(h.x))).filter((x) => !povolene.has(x)))
    expect(nakupne.size).toBeGreaterThan(300)
    expect(ciselneListy(JSON.parse(json)).filter((x) => nakupne.has(x))).toEqual([])
    expect(najdiZakazane(json, P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(json, t).not.toContain(t)
  })

  it('HTML šablóny PDF: žiadna nákupná hodnota ani interný text', () => {
    const html = htmlPonuky(P.ponuka, null)
    const text = textHtml(html)
    expect(text).toContain('66 131,21 €'.replace(/ /g, ' '))
    expect(najdiZakazane(text, P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(text, t).not.toContain(t)
    expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|interné upozornenie/i)
  })

  it('HTML náhľadu pre klienta (ClientPreview) všetkých 18 modulov: žiadna nákupná hodnota ani interný text', () => {
    for (const m of P.nahlady) {
      const text = textHtml(renderToStaticMarkup(<ClientPreview modul={m} />))
      expect(najdiZakazane(text, P.zakazane).map((z) => `${m.kod}: ${z.podoba} (${z.popis})`)).toEqual([])
      for (const t of INTERNE_TEXTY) expect(text, `${m.kod}: ${t}`).not.toContain(t)
      expect(text, m.kod).not.toMatch(/nákup|prirážk|zisk|marž|rabat/i)
    }
  })
})
