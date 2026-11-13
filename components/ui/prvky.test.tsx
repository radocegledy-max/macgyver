import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { buttonClass } from './Button'
import { Card } from './Card'
import { DlazdicaVyberu } from './DlazdicaVyberu'
import { HlavickaObrazovky } from './HlavickaObrazovky'
import { KartaPolozky } from './KartaPolozky'
import { Pole, VyberPola } from './Pole'
import { RiadokStavu } from './RiadokStavu'
import { TichyBlok } from './TichyBlok'

/** Prvky dizajnového systému Konceptu 3 (§2): vzhľad, ktorý stavajú ďalšie obrazovky, a ich prístupnosť. */

const nic = () => {}

describe('Button – hlavné / vedľajšie / tiché, 48 a 44 px', () => {
  it('hlavné čierne s bielym textom, predvolene 48 px a polomer 12 px', () => {
    const t = buttonClass()
    expect(t).toContain('bg-ink')
    expect(t).toContain('text-bg')
    expect(t).toContain('min-h-12')
    expect(t).toContain('rounded-xl')
  })
  it('vedľajšie biele s rámikom poľa, tiché iba text; husté riadky 44 px', () => {
    expect(buttonClass({ variant: 'secondary' })).toContain('ramik-pola')
    expect(buttonClass({ variant: 'secondary' })).toContain('bg-card')
    expect(buttonClass({ variant: 'quiet' })).toContain('text-ink-2')
    // tiché tlačidlo nemá plochu (iba pri prejdení myšou)
    expect(buttonClass({ variant: 'quiet' }).split(' ').filter((t) => t.startsWith('bg-'))).toEqual([])
    expect(buttonClass({ size: 'md' })).toContain('min-h-11')
    // staré názvy z prototypu = nové vzhľady, žiadny tieň
    expect(buttonClass({ variant: 'raised' })).toBe(buttonClass({ variant: 'secondary' }))
    expect(buttonClass({ variant: 'ghost' })).toBe(buttonClass({ variant: 'quiet' }))
    for (const v of ['primary', 'secondary', 'quiet', 'link', 'plain', 'raised', 'ghost'] as const) expect(buttonClass({ variant: v })).not.toContain('elev-')
  })
})

describe('Card, KartaPolozky, DlazdicaVyberu – rámik namiesto tieňa, vybraný stav 2 px akcentom', () => {
  it('karta má rámik a polomer 14 px; vybraná rámik 2 px', () => {
    expect(renderToStaticMarkup(<Card>x</Card>)).toMatch(/class="rounded-card [^"]*bg-card ramik"/)
    expect(renderToStaticMarkup(<Card vybrana>x</Card>)).toContain('ramik-vybrany')
  })

  it('karta položky: zástupná plocha, nadpis, údaje, cena / MJ a činy dole', () => {
    const html = renderToStaticMarkup(
      <KartaPolozky obrazok nazov="Dlažba" udaje="RAKO · 600 × 600 mm" cena="33,22 €" jednotka="m²" vybrana>
        <button type="button">Pridať</button>
      </KartaPolozky>,
    )
    expect(html).toContain('ramik-vybrany')
    expect(html).toContain('aria-hidden="true" class="mb-3 grid h-24')
    expect(html).toContain('<h3 class="text-base font-semibold leading-6">Dlažba</h3>')
    expect(html).toContain('<span class="text-xl font-bold">33,22 €</span><span class="text-sm text-ink-2"> / m²</span>')
    expect(html).toContain('<div class="mt-auto"><button type="button">Pridať</button></div>')
    expect(renderToStaticMarkup(<KartaPolozky nazov="X" />)).toMatch(/class="flex flex-col rounded-card bg-card p-4 [^"]*ramik"/)
  })

  it('dlaždica výberu: tlačidlo s aria-pressed, ilustrácia bez alt, fajka iba pri vybranej', () => {
    const vybrana = renderToStaticMarkup(<DlazdicaVyberu nazov="Podlaha" obrazok="/assets/ikony/ikona-05.webp" popis="5 položiek" vybrana onClick={nic} />)
    expect(vybrana).toMatch(/^<button type="button" aria-pressed="true" class="[^"]*bg-accent-soft ramik-vybrany/)
    expect(vybrana).toContain('<img src="/assets/ikony/ikona-05.webp" alt=""')
    expect(vybrana).toContain('5 položiek')
    expect(vybrana).toMatch(/aria-hidden="true" class="absolute right-2 top-2 [^"]*opacity-100"/)
    const nevybrana = renderToStaticMarkup(<DlazdicaVyberu nazov="Podlaha" vybrana={false} onClick={nic} />)
    expect(nevybrana).toContain('aria-pressed="false"')
    expect(nevybrana).toContain('bg-card ramik')
    expect(nevybrana).toMatch(/opacity-0"/)
  })
})

