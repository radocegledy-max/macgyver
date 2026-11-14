import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { buttonClass } from './Button'
import { Card } from './Card'
import { Chip } from './Chip'
import { DlazdicaVyberu } from './DlazdicaVyberu'
import { HlavickaObrazovky } from './HlavickaObrazovky'
import { KartaPolozky } from './KartaPolozky'
import { Pole, VyberPola } from './Pole'
import { PoleMnozstva } from './PoleMnozstva'
import { RiadokStavu } from './RiadokStavu'
import { BoxTabulky, TABULKA, Tabulka, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from './Tabulka'
import { TichyBlok } from './TichyBlok'
import { Zaskrtnutie } from './Zaskrtnutie'

/** Prvky dizajnového systému Vzhľadu B (§2): vzhľad, ktorý stavajú ďalšie obrazovky, a ich prístupnosť. */

const nic = () => {}

describe('Button – hlavné / vedľajšie / tiché / + Pridať, 44 a 48 px', () => {
  it('hlavné = plný akcent s textom na akcente, predvolene 44 px, polomer 10 px, 14 px / 700', () => {
    const t = buttonClass()
    expect(t).toContain('bg-accent')
    expect(t).toContain('text-na-akcente')
    expect(t).toContain('min-h-11')
    expect(t).toContain('rounded-xl')
    expect(t).toContain('text-[14px]')
    expect(t).toContain('font-bold')
    // hlavné v spodnej lište 48 px
    expect(buttonClass({ size: 'lg' })).toContain('min-h-12')
  })
  it('vedľajšie biele s rámikom poľa, tiché iba text, + Pridať čiarkovaný rámik s textom akcentom', () => {
    expect(buttonClass({ variant: 'secondary' })).toContain('ramik-pola')
    expect(buttonClass({ variant: 'secondary' })).toContain('bg-card')
    expect(buttonClass({ variant: 'quiet' })).toContain('text-ink-2')
    // tiché tlačidlo nemá plochu (iba pri prejdení myšou)
    expect(buttonClass({ variant: 'quiet' }).split(' ').filter((t) => t.startsWith('bg-'))).toEqual([])
    const pridat = buttonClass({ variant: 'pridat' })
    expect(pridat).toContain('border-dashed border-ramik-2')
    expect(pridat).toContain('text-accent-ink')
    expect(pridat).toContain('font-extrabold')
    // žiadny tieň
    for (const v of ['primary', 'secondary', 'quiet', 'link', 'pridat'] as const) expect(buttonClass({ variant: v })).not.toMatch(/shadow|elev-|tien/)
  })
})

describe('Card, KartaPolozky, DlazdicaVyberu – box s rámikom, vybraný stav 2 px akcentom', () => {
  it('box má rámik a polomer 12 px; vybraný rámik 2 px a plochu vybrany', () => {
    expect(renderToStaticMarkup(<Card>x</Card>)).toMatch(/class="rounded-card [^"]*bg-card ramik"/)
    expect(renderToStaticMarkup(<Card vybrana>x</Card>)).toContain('bg-vybrany ramik-vybrany')
  })

  it('karta položky (doterajšia): zástupná plocha, nadpis, údaje, cena / MJ a činy dole', () => {
    const html = renderToStaticMarkup(
      <KartaPolozky obrazok nazov="Dlažba" udaje="RAKO · 600 × 600 mm" cena="33,22 €" jednotka="m²" vybrana>
        <button type="button">Pridať</button>
      </KartaPolozky>,
    )
    expect(html).toContain('ramik-vybrany')
    expect(html).toContain('<h3 class="text-[15px] font-bold leading-snug">Dlažba</h3>')
    expect(html).toContain('<span class="text-lg font-extrabold">33,22 €</span><span class="text-sm text-ink-2"> / m²</span>')
    expect(html).toContain('<div class="mt-auto"><button type="button">Pridať</button></div>')
  })

  it('dlaždica výberu: aria-pressed, ilustrácia bez alt, vybraná = plocha vybrany a plné zaškrtnutie, nevybraná = prázdne', () => {
    const vybrana = renderToStaticMarkup(<DlazdicaVyberu nazov="Podlaha" obrazok="/assets/ikony/ikona-05.webp" popis="5 položiek" vybrana onClick={nic} />)
    expect(vybrana).toMatch(/^<button type="button" aria-pressed="true" class="[^"]*bg-vybrany ramik-vybrany/)
    expect(vybrana).toContain('<img src="/assets/ikony/ikona-05.webp" alt=""')
    expect(vybrana).toContain('5 položiek')
    expect(vybrana).toMatch(/aria-hidden="true" class="absolute right-2.5 top-2.5 grid size-\[22px\] [^"]*rounded-\[7px\][^"]*bg-accent text-na-akcente"><svg/)
    const nevybrana = renderToStaticMarkup(<DlazdicaVyberu nazov="Podlaha" vybrana={false} onClick={nic} />)
    expect(nevybrana).toContain('aria-pressed="false"')
    expect(nevybrana).toContain('bg-card ramik')
    expect(nevybrana).toMatch(/shadow-\[inset_0_0_0_1.5px_var\(--color-zaskrtnutie\)\]"><\/span>/)
  })
})

describe('Pole a VyberPola – štítok, chyba a nápoveda', () => {
  it('štítok (label for) je prístupný názov bez nápovedy a chyby; chyba nastaví aria-invalid a popis; box 44 px', () => {
    const html = renderToStaticMarkup(<Pole id="n" popis="Názov zákazky" chyba="Zadajte názov zákazky." value="" onChange={nic} />)
    expect(html).toMatch(/^<span class="flex flex-col gap-1\.5 text-sm font-bold text-ink"><label for="n">Názov zákazky<\/label>/)
    // chyba je mimo štítku – nevstupuje do prístupného názvu poľa
    expect(html.indexOf('</label>')).toBeLessThan(html.indexOf('Zadajte názov zákazky.'))
    expect(html).toContain('aria-invalid="true" aria-describedby="n-chyba"')
    expect(html).toContain('<span id="n-chyba" class="text-sm font-semibold text-error">Zadajte názov zákazky.</span>')
    expect(html).toContain('ramik-pola')
    expect(html).toContain('min-h-11')
    // na mobile 16 px (iOS nezväčší stránku), od 768 px 14 px
    expect(html).toContain('text-[16px]')
    expect(html).toContain('md:text-base')
  })
  it('nápoveda bez chyby; jednotka vpravo; výber so zobáčikom', () => {
    const html = renderToStaticMarkup(<Pole id="p" popis="Plocha stien" napoveda="Nepovinné." jednotka="m²" value="" onChange={nic} />)
    expect(html).toContain('aria-describedby="p-napoveda"')
    expect(html).not.toContain('aria-invalid')
    expect(html).toContain('>m²</span>')
    const vyber = renderToStaticMarkup(
      <VyberPola id="s" popis="Stav" value="a" onChange={nic}>
        <option value="a">A</option>
      </VyberPola>,
    )
    expect(vyber).toContain('<select id="s"')
    expect(vyber).toContain('appearance-none')
  })
})

describe('Zaskrtnutie – natívny checkbox 22 px s cieľom 44 px', () => {
  it('checkbox s prístupným názvom a stavom v obale 44 px (vzhľad 22 px / 7 px dáva globals.css každému checkboxu)', () => {
    const html = renderToStaticMarkup(<Zaskrtnutie popis="Penetrovanie maliarske, steny" checked onChange={nic} rz="vyber" />)
    expect(html).toBe('<label class="inline-grid size-11 shrink-0 cursor-pointer place-items-center has-[:disabled]:cursor-default"><input type="checkbox" aria-label="Penetrovanie maliarske, steny" data-rz="vyber" checked=""/></label>')
    const vypnute = renderToStaticMarkup(<Zaskrtnutie popis="X" checked={false} onChange={nic} disabled />)
    expect(vypnute).toContain('disabled=""')
    expect(vypnute).not.toContain('checked=""')
  })
})

describe('PoleMnozstva – číslo a jednotka v rámiku (náhrada Steppera)', () => {
  it('pole s prístupným názvom, kľúčom skoku a MJ; obrys upozornenia bez množstva; iba na čítanie text', () => {
    const html = renderToStaticMarkup(<PoleMnozstva kluc="q:1" hodnota="72,80" mj="m²" nazov="Penetrovanie" bezMnozstva={false} readOnly={false} onKrok={nic} onPotvrd={nic} />)
    expect(html).toMatch(/^<label class="inline-flex h-11 [^"]*rounded-xl bg-card px-3 [^"]*ramik-pola">/)
    expect(html).toContain('<span class="sr-only">Množstvo (m²) – Penetrovanie</span>')
    expect(html).toMatch(/<input type="text" inputMode="decimal" [^>]*data-k="q:1" placeholder="—" class="[^"]*font-bold[^"]*\[field-sizing:content\][^"]*" value="72,80"\/>/)
    expect(html).toContain('<span class="shrink-0 text-base text-ink-2">m²</span>')
    const bez = renderToStaticMarkup(<PoleMnozstva kluc="q:2" hodnota="" mj="ks" nazov="X" bezMnozstva readOnly={false} onKrok={nic} onPotvrd={nic} />)
    expect(bez).toContain('shadow-[inset_0_0_0_2px_var(--color-warn)]')
    const citanie = renderToStaticMarkup(<PoleMnozstva kluc="q:3" hodnota="2" mj="ks" nazov="X" bezMnozstva={false} readOnly onKrok={nic} onPotvrd={nic} />)
    expect(citanie).not.toContain('<input')
    expect(citanie).toContain('<span class="font-bold num">2</span><span class="text-ink-2">ks</span>')
  })
})

describe('Tabulka – box, hlavička 11 px / 800, oddeľovač riadkov, čísla vpravo', () => {
  it('<table> s názvom v boxe s vodorovným posunom; hlavička, vybraný riadok, číslo vpravo', () => {
    const html = renderToStaticMarkup(
      <Tabulka nazov="Zákazky" minSirka={720} pata={<button type="button">+ Vlastná položka</button>}>
        <TabulkaHlavicka>
          <TabulkaStlpec>Zákazka</TabulkaStlpec>
          <TabulkaStlpec cislo>Suma</TabulkaStlpec>
        </TabulkaHlavicka>
        <tbody>
          <TabulkaRiadok vybrany data-x="1">
            <TabulkaBunka>Byt</TabulkaBunka>
            <TabulkaBunka cislo>1 160,83 €</TabulkaBunka>
          </TabulkaRiadok>
        </tbody>
      </Tabulka>,
    )
    // skutočný rámik (border) – inset `ramik` by prekryla plocha hlavičky a vybraného riadku; relative drží sr-only v posune
    expect(html).toMatch(/^<div class="relative overflow-hidden rounded-card border border-line bg-card"><div class="overflow-x-auto overscroll-x-contain"><div style="min-width:720px"><table aria-label="Zákazky"/)
    expect(html).toContain('<tr class="border-b border-line bg-hlavicka stitok-stlpca text-ink-2">')
    expect(html).toContain('<th scope="col" class="px-4 py-2.5 font-extrabold first:pl-5 last:pr-5 text-right">Suma</th>')
    expect(html).toMatch(/<tr class="border-t border-line-2 first:border-t-0 [^"]*bg-vybrany" data-x="1">/)
    expect(html).toContain('text-right num whitespace-nowrap">1 160,83 €</td>')
    expect(html).toMatch(/<div class="flex flex-wrap gap-1 border-t border-line-2 px-3 py-1.5"><button type="button">\+ Vlastná položka<\/button><\/div><\/div>$/)
  })
  it('mriežka: BoxTabulky s posúvaným regiónom ako zastávkou Tab (bez ovládacích prvkov) a triedy riadkov', () => {
    const html = renderToStaticMarkup(<BoxTabulky zastavka="Položky">x</BoxTabulky>)
    expect(html).toContain('role="region" aria-label="Položky" tabindex="0"')
    expect(TABULKA.hlavicka).toContain('bg-hlavicka')
    expect(TABULKA.riadok).toContain('border-line-2')
    expect(TABULKA.cislo).toContain('text-right')
  })
})

describe('Chip – štítky stavov', () => {
  it('akcent, úspech, upozornenie, chyba, neutrálny: 12 px / 800, polomer 8 px', () => {
    expect(renderToStaticMarkup(<Chip tone="accent">z výmery</Chip>)).toContain('rounded-lg px-2 py-0.5 text-xs font-extrabold bg-accent-soft text-accent-ink">z výmery</span>')
    expect(renderToStaticMarkup(<Chip tone="uspech">schválená</Chip>)).toContain('bg-profit-soft text-profit')
    expect(renderToStaticMarkup(<Chip tone="upozornenie">odoslaná</Chip>)).toContain('bg-warn-soft text-warn-ink')
    expect(renderToStaticMarkup(<Chip tone="chyba">chyba</Chip>)).toContain('bg-error-soft text-error')
    expect(renderToStaticMarkup(<Chip>mimo cenníka</Chip>)).toContain('bg-card-2 text-ink-2')
  })
})

describe('HlavickaObrazovky, TichyBlok, RiadokStavu', () => {
  it('nadpis obrazovky je h1 30 px / 800 s vetou a akciami vedľa; mimo rámu bez nástrojov, kontext ako tichý riadok', () => {
    const html = renderToStaticMarkup(<HlavickaObrazovky nadtitul="09 Batérie · krok 3 z 7" nadpis="WC – čo pôjde do ponuky?" popis="Veta." akcie={<button type="button">Nová</button>} />)
    expect(html).toContain('<div class="mb-1 text-[13px] font-medium text-ink-2">09 Batérie · krok 3 z 7</div>')
    expect(html).toContain('<h1 class="text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink">WC – čo pôjde do ponuky?</h1>')
    expect(html).toContain('<p class="mt-1.5 text-base font-medium text-ink-2">Veta.</p>')
    expect(html).toContain('<button type="button">Nová</button>')
    expect(html).not.toContain('data-rz="nastroje-ramu"')
    // bez kontextu mimo rámu nie je prvý riadok vôbec (prihlásenie)
    expect(renderToStaticMarkup(<HlavickaObrazovky nadpis="Prihlásenie" />)).toMatch(/^<header><div class="mt-1"><div class="min-w-0"><h1/)
  })
  it('tichý blok je box s rámikom; s ikonou akcentová dlaždica 40 px; riadok stavu je vždy role="status"', () => {
    expect(renderToStaticMarkup(<TichyBlok>x</TichyBlok>)).toBe('<div class="rounded-card bg-card px-[18px] py-4 ramik">x</div>')
    const zostava = renderToStaticMarkup(
      <TichyBlok ikona="vrstvy">
        <p>Hotová zostava</p>
      </TichyBlok>,
    )
    expect(zostava).toMatch(/^<div class="flex flex-wrap items-center gap-3.5 rounded-card bg-card [^"]*ramik"><span aria-hidden="true" class="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink"><svg/)
    expect(renderToStaticMarkup(<RiadokStavu hlasenie={null} />)).toBe('<div role="status"></div>')
    expect(renderToStaticMarkup(<RiadokStavu hlasenie={{ druh: 'chyba', text: 'Nepodarilo sa.' }} />)).toContain('bg-error-soft text-error')
  })
})
