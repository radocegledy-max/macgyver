import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { idPanelaZalozky, idZalozky, Zalozky, ZalozkyOdkazy } from './Zalozky'

const Z = [
  { kluc: 'polozky', nazov: 'Položky a ceny' },
  { kluc: 'zostavy', nazov: 'Zostavy' },
  { kluc: 'kroky', nazov: 'Kroky' },
] as const

describe('Zalozky – vzor WAI-ARIA tabs', () => {
  it('tablist s názvom, záložky s aria-selected a aria-controls; Tab berie iba vybraná', () => {
    const html = renderToStaticMarkup(<Zalozky nazov="Nastavenie konfigurátora" zaklad="z" zalozky={Z} aktivna="zostavy" onVyber={() => {}} />)
    expect(html).toContain('role="tablist" aria-label="Nastavenie konfigurátora"')
    expect(html.match(/role="tab"/g)).toHaveLength(3)
    expect(html).toContain(`id="${idZalozky('z', 'zostavy')}" aria-selected="true" aria-controls="${idPanelaZalozky('z', 'zostavy')}" tabindex="0"`)
    expect(html).toContain(`id="${idZalozky('z', 'polozky')}" aria-selected="false" aria-controls="${idPanelaZalozky('z', 'polozky')}" tabindex="-1"`)
    // vybraná tmavá s čiarou 2 px akcentom, ostatné tiché; cieľ dotyku 44 px; riadok sa posúva (nezalomí); žiadne tiene
    expect(html).toContain('border-accent text-ink')
    expect(html).toContain('min-h-11')
    expect(html).toContain('overflow-x-auto')
    expect(html).not.toMatch(/shadow|elev-|flex-wrap/)
  })

  it('počet v akcentovom štítku a bodka upozornenia s textom pre čítačku', () => {
    const html = renderToStaticMarkup(
      <Zalozky nazov="X" zaklad="z" zalozky={[{ kluc: 'a', nazov: 'Maliarske', pocet: 2, upozornenie: 'nález asistenta' }, { kluc: 'b', nazov: 'Ostatné', pocet: 0 }]} aktivna="a" onVyber={() => {}} />,
    )
    expect(html).toContain('bg-accent-soft px-1.5 text-[11px] font-extrabold text-accent-ink num">2</span>')
    expect(html).toContain('<span aria-hidden="true" class="size-2 rounded-full bg-warn"></span><span class="sr-only">– nález asistenta</span>')
    // nulový počet sa nekreslí
    expect(html.match(/text-accent-ink num/g)).toHaveLength(1)
  })
})

describe('ZalozkyOdkazy – sekcie ako navigácia odkazmi', () => {
  it('nav s názvom, odkazy, aktuálny s aria-current="step", koniec (⋯) mimo posunu', () => {
    const html = renderToStaticMarkup(
      <ZalozkyOdkazy
        nazov="Kroky konfigurátora"
        aktualny="step"
        aktivna="b"
        zalozky={[
          { kluc: 'a', nazov: 'Búracie', href: '/modul/x' },
          { kluc: 'b', nazov: 'Maliarske', href: '/modul/x?krok=2', pocet: 2 },
        ]}
        koniec={<button type="button">⋯</button>}
      />,
    )
    expect(html).toContain('<nav aria-label="Kroky konfigurátora"')
    expect(html).toMatch(/<a [^>]*aria-current="step"[^>]*href="\/modul\/x\?krok=2"|<a [^>]*href="\/modul\/x\?krok=2"[^>]*aria-current="step"/)
    expect(html).toContain('</nav><div class="shrink-0 pb-px"><button type="button">⋯</button></div>')
  })
})
