import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DocasneHeslo } from '@/components/pouzivatelia/DocasneHeslo'
import { SpotrebaAi } from './SpotrebaAi'

/** Spotreba AI a dočasné heslo v pokojnom vzhľade Konceptu 3: tabuľka s hlavičkou a súčtom, žiadne tiene ani karty. */

const NULA = { tokeny: 0, nakladUsd: '0', volania: 0 }

describe('Spotreba AI', () => {
  it('tabuľka po používateľoch so súčtom v pätke, v posuvnom boxe s názvom', () => {
    const html = renderToStaticMarkup(
      <SpotrebaAi
        spotreba={{
          pouzivatelia: [
            { id: 'u1', meno: 'Eva', email: 'eva@firma.sk', dnes: { tokeny: 12_345, nakladUsd: '0.0123', volania: 3 }, za30Dni: { tokeny: 99_000, nakladUsd: '1.5', volania: 20 } },
            { id: 'u2', meno: 'Ján', email: null, dnes: NULA, za30Dni: { tokeny: 10, nakladUsd: '0.01', volania: 1 } },
          ],
          spolu: { dnes: { tokeny: 12_345, nakladUsd: '0.0123', volania: 3 }, za30Dni: { tokeny: 99_010, nakladUsd: '1.51', volania: 21 } },
        }}
      />,
    )
    expect(html).toContain('role="region" aria-label="Spotreba AI dnes"')
    expect(html).toContain('<table')
    expect(html).toMatch(/<th scope="col"[^>]*>Používateľ<\/th>/)
    // dnes iba používateľ so spotrebou; súčet v pätke
    expect(html).toContain('Eva')
    expect(html).not.toContain('Ján')
    expect(html).toContain('<tfoot>')
    expect(html).toContain('12 345')
    expect(html).toContain('0,0123 USD')
    expect(html).not.toMatch(/elev-|rounded-3xl|uppercase|data-pcard/)
  })
  it('bez spotreby tichá veta namiesto tabuľky', () => {
    const html = renderToStaticMarkup(<SpotrebaAi spotreba={{ pouzivatelia: [], spolu: { dnes: NULA, za30Dni: NULA } }} />)
    expect(html).toContain('Dnes AI asistenta ešte nikto nepoužil.')
    expect(html).not.toContain('<table')
  })
})

describe('Dočasné heslo', () => {
  it('heslo raz, Kopírovať a upozornenie; blok s rámikom bez tieňa', () => {
    const html = renderToStaticMarkup(<DocasneHeslo udaje={{ meno: 'Eva', email: 'eva@firma.sk', heslo: 'abcd-EFGH-2345-wxyz', druh: 'reset' }} onHotovo={() => {}} />)
    expect(html).toContain('Nové dočasné heslo pre Eva')
    expect(html).toContain('abcd-EFGH-2345-wxyz')
    expect(html).toContain('Kopírovať')
    expect(html).toContain('staré heslo už neplatí')
    expect(html).toContain('ramik')
    expect(html).not.toMatch(/elev-|rounded-3xl|font-display|font-mono/)
  })
})
