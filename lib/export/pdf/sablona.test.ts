import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { zostavHlavicku, zostavPonuku } from '@/lib/klient/zostav'
import { DOLOZKA_PRENESENIA, VETA_NEPLATITELA } from '@/lib/klient/zobrazenie'
import { HLAVICKA_VZORU } from '@/lib/testy/ponuka'
import { textHtml } from '@/lib/testy/strazca'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import { cssText, esc, FARBY_SKUPIN, htmlPonuky, odhadRiadkovPolozky } from './sablona'

const VZOR = vzorovaZakazka()
const ponuka = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }) as PonukaPreKlienta
const html = htmlPonuky(ponuka, [{ rodina: 'Inter', vaha: 400, podmnozina: 'latin', base64: 'AAAA' }])
const text = textHtml(html).replace(/\s+/g, ' ')

describe('HTML šablóna PDF ponuky', () => {
  it('farby skupín sú tokeny svetlého režimu z app/globals.css (Interiér #0B7D59 podľa R55, jedna farba skupiny všade)', () => {
    const css = readFileSync('app/globals.css', 'utf8')
    const token = (nazov: string) => new RegExp(`\\n  --color-${nazov}: (#[0-9A-F]{6});`).exec(css)?.[1]
    for (const [skupina, f] of Object.entries(FARBY_SKUPIN)) {
      expect({ skupina, ...f }).toEqual({ skupina, g: token(skupina), ink: token(`${skupina}-ink`), soft: token(`${skupina}-soft`) })
    }
    expect(FARBY_SKUPIN.interier.ink).toBe('#0B7D59')
  })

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

  it('ďalšie údaje položky (R54): ako v náhľade – krátke údaje v riadku, popis celý viacriadkový, potom výkres a poznámka', () => {
    expect(text).toContain('Dlažba Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600 · Kód produktu DAK63793 Materiál / popis svetlo béžová 7,56 m²')
    expect(html).toContain('<span class="udaj"><span class="ink3">Miestnosť\u00a0</span>1.02\u00a0· <span class="ink3">Výrobca\u00a0</span>RAKO\u00a0· ')
    expect(html).toContain('<span class="udaj popis"><span class="ink3">Materiál\u00a0/\u00a0popis\u00a0</span>svetlo béžová</span>')
    expect(html).toContain('.udaj{display:block;margin-top:1px;font-size:8pt;color:#474D63;overflow-wrap:anywhere}')
    // Okná: celý popis (12 riadkov) so zachovanými riadkami
    const popis = VZOR.moduly.find((m) => m.kod === 'okna')?.polozky[0]?.udaje.popis?.trim() ?? ''
    expect(popis.split('\n')).toHaveLength(12)
    expect(html).toContain(`<span class="udaj popis"><span class="ink3">Popis\u00a0</span>${esc(popis)}</span>`)
    // pevné poradie: názov → krátke údaje → popis → výkres · poznámka pre klienta
    const r = ponuka.moduly.find((m) => m.kod === 'vstavany-nabytok')?.sekcie[0]?.polozky[0]
    expect(r?.vykres).toBe('10_01')
    const kratke = r?.udaje.filter((u) => u.pole !== 'popis').map((u) => `${u.popis} ${u.hodnota}`).join(' · ')
    const p = r?.udaje.find((u) => u.pole === 'popis')
    expect(kratke && p).toBeTruthy()
    const sPoznamkou = { ...ponuka, moduly: ponuka.moduly.map((m) => (m.kod !== 'vstavany-nabytok' ? m : { ...m, sekcie: m.sekcie.map((s, i) => (i !== 0 ? s : { ...s, polozky: s.polozky.map((x, j) => (j === 0 ? { ...x, poznamka: 'Farba podľa vzorkovníka' } : x)) })) })) }
    expect(textHtml(htmlPonuky(sPoznamkou, null)).replace(/\s+/g, ' ')).toContain(`${r?.predmet} ${kratke} ${p?.popis} ${p?.hodnota.replace(/\s+/g, ' ')} Výkres 10_01 · Farba podľa vzorkovníka`)
  })

  it('zalomenie strán: riadok položky sa nedelí; iba veľmi dlhý (≈ pol strany a viac) sa smie rozdeliť', () => {
    expect(html).toContain('table.polozky tr.r{break-inside:avoid}')
    expect(html).toContain('table.polozky tr.r.delitelny{break-inside:auto}')
    expect(html).toContain('.udaj.popis{white-space:pre-line;orphans:3;widows:3}')
    // vo vzorovej zákazke sa nedelí žiadny riadok – ani okno s 12-riadkovým popisom
    const riadky = ponuka.moduly.flatMap((m) => m.sekcie.flatMap((s) => s.polozky))
    const okno = ponuka.moduly.find((m) => m.kod === 'okna')?.sekcie[0]?.polozky[0]
    expect(odhadRiadkovPolozky(okno as NonNullable<typeof okno>)).toBeGreaterThan(12)
    expect(Math.max(...riadky.map(odhadRiadkovPolozky))).toBeLessThan(30)
    expect(html).not.toContain('class="r delitelny"')
    // popis so 40 riadkami: riadok sa smie rozdeliť (inak by odskočil celý a nechal prázdnu stranu)
    const dlhy = Array.from({ length: 40 }, (_, i) => `Pole ${i + 1}: otváravo-sklopné`).join('\n')
    const sDlhym = {
      ...ponuka,
      moduly: ponuka.moduly.map((m) =>
        m.kod !== 'okna' ? m : { ...m, sekcie: m.sekcie.map((s) => ({ ...s, polozky: s.polozky.map((r, i) => (i === 0 ? { ...r, udaje: [{ pole: 'popis' as const, popis: 'Popis', hodnota: dlhy }] } : r)) })) },
      ),
    }
    expect(htmlPonuky(sDlhym, null).match(/class="r delitelny"/g)).toHaveLength(1)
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

  it('firma, ktorá nie je platiteľ DPH (kolo k10): jedna suma Spolu a veta pod ňou, bez DPH, bez doložky, bez IČ DPH', () => {
    const hlavicka = zostavHlavicku({ firma: { nazov: 'Malá firma', icDph: '' }, zakazka: 'Z', verzia: 1, datum: '2026-11-12', platitelDph: false })
    const p = zostavPonuku({ rozpocet: { ...VZOR, prenesenieDanovejPovinnosti: true }, hlavicka, platitelDph: false }) as PonukaPreKlienta
    const h = htmlPonuky(p, null)
    const t = textHtml(h).replace(/\s+/g, ' ')
    // zhrnutie + 18 modulov: „Spolu“ a veta, nikde „s DPH“ ani riadok DPH
    expect(t.split(`Spolu 66 131,21 € ${VETA_NEPLATITELA}`)).toHaveLength(2)
    expect(t.split(VETA_NEPLATITELA)).toHaveLength(1 + 1 + 18)
    expect(t).not.toMatch(/s DPH|bez DPH|DPH \d/)
    expect(t).not.toContain(DOLOZKA_PRENESENIA)
    expect(t).toContain('Moduly 1 – 17 spolu')
    expect(h).toContain('<th class="s">Suma</th>')
    // dodávateľ bez IČ DPH: ani riadok, ani zástupný text (aj v pätke strán)
    expect(h).not.toContain('IČ DPH')
  })

  it('ponuka jedného modulu: bez zhrnutia, modul hneď za hlavičkou', () => {
    const p = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, { modul: 'stavba-praca' }) as PonukaPreKlienta
    const h = htmlPonuky(p, null)
    expect(h).not.toContain('class="zhrnutie"')
    expect(h).toContain('<section class="modul prvy-modul"')
    expect(h).toContain('<title>Cenová ponuka [ČÍSLO PONUKY] – Stavba – práca – VZOR – s klimatizáciami</title>')
  })

  it('odberateľ (kolo k9): fyzická osoba bez IČO / DIČ / IČ DPH; firemný odberateľ má každý údaj na vlastnom riadku bez „·“, prázdne sa vynechajú', () => {
    expect(html).toContain('<section><h2>Odberateľ</h2><p class="meno">[KLIENT]</p><p class="adresa">[ADRESA]</p></section>')
    const s = (odberatel: { ico: string; dic: string; icDph: string }) =>
      htmlPonuky(
        { ...ponuka, hlavicka: zostavHlavicku({ firma: {}, klient: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5, 040 01 Košice', odberatel, zakazka: 'Z', verzia: 1, datum: '2026-11-12' }) },
        null,
      )
    // popis a číslo spojené pevnou medzerou
    const nb = (t: string) => t.replace(/ /g, ' ')
    const plny = s({ ico: '87654321', dic: '2020000006', icDph: 'SK2020000006' })
    expect(plny).toContain(
      `<section><h2>Odberateľ</h2><p class="meno">ODBERATEĽ VZOR a. s.</p><p class="adresa">Testovacia 5, 040 01 Košice</p><p>${nb('IČO 87654321')}</p><p>${nb('DIČ 2020000006')}</p><p>${nb('IČ DPH SK2020000006')}</p></section>`,
    )
    // v bloku Odberateľ žiadny oddeľovač (v úzkom stĺpci by „·“ visel na konci riadku); Dodávateľ ostáva „IČO … · DIČ …“
    expect(/<section><h2>Odberateľ<\/h2>.*?<\/section>/s.exec(plny)?.[0]).not.toContain('·')
    expect(plny).toContain('<p>IČO [IČO] · DIČ [DIČ]</p><p>IČ DPH [IČ DPH]</p></section>')
    expect(s({ ico: '87654321', dic: '', icDph: '' })).toContain(`<p class="adresa">Testovacia 5, 040 01 Košice</p><p>${nb('IČO 87654321')}</p></section>`)
    expect(s({ ico: '', dic: '2020000006', icDph: '' })).toContain(`<p class="adresa">Testovacia 5, 040 01 Košice</p><p>${nb('DIČ 2020000006')}</p></section>`)
    expect(s({ ico: '', dic: '', icDph: 'SK2020000006' })).toContain(`<p class="adresa">Testovacia 5, 040 01 Košice</p><p>${nb('IČ DPH SK2020000006')}</p></section>`)
    // údaje odberateľa nie sú v pätičke strán (tá patrí dodávateľovi)
    expect(plny).toContain('@bottom-left{content:"IČO [IČO] · DIČ [DIČ] · IČ DPH [IČ DPH]"')
  })

  it('viacriadková adresa firmy aj odberateľa: riadky ostávajú (pre-line), nezlejú sa do jedného; hlavička a pätička strán bez adresy', () => {
    const h = htmlPonuky(
      {
        ...ponuka,
        hlavicka: zostavHlavicku({
          firma: { nazov: 'Prvá stavebná s. r. o.', adresa: 'Hlavná 1\n811 01 Bratislava', ico: '12345678', dic: '2012345678', icDph: 'SK2012345678' },
          klient: 'ODBERATEĽ VZOR a. s.',
          adresa: 'Testovacia 5\n040 01 Košice',
          zakazka: 'Z',
          verzia: 1,
          datum: '2026-11-12',
        }),
      },
      null,
    )
    expect(h).toContain('.strany p.adresa{white-space:pre-line}')
    expect(h).toContain('<section><h2>Dodávateľ</h2><p class="meno">Prvá stavebná s. r. o.</p><p class="adresa">Hlavná 1\n811 01 Bratislava</p>')
    expect(h).toContain('<section><h2>Odberateľ</h2><p class="meno">ODBERATEĽ VZOR a. s.</p><p class="adresa">Testovacia 5\n040 01 Košice</p>')
    // bežiaca hlavička a pätička strán adresu nemajú (jeden riadok: názov firmy, IČO · DIČ · IČ DPH)
    expect(h).toContain('@top-left{content:"Prvá stavebná s. r. o. · Cenová ponuka [ČÍSLO PONUKY]"')
    expect(h).toContain('@bottom-left{content:"IČO 12345678 · DIČ 2012345678 · IČ DPH SK2012345678"')
    expect(/@page\{[^]*?\n\}/.exec(h)?.[0]).not.toMatch(/Hlavná|Bratislava|Košice/)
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
