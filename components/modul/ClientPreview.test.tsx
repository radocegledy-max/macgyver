import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { zostavHlavicku, zostavModulPreKlienta } from '@/lib/klient/zostav'
import { DOLOZKA_PRENESENIA } from '@/lib/klient/zobrazenie'
import { vytvorObchod } from '@/lib/store/obchod'
import { ObchodProvider } from '@/lib/store/react'
import { HLAVICKA_VZORU } from '@/lib/testy/ponuka'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import { verzieRozpoctu } from '@/lib/testy/server'
import { textHtml } from '@/lib/testy/strazca'

vi.mock('@/lib/klient/akcie', () => ({ nahladModuluPreKlienta: vi.fn() }))
const { ClientPreview, NahladPreKlientaVObchode } = await import('./ClientPreview')

const VZOR = vzorovaZakazka()
const text = (html: string) => textHtml(html).replace(/\s+/g, ' ')

describe('ClientPreview (Main:625–660)', () => {
  it('texty dizajnu: hlavička, interné upozornenie, stĺpce, sekcie, súčty, poznámky, termín, platobné podmienky', () => {
    const m = zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, 'stavba-praca')
    if (!m) throw new Error('chýba Stavba')
    const html = renderToStaticMarkup(<ClientPreview modul={m} />)
    const t = text(html)
    expect(t).toContain('[LOGO FIRMY] Cenová ponuka [ČÍSLO PONUKY] Stavba – práca VZOR – s klimatizáciami · verzia 1')
    expect(t).toContain('Interné upozornenie, v PDF nebude: 4 položky bez ceny.')
    expect(t).toContain('Položka Množstvo Cena / MJ Spolu Práce búracie 818,64 €')
    expect(t).toContain('Montáž rozvodov - vzduchotechnika 2 ks — —')
    expect(t).toContain('Spolu bez DPH 8 893,58 € DPH 23 % 2 045,53 € Spolu s DPH 10 939,11 €')
    expect(t).toContain('Termín Termín bude určený vzájomnou dohodou.')
    expect(t).toContain('50 % po podpise ZoD – 5 469,55 €')
    expect(html).toContain('role="status"')
    // pokojný vzhľad Konceptu 3: biela plocha s rámikom, bez tieňa a farieb skupín
    expect(html).toContain('class="mx-auto max-w-[940px] rounded-card bg-card p-5 ramik @tab:p-10 mt-6"')
    expect(html).not.toMatch(/elev-card|data-g=|font-display/)
    expect(html).not.toContain(DOLOZKA_PRENESENIA)
  })

  it('logo z Nastavení, bez upozornení, prenesenie daňovej povinnosti s doložkou, stav načítania', () => {
    const m = zostavModulPreKlienta(
      {
        rozpocet: { ...VZOR, prenesenieDanovejPovinnosti: true },
        hlavicka: zostavHlavicku({ firma: { nazov: 'Firma', logo: { typ: 'image/png', base64: 'AAAA' } }, zakazka: 'Z', verzia: 2, datum: '2026-11-12' }),
      },
      'okna',
    )
    if (!m) throw new Error('chýbajú Okná')
    const html = renderToStaticMarkup(<ClientPreview modul={m} nacitava />)
    expect(html).toContain('<img src="data:image/png;base64,AAAA" alt="Firma"')
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('Interné upozornenie')
    expect(text(html)).toContain(`DPH 0 % 0,00 € Spolu s DPH 2 078,69 € ${DOLOZKA_PRENESENIA}`)
  })

  it('ďalšie údaje položky (R54): krátke údaje v riadku „popis hodnota“ · …, popis celý so zachovanými riadkami, tiché tokeny', () => {
    const m = zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, 'baterie-sanita-obklad-dlazba-radiatory')
    if (!m) throw new Error('chýbajú Batérie')
    const html = renderToStaticMarkup(<ClientPreview modul={m} />)
    expect(text(html)).toContain('Dlažba Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600 · Kód produktu DAK63793 Materiál / popis svetlo béžová')
    // popis poľa tichší (ink-3) než hodnota (ink-2 ako poznámka); dlhý kód bez medzier sa zalomí
    // pevné medzery: popis poľa ostáva pri hodnote („Kód produktu“ sa nerozdelí), bodka pri predchádzajúcej hodnote
    expect(html).toContain(
      '<span class="block text-[13px] text-ink-2 wrap-anywhere"><span class="text-ink-3">Miestnosť\u00a0</span>1.02\u00a0· <span class="text-ink-3">Výrobca\u00a0</span>RAKO\u00a0· ',
    )
    expect(html).toContain('<span class="text-ink-3">Kód\u00a0produktu\u00a0</span>DAK63793</span>')
    expect(html).toContain(
      '<span class="block text-[13px] text-ink-2 wrap-anywhere whitespace-pre-line"><span class="text-ink-3">Materiál\u00a0/\u00a0popis\u00a0</span>svetlo béžová</span>',
    )

    const okna = zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, 'okna')
    const popis = VZOR.moduly.find((x) => x.kod === 'okna')?.polozky[0]?.udaje.popis?.trim() ?? ''
    expect(popis.length).toBeGreaterThan(400)
    // celý popis okna (12 riadkov), nič sa neoreže; riadky ostávajú (whitespace-pre-line)
    expect(renderToStaticMarkup(<ClientPreview modul={okna as NonNullable<typeof okna>} />)).toContain(
      `<span class="text-ink-3">Popis\u00a0</span>${popis.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`,
    )
  })

  it('položka bez údajov sa vykreslí ako doteraz (iba názov, prípadne poznámka)', () => {
    const m = zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, 'stavba-praca')
    if (!m) throw new Error('chýba Stavba')
    const html = renderToStaticMarkup(<ClientPreview modul={m} />)
    expect(m.sekcie.flatMap((s) => s.polozky).every((r) => r.udaje.length === 0)).toBe(true)
    expect(html).toContain('<span class="col-span-2 @tab:col-span-1">Nivelizácia do hr. 3 mm</span>')
    expect(html).not.toContain('wrap-anywhere')
    const sPoznamkou = { ...m, sekcie: [{ ...(m.sekcie[0] as (typeof m.sekcie)[number]), polozky: [{ ...(m.sekcie[0]?.polozky[0] as (typeof m.sekcie)[number]['polozky'][number]), poznamka: 'Pre klienta' }] }] }
    expect(renderToStaticMarkup(<ClientPreview modul={sPoznamkou} />)).toMatch(
      /<span class="col-span-2 @tab:col-span-1">[^<]+<span class="block text-\[13px\] text-ink-2">Pre klienta<\/span><\/span>/,
    )
  })

  it('NahladPreKlientaVObchode: v obchode sa pred načítaním zo servera ukáže tichý stav načítania', () => {
    const obchod = vytvorObchod({ rozpocet: VZOR, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(VZOR) }, { ulozit: async () => ({ ok: true, verzie: {} }) })
    const html = renderToStaticMarkup(
      <ObchodProvider obchod={obchod}>
        <NahladPreKlientaVObchode kod="stavba-praca" />
      </ObchodProvider>,
    )
    expect(html).toContain('aria-busy="true"')
    expect(text(html)).toContain('Načítava sa náhľad pre klienta…')
  })
})
