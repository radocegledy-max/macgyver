import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { vzorovaZakazka } from '@/lib/testy/operacie'
import { verzieRozpoctu } from '@/lib/testy/server'

import { vytvorObchod } from './obchod'
import { ObchodProvider, useObchod, useObchodAkJe, useRozpocet, useVysledok } from './react'
import { plytkoRovnake } from './vyber'

const VZOR = vzorovaZakazka()

function Suhrn() {
  const predaj = useVysledok((v) => v.moduly['stavba-praca']?.predaj.zaokruhlene)
  const historia = useRozpocet((s) => s.historia)
  const ukladanie = useRozpocet((s) => ({ stav: s.ukladanie.stav, cakajuce: s.ukladanie.cakajuce }), plytkoRovnake)
  const obchod = useObchod()
  return (
    <p>
      {predaj} · {historia.spat} · {ukladanie.stav} · {typeof obchod.vykonaj}
    </p>
  )
}

describe('väzby pre React', () => {
  it('provider, výber zo stavu aj z výsledku enginu, akcie', () => {
    const obchod = vytvorObchod(
      { rozpocet: VZOR, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(VZOR) },
      { ulozit: async () => ({ ok: true, verzie: {} }) },
    )
    const html = renderToString(
      <ObchodProvider obchod={obchod}>
        <Suhrn />
      </ObchodProvider>,
    )
    expect(html).toBe('<p>8893.58<!-- --> · <!-- -->0<!-- --> · <!-- -->ulozene<!-- --> · <!-- -->function</p>')
  })

  it('useObchodAkJe: bez providera null, s providerom obchod', () => {
    function Ma() {
      return <p>{useObchodAkJe() === null ? 'bez' : 's obchodom'}</p>
    }
    const obchod = vytvorObchod({ rozpocet: VZOR, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(VZOR) }, { ulozit: async () => ({ ok: true, verzie: {} }) })
    expect(renderToString(<Ma />)).toBe('<p>bez</p>')
    expect(
      renderToString(
        <ObchodProvider obchod={obchod}>
          <Ma />
        </ObchodProvider>,
      ),
    ).toBe('<p>s obchodom</p>')
  })

  it('bez providera hook zlyhá so zrozumiteľnou hláškou', () => {
    expect(() => renderToString(<Suhrn />)).toThrow('useObchod: komponent nie je vnútri <ObchodProvider>.')
  })
})
