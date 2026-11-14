import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BoxTabulky, CastSpravy, PrazdnySpravy, TABULKA, Zaskrtnutie } from './prvky'

/** Spoločné prvky Správy (Koncept 3 §4.7): časti s nadpismi namiesto kariet, pokojná tabuľka, zaškrtnutie s vetou. */
describe('prvky Správy', () => {
  it('časť: sekcia pomenovaná nadpisom h2 (v paneli h3), bez karty', () => {
    const html = renderToStaticMarkup(
      <CastSpravy nadpis="Kroky" popis="Sekcie sú kroky skladania.">
        obsah
      </CastSpravy>,
    )
    expect(html).toMatch(/^<section aria-labelledby="([^"]+)-n"/)
    expect(html).toContain('<h2 id=')
    expect(html).toContain('>Kroky</h2>')
    expect(html).not.toMatch(/ramik|rounded-card|elev-|shadow/)
    expect(renderToStaticMarkup(<CastSpravy nadpis="Akcie" uroven={3} />)).toContain('<h3 ')
  })
  it('tabuľka: hlavička malým sivým textom, riadky s linkou; box sa posúva sám, dá sa naň dostať Tabom', () => {
    expect(TABULKA.hlavicka).toContain('text-[13px]')
    expect(TABULKA.hlavicka).toContain('text-ink-2')
    expect(TABULKA.riadok).toContain('border-t border-line')
    const html = renderToStaticMarkup(
      <BoxTabulky nazov="Tabuľka položiek cenníka">
        <table />
      </BoxTabulky>,
    )
    expect(html).toContain('role="region" aria-label="Tabuľka položiek cenníka" tabindex="0"')
    expect(html).toContain('overflow-x-auto')
  })
  it('zaškrtnutie: štítok cez for, veta ako popis, cieľ 44 px, akcentová farba', () => {
    const html = renderToStaticMarkup(<Zaskrtnutie popis="Skrytý v kroku 1" napoveda="Dlaždica sa neukáže." checked={false} onChange={() => {}} />)
    const id = /<input id="([^"]+)"/.exec(html)?.[1]
    expect(id).toBeTruthy()
    expect(html).toContain(`aria-describedby="${id}-n"`)
    expect(html).toContain(`<label for="${id}"`)
    expect(html).toContain('size-11')
    // vzhľad 22 px / 7 px dáva globals.css každému checkboxu (Vzhľad B)
    expect(html).toContain('type="checkbox"')
  })
  it('prázdny stav: tichá plocha s rolou status', () => {
    const html = renderToStaticMarkup(<PrazdnySpravy nadpis="Nič tu nie je" text="Zmeňte filtre." />)
    expect(html).toContain('role="status"')
    expect(html).toContain('bg-card-2')
  })
})
