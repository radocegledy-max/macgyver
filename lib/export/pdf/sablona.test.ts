import { describe, expect, it } from 'vitest'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { zostavHlavicku, zostavPonuku } from '@/lib/klient/zostav'
import { DOLOZKA_PRENESENIA } from '@/lib/klient/zobrazenie'
import { HLAVICKA_VZORU } from '@/lib/testy/ponuka'
import { textHtml } from '@/lib/testy/strazca'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import { cssText, esc, htmlPonuky } from './sablona'

const VZOR = vzorovaZakazka()
const ponuka = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }) as PonukaPreKlienta
const html = htmlPonuky(ponuka, [{ rodina: 'Inter', vaha: 400, podmnozina: 'latin', base64: 'AAAA' }])
const text = textHtml(html).replace(/\s+/g, ' ')

describe('HTML šablóna PDF ponuky', () => {
  it('bez JavaScriptu, bez externých zdrojov, CSP v <meta>, písmo ako data: URI', () => {
    expect(html).not.toMatch(/<script|javascript:|\son[a-z]+=/i)
    expect(html).not.toMatch(/(?:src|href)="(?!data:)/)
    expect(html).not.toMatch(/url\((?!data:)/)
    expect(html).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">`)
    expect(html).toContain('src:url(data:font/woff2;base64,AAAA) format("woff2")')
    expect(html).toMatch(/^<!doctype html>\n<html lang="sk">/)
  })

  it('A4, tlačové okraje, bežiaca hlavička a pätička s číslom strany (okraje @page), na 1. strane bez hlavičky', () => {
    expect(html).toContain('@page{size:A4;margin:18mm 16mm 17mm 16mm;')
    expect(html).toContain('@bottom-right{content:"Strana " counter(page) " z " counter(pages)')
    expect(html).toContain('@top-left{content:"[NÁZOV FIRMY] · Cenová ponuka [ČÍSLO PONUKY]"')
    expect(html).toContain('@bottom-left{content:"IČO [IČO] · DIČ [DIČ] · IČ DPH [IČ DPH]"')
    expect(html).toContain('@page :first{@top-left{content:none}@top-right{content:none}}')
  })

  it('titulná časť so zástupnými textami, dátum a platnosť', () => {
    for (const t of ['[LOGO FIRMY]', '[NÁZOV FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]', '[IČ DPH]', '[KLIENT]', '[ADRESA]', '[ČÍSLO PONUKY]']) {
      expect(text).toContain(t)
    }
    expect(text).toContain(`Dátum vystavenia 12. 11. 2026`)
    expect(text).toContain('Platnosť do 12. 12. 2026')
    expect(html).toContain('<title>Cenová ponuka [ČÍSLO PONUKY] – VZOR – s klimatizáciami</title>')
  })

  it('zhrnutie: moduly, zaokrúhlenie, réžia zvlášť, základ, DPH, s DPH', () => {
    expect(text).toContain(`01 Stavba – práca 8 893,58 €`)
    expect(text).toContain(`Zaokrúhlenie 0,01 €`)
    expect(text).toContain(`Moduly 1 – 17 spolu bez DPH 64 311,21 €`)
    expect(text).toContain(`Režijné náklady 18 Režijné náklady 1 820,00 €`)
    expect(text).toContain(`Spolu bez DPH 66 131,21 € DPH 23 % 15 210,18 € Spolu s DPH 81 341,39 €`)
  })

  it('strana modulu: sekcie, riadky, súčty, poznámky, termín, splátky', () => {
    expect(html.match(/<section class="modul/g)).toHaveLength(18)
    expect(text).toContain('Modul 01 · Stavebné práce a inštalácie Stavba – práca VZOR – s klimatizáciami · verzia 1')
    expect(text).toContain(`Práce búracie 818,64 €`)
    expect(text).toContain(`18 Nivelizácia do hr. 3 mm Výkres 08_01 36,64 m² 7,7916 € 285,48 €`)
    expect(text).toContain(`17 Montáž rozvodov - vzduchotechnika 2 ks — —`)
    expect(text).toContain(`Spolu bez DPH 8 893,58 € DPH 23 % 2 045,53 € Spolu s DPH 10 939,11 €`)
    expect(text).toContain('Poznámky V cene nie je zahrnutý prípadný náter zárubne vchodových dverí. Nivelácia do hrúbky 3 mm.')
    expect(text).toContain(
      `Platobné podmienky 50 % po podpise ZoD – 5 469,55 € 50 % po ukončení prác a podpise preberacieho protokolu – 5 469,56 €`,
    )
    expect(text).not.toContain('Interné upozornenie')
  })

  it('prenesenie daňovej povinnosti: DPH 0 % a doložka (zhrnutie aj každý modul)', () => {
    const p = zostavPonuku({ rozpocet: { ...VZOR, prenesenieDanovejPovinnosti: true }, hlavicka: HLAVICKA_VZORU }) as PonukaPreKlienta
    const t = textHtml(htmlPonuky(p, null)).replace(/\s+/g, ' ')
    expect(t).toContain(`Spolu bez DPH 66 131,21 € DPH 0 % 0,00 € Spolu s DPH 66 131,21 €`)
    expect(t.split(DOLOZKA_PRENESENIA)).toHaveLength(1 + 1 + 18)
    expect(DOLOZKA_PRENESENIA).toContain('prenesenie daňovej povinnosti'.replace('p', 'P'))
    expect(DOLOZKA_PRENESENIA).toContain('§ 69 ods. 12 písm. j) zákona č. 222/2004 Z. z.')
    expect(text).not.toContain(DOLOZKA_PRENESENIA)
  })

  it('ponuka jedného modulu: bez zhrnutia, modul hneď za hlavičkou', () => {
    const p = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, { modul: 'stavba-praca' }) as PonukaPreKlienta
    const h = htmlPonuky(p, null)
    expect(h).not.toContain('class="zhrnutie"')
    expect(h).toContain('<section class="modul prvy-modul"')
    expect(h).toContain('<title>Cenová ponuka [ČÍSLO PONUKY] – Stavba – práca – VZOR – s klimatizáciami</title>')
  })

  it('logo z Nastavení ako data: URI; nepovolený typ alebo obsah → zástupný text; texty escapované', () => {
    const s = (logo: { typ: string; base64: string }) =>
      htmlPonuky(
        {
          ...ponuka,
          hlavicka: zostavHlavicku({ firma: { nazov: 'A & B <s. r. o.>', logo }, zakazka: 'Z "1"', verzia: 2, datum: '2026-11-12' }),
        },
        null,
      )
    expect(s({ typ: 'image/png', base64: 'iVBORw0KGgo=' })).toContain('<img class="logo-obr" src="data:image/png;base64,iVBORw0KGgo=" alt="A &amp; B &lt;s. r. o.&gt;">')
    expect(s({ typ: 'text/html', base64: 'PGgxPg==' })).toContain('<span class="logo">[LOGO FIRMY]</span>')
    expect(s({ typ: 'image/png', base64: '"><script>' })).not.toContain('<script>')
    expect(s({ typ: 'image/png', base64: 'AAAA' })).toContain('<h1>Z &quot;1&quot;</h1>')
    expect(esc(`<a href='x'>&</a>`)).toBe('&lt;a href=&#39;x&#39;&gt;&amp;&lt;/a&gt;')
    expect(cssText('A "B" \\ C\nD')).toBe('"A \\"B\\" \\\\ C D"')
  })
})
