import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { IkonaKonfiguratora } from './IkonaKonfiguratora'

describe('IkonaKonfiguratora – izometrické ilustrácie 1–18 zo starého MacGyvera', () => {
  it('vykreslí WebP ilustráciu s dekoratívnym alt="" a správnou cestou ikona-NN.webp', () => {
    const html = renderToStaticMarkup(<IkonaKonfiguratora cislo={1} velkost="lg" />)
    expect(html).toContain('data-rz="ikona-konfiguratora"')
    expect(html).toContain('data-cislo="1"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('<img src="/assets/ikony/ikona-01.webp" alt=""')
    expect(html).toContain('size-[52px]')
    expect(html).toContain('bg-card-2')
  })

  it('na aktívnej akcentovej ploche použije biely podklad a pri tichom stave stlmí sýtosti', () => {
    const aktivna = renderToStaticMarkup(<IkonaKonfiguratora cislo={7} velkost="xs" aktivna />)
    expect(aktivna).toContain('/assets/ikony/ikona-07.webp')
    expect(aktivna).toContain('bg-white/95')

    const ticha = renderToStaticMarkup(<IkonaKonfiguratora cislo={18} velkost="md" ticha />)
    expect(ticha).toContain('/assets/ikony/ikona-18.webp')
    expect(ticha).toContain('opacity-60')
  })

  it('mimo rozsahu 1–18 nič nevykreslí', () => {
    expect(renderToStaticMarkup(<IkonaKonfiguratora cislo={0} />)).toBe('')
    expect(renderToStaticMarkup(<IkonaKonfiguratora cislo={19} />)).toBe('')
  })
})
