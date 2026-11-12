/**
 * Strážny test náhľadu celej ponuky na obrazovke Ponuka (R40, ako lib/klient/strazca.test.tsx): HTML náhľadu
 * vzorovej zákazky neobsahuje žiadnu nákupnú cenu, náklad, zisk, prirážku, maržu, rabat, dodávateľa ani internú
 * poznámku – ani formátované, ani surové. Obsahuje súčty z enginu a hlavičku ponuky.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { INTERNE_TEXTY, podkladyStraze } from '@/lib/testy/ponuka'
import { bezUdajov, najdiZakazane, normalizujText, textHtml, textyUdajov } from '@/lib/testy/strazca'

vi.mock('@/lib/klient/akcie', () => ({ nahladModuluPreKlienta: vi.fn() }))
const { NahladPonuky } = await import('./NahladPonuky')

const P = await podkladyStraze()
const UDAJE = textyUdajov([...P.ponuka.moduly, ...P.nahlady])

describe('strážca: náhľad ponuky pre klienta', () => {
  const html = renderToStaticMarkup(<NahladPonuky ponuka={P.ponuka} />)
  const text = textHtml(html)

  it('hlavička, zhrnutie s réžiou zvlášť a súčty z enginu; každý konfigurátor ponuky', () => {
    const n = normalizujText(text)
    expect(n).toContain('Cenová ponuka [ČÍSLO PONUKY]')
    expect(n).toContain('Odberateľ [KLIENT] [ADRESA]')
    expect(n).toContain('Platnosť do 12. 12. 2026')
    expect(n).toContain('Režijné náklady')
    expect(n).toContain('Spolu bez DPH 66 131,21 €')
    expect(n).toContain('Spolu s DPH 81 341,39 €')
    expect(n).toContain('Moduly 1 – 17 spolu bez DPH')
    for (const m of P.ponuka.moduly) expect(html).toContain(`>${m.nazov.replaceAll('&', '&amp;')}<`)
  })

  it('žiadna nákupná hodnota, interný text ani slovo o nákupe, prirážke či zisku', () => {
    expect(najdiZakazane(bezUdajov(text, UDAJE), P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(text, t).not.toContain(t)
    // „Dodávateľ“ je v hlavičke firma (ako v PDF), nie dodávateľ položky – ten stráži INTERNE_TEXTY
    expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|interné upozornenie/i)
  })
})