describe('Pole a VyberPola – štítok, chyba a nápoveda', () => {
  it('štítok (label for) je prístupný názov bez nápovedy a chyby; chyba nastaví aria-invalid a popis', () => {
    const html = renderToStaticMarkup(<Pole id="n" popis="Názov zákazky" chyba="Zadajte názov zákazky." value="" onChange={nic} />)
    expect(html).toMatch(/^<span class="flex flex-col gap-1\.5 text-sm font-semibold text-ink"><label for="n">Názov zákazky<\/label>/)
    // chyba je mimo štítku – nevstupuje do prístupného názvu poľa
    expect(html.indexOf('</label>')).toBeLessThan(html.indexOf('Zadajte názov zákazky.'))
    expect(html).toContain('aria-invalid="true" aria-describedby="n-chyba"')
    expect(html).toContain('<span id="n-chyba" class="text-sm font-medium text-error">Zadajte názov zákazky.</span>')
    expect(html).toContain('ramik-pola')
    expect(html).toContain('min-h-12')
  })
  it('nápoveda bez chyby; jednotka vpravo; výber so zobáčikom', () => {
    const html = renderToStaticMarkup(<Pole id="p" popis="Plocha stien" napoveda="Nepovinné." jednotka="m²" value="" onChange={nic} />)
    expect(html).toContain('aria-describedby="p-napoveda"')
    expect(html).not.toContain('aria-invalid')
    expect(html).toContain('>m²</span>')
    const vyber = renderToStaticMarkup(
      <VyberPola id="s" popis="Stav" value="a" onChange={nic}>
        <option value="a">A</option>
      </VyberPola>,
    )
    expect(vyber).toContain('<select id="s"')
    expect(vyber).toContain('appearance-none')
  })
})

describe('HlavickaObrazovky, TichyBlok, RiadokStavu', () => {
  it('nadpis obrazovky je h1 30 px s tichým riadkom a vetou; akcie vedľa', () => {
    const html = renderToStaticMarkup(<HlavickaObrazovky nadtitul="09 Batérie · krok 3 z 7" nadpis="WC – čo pôjde do ponuky?" popis="Veta." akcie={<button type="button">Nová</button>} />)
    expect(html).toContain('<div class="mb-1.5 text-sm font-semibold text-ink-2">09 Batérie · krok 3 z 7</div>')
    expect(html).toContain('<h1 class="text-[30px] font-bold leading-[1.2] tracking-[-0.01em] text-ink">WC – čo pôjde do ponuky?</h1>')
    expect(html).toContain('<p class="mt-2 text-base text-ink-2">Veta.</p>')
    expect(html).toContain('<button type="button">Nová</button>')
  })
  it('tichý blok je plocha card-2 bez rámika; riadok stavu je vždy role="status"', () => {
    expect(renderToStaticMarkup(<TichyBlok>x</TichyBlok>)).toBe('<div class="rounded-card bg-card-2 px-[18px] py-4">x</div>')
    expect(renderToStaticMarkup(<RiadokStavu hlasenie={null} />)).toBe('<div role="status"></div>')
    expect(renderToStaticMarkup(<RiadokStavu hlasenie={{ druh: 'chyba', text: 'Nepodarilo sa.' }} />)).toContain('bg-error-soft text-error')
  })
})
