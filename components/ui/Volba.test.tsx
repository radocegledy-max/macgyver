import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ikonaDlazdice, NAZVY_IKON } from './Icon'
import { Prepinac } from './Prepinac'
import { CIP, Volba } from './Volba'

const nic = () => {}

describe('Volba – rádio ako čip (fieldset / legend, šípky natívne)', () => {
  it('natívne rádio skryté v label s tvarom čipu; zvolená = akcentová plocha a rámik; doplnok v názve', () => {
    const h = renderToStaticMarkup(
      <fieldset>
        <legend>Kladenie</legend>
        <Volba name="klad-v1" value="rovno" checked={false} onVyber={nic}>
          Rovno
        </Volba>
        <Volba name="klad-v1" value="diag" checked onVyber={nic} doplnok="+15 %">
          Diagonálne
        </Volba>
      </fieldset>,
    )
    expect(h.match(/<input[^>]*type="radio"[^>]*>/g)).toHaveLength(2)
    expect(h).toContain('name="klad-v1"')
    expect(h).toContain('<input type="radio" class="sr-only" name="klad-v1" checked="" value="diag"/>')
    // zvolený čip: akcentová plocha, rámik akcentom, text accent-ink; nevybraný: biela plocha, rámik poľa
    expect(h).toMatch(/<label data-zvolena="true" class="[^"]*border-accent bg-accent-soft text-accent-ink/)
    expect(h).toMatch(/<label class="[^"]*border-ramik bg-card text-ink/)
    // focus má obrys na celom čipe; cieľ dotyku 44 px (čip 40 px + presah)
    expect(h).toContain('has-[:focus-visible]:outline-2')
    expect(CIP).toContain('min-h-10')
    expect(CIP).toContain('after:-inset-y-[3px]')
    expect(h).toContain('Diagonálne</span><span class="text-xs font-semibold text-ink-2 num text-accent-ink">+15 %</span>')
  })

  it('iba na čítanie: rádio disabled, bez doplnku pri prázdnom texte', () => {
    const h = renderToStaticMarkup(
      <Volba name="f" value="a" checked={false} onVyber={nic} disabled doplnok="">
        30 × 30
      </Volba>,
    )
    expect(h).toContain('disabled=""')
    expect(h).not.toContain('text-xs font-semibold')
  })
})

describe('Prepinac – role="switch" (Apple Switch)', () => {
  it('tlačidlo switch s aria-checked a názvom z textu (aria-labelledby), cieľ 44 px; zapnutý = Apple zelená', () => {
    const zap = renderToStaticMarkup(<Prepinac zapnuty onPrepni={nic} oznacenie="sp-n" />)
    expect(zap).toMatch(/^<button type="button" role="switch" aria-checked="true" aria-labelledby="sp-n"/)
    expect(zap).toContain('size-11')
    expect(zap).toContain('bg-[#34C759]')
    expect(zap).toContain('translate-x-[18px]')
    const vyp = renderToStaticMarkup(<Prepinac zapnuty={false} onPrepni={nic} nazov="Sokel z dlažby" disabled />)
    expect(vyp).toContain('aria-checked="false"')
    expect(vyp).toContain('aria-label="Sokel z dlažby"')
    expect(vyp).toContain('bg-ramik')
    expect(vyp).toContain('disabled=""')
  })
})

describe('Icon – ikony dlaždíc konfigurátora', () => {
  it('ikony z ukážky sú v sade; neznámy názov z definície = kľúč (nastroj)', () => {
    for (const n of ['dlazba', 'obklad', 'valcek', 'buranie', 'kontajner', 'ziarovka', 'upozornenie', 'minus', 'domov', 'kupelna']) expect(NAZVY_IKON).toContain(n)
    expect(ikonaDlazdice('dlazba')).toBe('dlazba')
    expect(ikonaDlazdice('neznama')).toBe('nastroj')
    expect(ikonaDlazdice('toString')).toBe('nastroj')
  })
})
