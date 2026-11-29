import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BoxTabulky, CastSpravy, FormularSpravy, PataFormulara, PrazdnySpravy, TABULKA, Zaskrtnutie } from './prvky'

/** Spoločné prvky Správy vo Vzhľade B (§2, §4.7): časti s nadpismi 18 px / 800, tabuľka a formulár v boxe, tichý prázdny stav. */
describe('prvky Správy', () => {
  it('časť: sekcia pomenovaná nadpisom h2 18 px / 800 (v paneli h3); obsah nesie box, nie časť', () => {
    const html = renderToStaticMarkup(
      <CastSpravy nadpis="Kroky" popis="Sekcie sú kroky skladania.">
        obsah
      </CastSpravy>,
    )
    expect(html).toMatch(/^<section aria-labelledby="([^"]+)-n"/)
    expect(html).toContain('<h2 id=')
    expect(html).toContain('>Kroky</h2>')
    expect(html).toContain('text-lg font-extrabold')
    expect(html).not.toMatch(/ramik|rounded-card|shadow/)
    expect(renderToStaticMarkup(<CastSpravy nadpis="Akcie" uroven={3} />)).toContain('<h3 ')
  })
  it('tabuľka: hlavička `hlavicka` so štítkami 11 px / 800 verzálkami, riadky s oddeľovačom line-2, čísla vpravo', () => {
    expect(TABULKA.hlavicka).toContain('bg-hlavicka')
    expect(TABULKA.hlavicka).toContain('stitok-stlpca')
    expect(TABULKA.hlavicka).toContain('border-b border-line')
    expect(TABULKA.riadok).toContain('border-t border-line-2')
    expect(TABULKA.cislo).toContain('text-right')
    expect(TABULKA.cislo).toContain('num')
    expect(TABULKA.skupina).toContain('bg-hlavicka')
  })
  it('box tabuľky: biela plocha s rámikom a polomerom 12 px, posúva sa sám, dá sa naň dostať Tabom; pätka pod tabuľkou', () => {
    const html = renderToStaticMarkup(
      <BoxTabulky nazov="Tabuľka položiek cenníka" minSirka={760} pata={<span>Strana 1</span>}>
        <table />
      </BoxTabulky>,
    )
    expect(html).toContain('rounded-card border border-line bg-card')
    expect(html).toContain('role="region" aria-label="Tabuľka položiek cenníka" tabindex="0"')
    expect(html).toContain('overflow-x-auto')
    expect(html).toContain('min-width:760px')
    expect(html).toMatch(/border-t border-line-2[^>]*><span>Strana 1<\/span>/)
    // kolo k20 C8: obal (triedy volajúceho – `@container`, okraje) a náznak posunu až po zmeraní v prehliadači
    const obal = renderToStaticMarkup(
      <BoxTabulky nazov="Záznamy histórie" className="@container mt-1" data-rz="box">
        <table />
      </BoxTabulky>,
    )
    expect(obal).toMatch(/^<div class="relative @container mt-1"><div class="relative overflow-hidden rounded-card[^"]*" data-rz="box">/)
    expect(obal).not.toContain('naznak-posunu')
  })
  it('formulár v boxe s pätkou cez celú šírku boxu; „Neuložené zmeny“ pri zmene', () => {
    const html = renderToStaticMarkup(
      <FormularSpravy onSubmit={() => {}} aria-label="Spoločné prirážky">
        <input />
        <PataFormulara tlacidlo="Uložiť" hlasenie={null} zmenene />
      </FormularSpravy>,
    )
    expect(html).toMatch(/^<form noValidate="" class="[^"]*rounded-card bg-card[^"]*ramik/)
    expect(html).toContain('data-pata-formulara=""')
    // pätka cez celú šírku boxu (záporný okraj), linka line-2; stav vľavo, Uložiť vpravo a hlavné pri zmene
    expect(html).toContain('[&amp;&gt;[data-pata-formulara]]:-mx-5')
    expect(html).toContain('<div data-pata-formulara="" class="border-t border-line-2 px-5 py-3"><div class="flex flex-wrap items-center justify-end')
    expect(html).toMatch(/Neuložené zmeny<\/span><button type="submit" class="[^"]*bg-accent/)
  })
  it('zaškrtnutie: štítok cez for, veta ako popis, cieľ 44 px', () => {
    const html = renderToStaticMarkup(<Zaskrtnutie popis="Skrytý v kroku 1" napoveda="Dlaždica sa neukáže." checked={false} onChange={() => {}} />)
    const id = /<input[^>]* id="([^"]+)"/.exec(html)?.[1]
    expect(id).toBeTruthy()
    expect(html).toContain(`aria-describedby="${id}-n"`)
    expect(html).toContain(`aria-labelledby="${id}-l"`)
    expect(html).toContain(`<label id="${id}-l" for="${id}"`)
    // obal 44 px je Zaskrtnutie z components/ui
    expect(html).toContain('inline-grid size-11')
    // vzhľad 22 px / 7 px dáva globals.css každému checkboxu (Vzhľad B)
    expect(html).toContain('type="checkbox"')
  })
  it('prázdny stav: tichý box (biela plocha s rámikom) s rolou status', () => {
    const html = renderToStaticMarkup(<PrazdnySpravy nadpis="Nič tu nie je" text="Zmeňte filtre." rz="prazdny" />)
    expect(html).toContain('role="status"')
    expect(html).toContain('rounded-card bg-card')
    expect(html).toContain('ramik')
    expect(html).toContain('data-rz="prazdny"')
  })
})
