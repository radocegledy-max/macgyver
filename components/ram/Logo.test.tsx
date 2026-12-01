import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Logo, TextLoga, ZnakLoga } from './Logo'

describe('Logo – MacGyver by Správcovia (variant 02 Skladací meter M)', () => {
  it('ZnakLoga kreslí šesťuholník vo farbách Správcovia a pri dvoch inštanciách má jedinečné ID masiek', () => {
    const html = renderToStaticMarkup(
      <>
        <ZnakLoga tmave />
        <ZnakLoga tmave={false} />
      </>,
    )
    expect(html).toContain('#8496CC')
    expect(html).toContain('#F6B4C0')
    expect(html).toContain('viewBox="0 0 240 240"')
    const ids = [...html.matchAll(/<mask id="([^"]+)"/g)].map((m) => m[1])
    expect(ids.length).toBeGreaterThanOrEqual(3)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('TextLoga zobrazuje správny názov MacGyver (bez „u“) a voliteľne podtitul by Správcovia', () => {
    const zaklad = renderToStaticMarkup(<TextLoga tmave />)
    expect(zaklad).toContain('>MacGyver</span>')
    expect(zaklad).not.toContain('by Správcovia')
    expect(zaklad.toLowerCase()).not.toContain('macguyver')

    const sPodtitulom = renderToStaticMarkup(<TextLoga tmave podtitul />)
    expect(sPodtitulom).toContain('by Správcovia')
  })

  it('Logo odkazuje na Zákazky s prístupným názvom MacGyver – Zákazky', () => {
    const html = renderToStaticMarkup(<Logo />)
    expect(html).toContain('href="/zakazky"')
    expect(html).toContain('aria-label="MacGyver – Zákazky"')
    expect(html).toContain('>MacGyver</span>')
  })
})
