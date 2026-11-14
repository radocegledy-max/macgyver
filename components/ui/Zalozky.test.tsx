import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { idPanelaZalozky, idZalozky, Zalozky } from './Zalozky'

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
    // vybraná čierna s čiarou, ostatné tiché; cieľ dotyku 48 px; žiadne tiene
    expect(html).toContain('border-ink text-ink')
    expect(html).toContain('min-h-12')
    expect(html).not.toMatch(/shadow|elev-/)
  })
})
