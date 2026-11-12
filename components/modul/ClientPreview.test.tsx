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
    expect(html).toContain('class="mx-auto mt-6 max-w-[940px] rounded-3xl bg-card p-5 elev-card @tab:p-10"')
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
