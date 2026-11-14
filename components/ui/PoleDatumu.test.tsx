import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { PoleDatumu } from './PoleDatumu'
import { VyberSuboru } from './VyberSuboru'

const nic = () => {}

describe('PoleDatumu – D. M. RRRR bez ohľadu na jazyk prehliadača', () => {
  it('textové pole so slovenským tvarom, tlačidlo kalendára a skrytý natívny výber dátumu', () => {
    const html = renderToStaticMarkup(<PoleDatumu id="d" value="2026-03-01" min="2026-01-01" max="2026-12-31" onChange={nic} className="mt-1 h-11" triedaPola="text-sm num" />)
    expect(html).toMatch(/<input id="d" type="text" placeholder="D\. M\. RRRR" size="11" autoComplete="off" spellCheck="false" class="[^"]*text-sm num" value="1\. 3\. 2026"\/>/)
    expect(html).toContain('<button type="button" aria-label="Vybrať dátum v kalendári"')
    // natívny type="date" je iba pre kalendár: mimo poradia Tab, skrytý pre čítačky, s hodnotou a hranicami ISO
    expect(html).toMatch(/<input type="date" tabindex="-1" aria-hidden="true" min="2026-01-01" max="2026-12-31" class="pointer-events-none absolute [^"]*opacity-0" value="2026-03-01"\/>/)
    expect(html).toContain('class="relative flex items-center')
    expect(html).not.toContain('aria-invalid')
  })

  it('prázdna hodnota: prázdne pole; neplatný text zo stavu formulára ostane a natívny výber je prázdny', () => {
    expect(renderToStaticMarkup(<PoleDatumu value="" onChange={nic} />)).toMatch(/type="text"[^>]*value=""/)
    const html = renderToStaticMarkup(<PoleDatumu value="31. 2. 2026" onChange={nic} />)
    expect(html).toMatch(/type="text"[^>]*value="31\. 2\. 2026"/)
    expect(html).toMatch(/type="date"[^>]*value=""/)
  })

  it('hláška zvonka: aria-invalid, aria-describedby na hlášku (pred nápovedou) a červený obrys boxu', () => {
    const html = renderToStaticMarkup(<PoleDatumu id="t" value="" onChange={nic} chyba="Termín musí byť platný dátum." aria-describedby="t-n" />)
    expect(html).toContain('aria-invalid="true" aria-describedby="t-chyba t-n"')
    expect(html).toContain('<p id="t-chyba" class="mt-1.5 text-sm font-medium text-error">Termín musí byť platný dátum.</p>')
    expect(html).toContain('ring-2 ring-inset ring-error')
  })

  it('iba na čítanie: pole readOnly, kalendár neaktívny', () => {
    const html = renderToStaticMarkup(<PoleDatumu value="2026-03-01" onChange={nic} readOnly nazovKalendara="Vybrať začiatok v kalendári" />)
    expect(html).toContain('readOnly=""')
    expect(html).toMatch(/<button type="button" disabled="" aria-label="Vybrať začiatok v kalendári"/)
  })
})

describe('VyberSuboru – „Vybrať súbor“ po slovensky, natívne pole v DOM', () => {
  it('natívny input type="file" (vizuálne skrytý, s accept) a stav výberu ako popis', () => {
    const html = renderToStaticMarkup(<VyberSuboru id="s" accept=".xlsx" aria-describedby="s-n" />)
    expect(html).toMatch(/<input accept="\.xlsx" id="s" type="file" aria-describedby="s-n s-stav" class="peer sr-only"\/>/)
    expect(html).toContain('>Vybrať súbor</span>')
    expect(html).toContain('<span id="s-stav" aria-hidden="true" class="min-w-0 truncate">Nie je vybraný žiadny súbor</span>')
    expect(html).toContain('rounded-xl border border-dashed border-ramik-2 bg-card p-1.5')
  })

  it('názov vybraného súboru zvonka; vzhľad hlavného tlačidla bez boxu', () => {
    const html = renderToStaticMarkup(<VyberSuboru id="x" nazovSuboru="cennik-2027.xlsx" vzhlad="hlavne" disabled />)
    expect(html).toContain('>cennik-2027.xlsx</span>')
    expect(html).toContain('rounded-xl bg-accent px-4 text-[14px] font-bold text-na-akcente')
    expect(html).not.toContain('border-dashed')
    expect(html).toContain('disabled=""')
  })
})
