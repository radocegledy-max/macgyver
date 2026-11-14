import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { PlanSprievodcu as Plan } from '@/lib/ai/typy'
import { MODULY } from '@/lib/moduly'
import { PRAZDNY_FORMULAR } from '@/lib/sprievodca/formular'
import { pohladPlanu, zapnutePodlaPlanu } from '@/lib/sprievodca/plan'

import { Hlaska } from './Hlaska'
import { PlanSprievodcu, type PlanSprievodcuProps } from './PlanSprievodcu'
import { VstupySprievodcu, type VstupySprievodcuProps } from './VstupySprievodcu'

/** AI sprievodca vo Vzhľade B (§4.8): vstupy v boxe, plán v boxoch – konfigurátory ako riadky so zaškrtnutím, výmery ako tabuľka. */

const nic = () => {}
const VYP = new Set(['kovovyroba', 'calunenie', 'klimatizacie'])

function plan(zmeny: Partial<Plan> = {}): Plan {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    ai: true,
    stavAi: { stav: 'ok' },
    oznacenie: 'AI plán – odhad, overiť obhliadkou',
    moduly: MODULY.map((m) => ({ kod: m.kod, cislo: m.cislo, nazov: m.nazov, zapnuty: !VYP.has(m.kod), dovod: `Dôvod ${m.cislo}.` })),
    dovodVyberu: 'Kompletná rekonštrukcia bytu podľa vzorovej zákazky.',
    vymery: [
      { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', hodnota: '141.4', vyraz: null, odhad: true, dovod: 'Steny ≈ plocha × výška × 0,8.' },
      { kod: 'stropy', nazov: 'Plocha stropov', mj: 'm2', hodnota: '68', vyraz: null, odhad: true, dovod: '' },
    ],
    polozky: [],
    odhadSumy: { bezDph: '41234.56', sDph: '50718.51', rozptylPercent: '12.5', min: '36081.24', max: '47419.74', bezCeny: 0, metoda: 'Súčet úvodných položiek vypočítal engine.' },
    rozpocetKlienta: '45000',
    porovnanieSRozpoctom: 'nad',
    kroky: ['Obhliadka a zameranie výmer.'],
    otazky: ['Mení sa dispozícia bytu?', 'Ostávajú pôvodné okná?'],
    upozornenia: [],
    ...zmeny,
  }
}

function vykresliPlan(p: Plan, props: Partial<PlanSprievodcuProps> = {}): string {
  const zapnute = zapnutePodlaPlanu(p)
  return renderToStaticMarkup(
    <PlanSprievodcu
      pohlad={pohladPlanu(p, zapnute)}
      navrhnute={zapnutePodlaPlanu(p)}
      onPrepni={nic}
      nazov="Byt 68 m² – kompletná rekonštrukcia"
      chybaNazvu={null}
      onNazov={nic}
      zaklada={false}
      chybaZalozenia={null}
      onZalozit={nic}
      {...props}
    />,
  )
}

