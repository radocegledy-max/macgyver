import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Icon, ikonaDlazdice, NAZVY_IKON, type IconName } from './Icon'

/** Ikony dlaždíc a rýchlych štartov konfigurátorov 06 – 18 (kolo k17) – názvy, ktoré používajú definície. */
const NOVE_K17 = [
  'skarovanie',
  'revizne',
  'klima',
  'montazOkna',
  'bateria',
  'pec',
  'odsavac',
  'chladnicka',
  'mikrovlnka',
  'susicka',
  'linka',
  'skrina',
  'komoda',
  'stolik',
  'stol',
  'zastena',
  'kamen',
  'zrkadlo',
  'zabradlie',
  'postel',
  'sedacka',
  'koberec',
  'tapeta',
  'meter',
  'prilba',
  'protokol',
] as const satisfies readonly IconName[]

const obsah = (n: IconName) => renderToStaticMarkup(<Icon name={n} />).replace(/^<svg[^>]*>|<\/svg>$/g, '')

describe('Icon – ikony konfigurátorov 06 – 18', () => {
  it('každý nový názov je v sade a dlaždica ho nekreslí záložným kľúčom', () => {
    for (const n of NOVE_K17) {
      expect(NAZVY_IKON).toContain(n)
      expect(ikonaDlazdice(n)).toBe(n)
    }
  })

  it('kreslia sa ako ostatné ikony dlaždíc: mriežka 24, čiara 1,6, zaoblené konce aj spoje, iba ťahy', () => {
    for (const n of NOVE_K17) {
      const svg = renderToStaticMarkup(<Icon name={n} />)
      expect(svg).toContain('viewBox="0 0 24 24"')
      expect(svg).toContain('width="24"')
      expect(svg).toContain('fill="none"')
      expect(svg).toContain('stroke="currentColor"')
      expect(svg).toContain('stroke-width="1.6"')
      expect(svg).toContain('stroke-linecap="round"')
      expect(svg).toContain('stroke-linejoin="round"')
      expect(svg).toContain('aria-hidden="true"')
      expect(svg).not.toMatch(/<(image|text|use)\b/)
    }
  })

  it('každá ikona dlaždice kreslí niečo iné (okrem zámernej dvojice kúpeľňa – vaňa)', () => {
    const videne = new Map<string, IconName>()
    for (const n of NAZVY_IKON) {
      const o = obsah(n)
      const ina = videne.get(o)
      if (ina && !(ina === 'kupelna' && n === 'vana')) expect.fail(`${n} kreslí to isté ako ${ina}`)
      videne.set(o, n)
    }
  })

  it('jeden predmet = jedna ikona: kazetová klimatizácia, montáž nábytku a kôš nemajú vlastný názov', () => {
    // návrhy N2, N6, N4 mali `kazeta`, `nabytok`, `kos` – definície použijú `klima`, `skrina`, `sut`
    for (const n of ['kazeta', 'nabytok', 'kos']) expect(ikonaDlazdice(n)).toBe('nastroj')
    for (const n of ['klima', 'skrina', 'sut']) expect(ikonaDlazdice(n)).toBe(n)
  })
})
