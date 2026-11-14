import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { Button } from './Button'
import { cielNavratu, cielPasce, Potvrdenie, type CielFocusu } from './Potvrdenie'

const prvok = (meno: string, { pripojeny = true, vypnuty = false } = {}): CielFocusu & { meno: string } => ({
  meno,
  isConnected: pripojeny,
  focus: vi.fn(),
  matches: (s: string) => s === ':disabled' && vypnuty,
})

describe('Potvrdenie – modálny alertdialog (vzhľad doterajších potvrdení)', () => {
  it('rola, aria-modal, názov z otázky a popis z vysvetlenia; tlačidlá v riadku pod textom', () => {
    const html = renderToStaticMarkup(
      <Potvrdenie otazka="Zmazať dodávateľa „Rendl“?" popis="Zmazanie sa nedá vrátiť." onZrus={() => {}} className="mt-3" triedaOtazky="wrap-break-word" rz="potvrdenie">
        <Button size="md" autoFocus>
          Zmazať
        </Button>
        <Button variant="secondary" size="md">
          Zrušiť
        </Button>
      </Potvrdenie>,
    )
    const koren = /^<div ([^>]*)>/.exec(html)?.[1] ?? ''
    expect(koren).toContain('role="alertdialog"')
    expect(koren).toContain('aria-modal="true"')
    expect(koren).toContain('data-rz="potvrdenie"')
    expect(koren).toContain('class="rounded-card bg-warn-soft p-4 text-warn-ink mt-3"')
    const nazov = /aria-labelledby="([^"]+)"/.exec(koren)?.[1]
    const popis = /aria-describedby="([^"]+)"/.exec(koren)?.[1]
    expect(html).toContain(`<p id="${nazov}" class="text-[14px] font-extrabold wrap-break-word">Zmazať dodávateľa „Rendl“?</p>`)
    expect(html).toContain(`<p id="${popis}" class="mt-1 text-sm font-medium">Zmazanie sa nedá vrátiť.</p>`)
    expect(html).toMatch(/<div class="mt-3 flex flex-wrap gap-2"><button[^>]*>Zmazať<\/button><button[^>]*>Zrušiť<\/button><\/div><\/div>$/)
  })

  it('bez vysvetlenia nemá aria-describedby', () => {
    const html = renderToStaticMarkup(
      <Potvrdenie otazka="Odoslať?" onZrus={() => {}}>
        <Button>Odoslať</Button>
      </Potvrdenie>,
    )
    expect(html).not.toContain('aria-describedby')
    expect(html).toContain('class="rounded-card bg-warn-soft p-4 text-warn-ink"')
  })
})

describe('pasca focusu (Tab / Shift+Tab)', () => {
  const [a, b, c] = ['a', 'b', 'c']
  const prvky = [a, b, c]

  it('z posledného Tab na prvý, z prvého Shift+Tab na posledný', () => {
    expect(cielPasce(prvky, c, false)).toBe(a)
    expect(cielPasce(prvky, a, true)).toBe(c)
  })

  it('medzi nimi posun nechá prehliadaču (null)', () => {
    expect(cielPasce(prvky, a, false)).toBeNull()
    expect(cielPasce(prvky, b, false)).toBeNull()
    expect(cielPasce(prvky, b, true)).toBeNull()
    expect(cielPasce(prvky, c, true)).toBeNull()
  })

  it('focus mimo potvrdenia → prvý (Tab) alebo posledný (Shift+Tab); jedno tlačidlo ostáva samo sebou', () => {
    expect(cielPasce(prvky, 'iny', false)).toBe(a)
    expect(cielPasce(prvky, null, true)).toBe(c)
    expect(cielPasce(['x'], 'x', false)).toBe('x')
    expect(cielPasce(['x'], 'x', true)).toBe('x')
    expect(cielPasce([], 'x', false)).toBeNull()
  })
})

describe('návrat focusu po zatvorení', () => {
  const telo = { isConnected: true }

  it('focus spadol na body alebo zmizol → na prvok, ktorý potvrdenie otvoril', () => {
    const otvoril = prvok('Odoslať verziu')
    expect(cielNavratu(telo, telo, otvoril)).toBe(otvoril)
    expect(cielNavratu(null, telo, otvoril)).toBe(otvoril)
    expect(cielNavratu({ isConnected: false }, telo, otvoril)).toBe(otvoril)
  })

  it('prvok, ktorý ho otvoril, zanikol alebo je vypnutý → náhradný cieľ miesta', () => {
    const nahrada = prvok('Zmazať (nové tlačidlo)')
    expect(cielNavratu(telo, telo, prvok('Zmazať', { pripojeny: false }), () => nahrada)).toBe(nahrada)
    expect(cielNavratu(telo, telo, prvok('Odoslať', { vypnuty: true }), () => nahrada)).toBe(nahrada)
    expect(cielNavratu(telo, telo, null, () => nahrada)).toBe(nahrada)
    expect(cielNavratu(telo, telo, null, () => prvok('zanikol', { pripojeny: false }))).toBeNull()
    expect(cielNavratu(telo, telo, null)).toBeNull()
  })

  it('miesto presunulo focus samo (ďalšia sekcia po odstránení, ⋯ po Zrušiť) → nemení ho', () => {
    expect(cielNavratu(prvok('⋯ sekcie'), telo, prvok('Odstrániť sekciu'))).toBeNull()
  })
})