describe('PlanSprievodcu – plán ako hlavný obsah s jedným hlavným činom', () => {
  it('odhad sumy jedným číslom ± rozptyl, rozpočet klienta s porovnaním slovom', () => {
    const html = vykresliPlan(plan())
    expect(html).toMatch(/data-rz="odhad-sumy"[^>]*>41 234,56 € <span[^>]*>± 12,5 %<\/span>/)
    expect(html).toContain('Rozpočet klienta: <span class="font-extrabold text-ink num">45 000,00 €</span>')
    expect(html).toMatch(/data-rz="odhad-sumy" class="text-\[28px\] font-extrabold/)
    expect(html).toContain('odhad s DPH je nad rozpočtom')
  })

  it('bez rozpočtu klienta riadok s rozpočtom nie je', () => {
    expect(vykresliPlan(plan({ rozpocetKlienta: null, porovnanieSRozpoctom: null }))).not.toContain('Rozpočet klienta')
  })

  it('konfigurátory: navrhnuté ako riadky so zaškrtávacím políčkom a dôvodom, ostatné zbalené pod „Ďalšie konfigurátory (3)“', () => {
    const html = vykresliPlan(plan())
    // 15 navrhnutých riadkov je hneď; zbalené riadky sa nevykreslia (Rozbalenie)
    expect(html.match(/type="checkbox"/g)).toHaveLength(15)
    expect(html).toContain('Ďalšie konfigurátory (3)')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-describedby="rz-w-dovod-stavba-praca"')
    expect(html).toContain('<span id="rz-w-dovod-stavba-praca" aria-hidden="true" class="block text-[13px] font-medium text-ink-2">Dôvod 1.</span>')
    // zapnutý konfigurátor = vybraný riadok (plocha `vybrany`) ako v skladaní
    expect(html.match(/<li class="[^"]*bg-vybrany"/g)).toHaveLength(15)
    // číslo konfigurátora dvojmiestne, ako v ponuke
    expect(html).toContain('>01</span>')
    expect(html).not.toContain('Klimatizácie')
  })

  it('všetky konfigurátory navrhnuté → žiadne „Ďalšie konfigurátory“', () => {
    const html = vykresliPlan(plan({ moduly: MODULY.map((m) => ({ kod: m.kod, cislo: m.cislo, nazov: m.nazov, zapnuty: true, dovod: '' })) }))
    expect(html.match(/type="checkbox"/g)).toHaveLength(18)
    expect(html).not.toContain('Ďalšie konfigurátory')
  })

  it('výmery ako tabuľka (názov, odhad vpravo, dôvod); otázky a poradie krokov zbalené', () => {
    const html = vykresliPlan(plan())
    expect(html).toContain('<table aria-label="Výmery podľa plánu"')
    expect(html).toMatch(/<tr class="[^"]*" data-vymera="steny"><td[^>]*><span class="block text-\[15px\] font-bold text-ink">Plocha stien<\/span>/)
    expect(html).toMatch(/<td class="[^"]*text-right num[^"]*">141,40 m²<\/td>/)
    expect(html).toContain('Steny ≈ plocha × výška × 0,8.')
    expect(html).toContain('Otázky na obhliadku (2)')
    expect(html).toContain('Poradie krokov (1)')
    expect(html).not.toContain('Mení sa dispozícia bytu?')
  })

  it('jediné hlavné tlačidlo „Založiť zákazku“, názov zákazky v poli; žiadne farby skupín, tiene ani karty', () => {
    const html = vykresliPlan(plan())
    expect(html.match(/bg-accent /g)).toHaveLength(1)
    expect(html).toMatch(/<button type="submit" class="[^"]*bg-accent [^"]*">Založiť zákazku<\/button>/)
    expect(html).toContain('id="rz-w-nazov"')
    expect(html).toContain('value="Byt 68 m² – kompletná rekonštrukcia"')
    for (const zakazane of ['data-g', '--g', 'elev-', 'font-display', 'rounded-3xl']) expect(html).not.toContain(zakazane)
    expect(html).not.toMatch(/\bshadow-(sm|md|lg|xl|2xl)\b/)
  })

  it('zakladá sa: polia a tlačidlo neaktívne, tichý priebeh; chyba názvu pri poli', () => {
    const html = vykresliPlan(plan(), { zaklada: true, chybaNazvu: 'Zadajte názov zákazky.' })
    expect(html).toContain('Zakladám zákazku…')
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/)
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('Zadajte názov zákazky.')
  })

  it('upozornenia plánu na tichej ploche upozornenia', () => {
    const html = vykresliPlan(plan({ upozornenia: ['PDF výkres sa nepodarilo prečítať.'] }))
    expect(html).toContain('<p class="mt-3 text-sm rounded-xl bg-warn-soft px-3 py-2 font-medium text-warn-ink">PDF výkres sa nepodarilo prečítať.</p>')
  })
})

function vykresliVstupy(props: Partial<VstupySprievodcuProps> = {}): string {
  return renderToStaticMarkup(
    <VstupySprievodcu
      formular={{ ...PRAZDNY_FORMULAR, typ: 'Byt' }}
      chyby={{}}
      chybaSuboru={null}
      nazovPdf={null}
      onZmena={nic}
      onPdf={nic}
      dalsieOtvorene={false}
      onDalsie={nic}
      {...props}
    />,
  )
}

describe('VstupySprievodcu – povinné polia hneď, ostatné za jedným klikom', () => {
  it('zbalené: typ, rozsah, plocha a štandard; ostatné pod „Ďalšie údaje (nepovinné)“', () => {
    const html = vykresliVstupy()
    for (const k of ['typ', 'rozsah', 'plocha', 'standard']) expect(html).toContain(`data-w="${k}"`)
    for (const k of ['vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka', 'pdf']) expect(html).not.toContain(`data-w="${k}"`)
    expect(html).toContain('Ďalšie údaje (nepovinné)')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-required="true"')
  })

  it('rozbalené: ďalšie polia, poznámka a PDF s upozornením, že ich dostane AI', () => {
    const html = vykresliVstupy({ dalsieOtvorene: true })
    for (const k of ['vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka', 'pdf']) expect(html).toContain(`data-w="${k}"`)
    expect(html).toContain('Poznámka a PDF výkres sa posielajú AI asistentovi')
    expect(html).toContain('placeholder="D. M. RRRR"')
  })

  it('návrhy: tlačidlá 44 px s aria-pressed, zvolený návrh má rámik a plochu akcentu (nie farbu skupiny)', () => {
    const html = vykresliVstupy()
    expect(html).toContain('role="group" aria-label="Návrhy – Typ objektu" data-w="navrhy-typ"')
    expect(html).toMatch(/<button type="button" aria-pressed="true" class="[^"]*min-h-11[^"]*bg-vybrany text-accent-ink ramik-vybrany">Byt<\/button>/)
    expect(html).toMatch(/<button type="button" aria-pressed="false" class="[^"]*ramik-pola[^"]*">Rodinný dom<\/button>/)
    expect(html).toContain('<datalist id="rz-w-rozsah-moznosti">')
  })

  it('chyba pri poli: aria-invalid, hláška pod poľom a rámik chyby; PDF s chybou', () => {
    const html = vykresliVstupy({ chyby: { plocha: 'Zadajte plochu v m², napríklad 68.' }, dalsieOtvorene: true, chybaSuboru: 'Súbor nie je PDF.' })
    expect(html).toMatch(/data-w="plocha"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*data-w="plocha"/)
    expect(html).toContain('<span id="rz-w-plocha-chyba" class="text-sm font-semibold text-error">Zadajte plochu v m², napríklad 68.</span>')
    expect(html).toContain('id="rz-w-pdf-chyba"')
  })
})

describe('Hlaska – priebeh tichým textom, upozornenie a chyba na tichej ploche', () => {
  it('tóny', () => {
    expect(renderToStaticMarkup(<Hlaska ton="pracuje">Pripravujem plán…</Hlaska>)).toBe('<p class="mt-3 text-sm px-1 text-ink-2">Pripravujem plán…</p>')
    expect(renderToStaticMarkup(<Hlaska ton="warn">x</Hlaska>)).toContain('bg-warn-soft')
    expect(renderToStaticMarkup(<Hlaska ton="error">x</Hlaska>)).toMatch(/bg-error-soft .*text-error/)
  })
})
