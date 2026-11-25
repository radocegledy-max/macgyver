/**
 * Strážny test náhľadu celej ponuky na obrazovke Ponuka (R40, ako lib/klient/strazca.test.tsx): HTML náhľadu
 * vzorovej zákazky neobsahuje žiadnu nákupnú cenu, náklad, zisk, prirážku, maržu, rabat, dodávateľa ani internú
 * poznámku – ani formátované, ani surové. Obsahuje súčty z enginu a hlavičku ponuky.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INTERNE_TEXTY, podkladyStraze, TEXTY_VZORU } from '@/lib/testy/ponuka'
import { bezUdajov, najdiZakazane, normalizujText, textHtml, textyUdajov } from '@/lib/testy/strazca'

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
    // texty ponuky z Nastavení: úvod za hlavičkou, záver za súčtami Zhrnutia (riadky ostávajú)
    expect(html).toContain(`data-rz="text-ponuky-uvod" class="mt-5 whitespace-pre-line text-[15px]">${TEXTY_VZORU.uvod}<`)
    expect(html.indexOf('text-ponuky-uvod')).toBeLessThan(html.indexOf('Zhrnutie ponuky'))
    expect(html.indexOf('text-ponuky-zaver')).toBeGreaterThan(html.indexOf('Spolu s DPH'))
    expect(n).toContain(normalizujText(TEXTY_VZORU.zaver.replace('\n', ' ')))
    const bezTextov = renderToStaticMarkup(<NahladPonuky ponuka={{ ...P.ponuka, texty: { uvod: '', zaver: '' } }} />)
    expect(bezTextov).not.toContain('text-ponuky')
    for (const m of P.ponuka.moduly) expect(html).toContain(`>${m.nazov.replaceAll('&', '&amp;')}<`)
  })

  it('odberateľ (kolo k9): bez firemných údajov nič navyše, s nimi IČO, DIČ a IČ DPH každé na vlastnom riadku bez „·“', () => {
    expect(html).not.toContain('udaje-odberatela')
    const markup = (odberatel: { ico: string; dic: string; icDph: string }) =>
      renderToStaticMarkup(<NahladPonuky ponuka={{ ...P.ponuka, hlavicka: { ...P.ponuka.hlavicka, klient: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5', odberatel } }} />)
    const o = (odberatel: { ico: string; dic: string; icDph: string }) => normalizujText(textHtml(markup(odberatel)))
    expect(o({ ico: '87654321', dic: '2020000006', icDph: 'SK2020000006' })).toContain('Odberateľ ODBERATEĽ VZOR a. s. Testovacia 5 IČO 87654321 DIČ 2020000006 IČ DPH SK2020000006 Ponuka')
    const riadky = [...markup({ ico: '87654321', dic: '2020000006', icDph: 'SK2020000006' }).matchAll(/data-rz="udaje-odberatela"[^>]*>([^<]*)</g)].map((m) => m[1]?.replace(/ /g, ' '))
    expect(riadky).toEqual(['IČO 87654321', 'DIČ 2020000006', 'IČ DPH SK2020000006'])
    expect(o({ ico: '', dic: '2020000006', icDph: '' })).toContain('Odberateľ ODBERATEĽ VZOR a. s. Testovacia 5 DIČ 2020000006 Ponuka')
  })

  it('viacriadková adresa firmy aj odberateľa: riadky ostávajú (whitespace-pre-line), ako v PDF', () => {
    const h = renderToStaticMarkup(
      <NahladPonuky
        ponuka={{
          ...P.ponuka,
          hlavicka: { ...P.ponuka.hlavicka, firma: { ...P.ponuka.hlavicka.firma, adresa: 'Hlavná 1\n811 01 Bratislava' }, adresa: 'Testovacia 5\n040 01 Košice' },
        }}
      />,
    )
    expect(h).toContain('<p class="whitespace-pre-line text-ink-2">Hlavná 1\n811 01 Bratislava</p>')
    expect(h).toContain('<p class="whitespace-pre-line text-ink-2">Testovacia 5\n040 01 Košice</p>')
  })

  it('žiadna nákupná hodnota, interný text ani slovo o nákupe, prirážke či zisku', () => {
    expect(najdiZakazane(bezUdajov(text, UDAJE), P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(text, t).not.toContain(t)
    // „Dodávateľ“ je v hlavičke firma (ako v PDF), nie dodávateľ položky – ten stráži INTERNE_TEXTY
    expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|interné upozornenie/i)
  })
})
