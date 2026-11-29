import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import type { PolozkaPalety } from '@/lib/paleta'

import { PaletaProvider, useStavPalety, vytvorRegisterPalety } from './PaletaProvider'
import { ThemeProvider, useTema } from './ThemeProvider'

/**
 * Kolo k21 T: hodnoty kontextov rámu sa po hydratácii nemenia (inak React obsah stránky, ktorý server ešte len
 * dostreamoval, nehydratuje, ale vykreslí nanovo – v DOM ostane aj skrytá serverová kópia). Registrácie palety sú preto
 * v registri mimo hodnoty kontextu a tému si zistí až `useTema()`.
 */

const polozka = (id: string): PolozkaPalety => ({ id, tag: '1', nazov: id, druh: 'Test', ciel: { href: '/' } })

describe('register doplnkových položiek palety', () => {
  it('položky v poradí registrácie; bez zmeny to isté pole, odhlásenie a neznámy kľúč', () => {
    const register = vytvorRegisterPalety()
    const prazdne = register.polozky()
    expect(prazdne).toEqual([])
    expect(register.polozky()).toBe(prazdne)

    const zmena = vi.fn()
    const odhlas = register.prihlas(zmena)
    const a = Symbol('a')
    const b = Symbol('b')
    register.registruj(a, [polozka('a1'), polozka('a2')])
    register.registruj(b, [polozka('b1')])
    expect(register.polozky().map((p) => p.id)).toEqual(['a1', 'a2', 'b1'])
    expect(register.polozky()).toBe(register.polozky())
    expect(zmena).toHaveBeenCalledTimes(2)

    // nová registrácia toho istého kľúča nahradí jeho položky na tom istom mieste
    register.registruj(a, [polozka('a3')])
    expect(register.polozky().map((p) => p.id)).toEqual(['a3', 'b1'])
    register.registruj(a, null)
    expect(register.polozky().map((p) => p.id)).toEqual(['b1'])
    expect(zmena).toHaveBeenCalledTimes(4)

    // odhlásenie kľúča, ktorý nie je, nič nezmení ani neohlási
    const pred = register.polozky()
    register.registruj(Symbol('iny'), null)
    expect(register.polozky()).toBe(pred)
    expect(zmena).toHaveBeenCalledTimes(4)

    odhlas()
    register.registruj(b, null)
    expect(register.polozky()).toEqual([])
    expect(zmena).toHaveBeenCalledTimes(4)
  })

  it('paleta na serveri (a pri hydratácii) nemá doplnkové položky', () => {
    function Pocet() {
      const { otvorena, doplnkove } = useStavPalety()
      return <p>{`${otvorena ? 'otvorená' : 'zatvorená'} · ${doplnkove.length}`}</p>
    }
    expect(
      renderToString(
        <PaletaProvider>
          <Pocet />
        </PaletaProvider>,
      ),
    ).toBe('<p>zatvorená · 0</p>')
  })
})

describe('téma z useTema()', () => {
  function Tema() {
    const { tema, volba } = useTema()
    return <p>{`${tema} · ${volba}`}</p>
  }

  it('na serveri (a pri hydratácii) podľa voľby z cookie; „podľa systému“ svetlá', () => {
    expect(
      renderToString(
        <ThemeProvider volba="dark">
          <Tema />
        </ThemeProvider>,
      ),
    ).toBe('<p>dark · dark</p>')
    expect(
      renderToString(
        <ThemeProvider volba="system">
          <Tema />
        </ThemeProvider>,
      ),
    ).toBe('<p>light · system</p>')
  })

  it('mimo ThemeProvider zrozumiteľná chyba', () => {
    expect(() => renderToString(<Tema />)).toThrow('useTema() musí byť vnútri <ThemeProvider>.')
  })
})
