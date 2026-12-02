import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FirmaPonuky } from '@/components/ponuka/FirmaPonuky'
import { VyberFirmy } from '@/components/zakazky/VyberFirmy'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/ponuka',
}))

const nic = () => {}

const RSNET: FirmaNaVyber = { id: 'f-1', nazov: 'RSNET s.r.o.', aktivna: true, predvolena: true, platitelDph: true }
const MIMESIS: FirmaNaVyber = { id: 'f-2', nazov: 'MIMESIS NÁBYTOK, s.r.o.', aktivna: true, predvolena: false, platitelDph: false }

describe('Dodávateľ ponuky – výber firmy vždy viditeľný', () => {
  it('VyberFirmy ukáže Dodávateľa ponuky s fajkou aj pri jedinej firme a pre admina pridá odkaz na pridanie ďalšej', () => {
    const html = renderToStaticMarkup(<VyberFirmy firmy={[RSNET]} value="f-1" onVyber={nic} spravaOdkaz />)
    expect(html).toContain('Dodávateľ ponuky')
    expect(html).toContain('RSNET s.r.o.')
    expect(html).toContain('data-zvolena="true"')
    expect(html).toContain('Pridať ďalšiu firmu')
    expect(html).toContain('href="/sprava/firma"')
  })

  it('VyberFirmy pri viacerých firmách ukáže neplatiteľa DPH a odkaz na Číselník firiem', () => {
    const html = renderToStaticMarkup(<VyberFirmy firmy={[RSNET, MIMESIS]} value="f-2" onVyber={nic} spravaOdkaz />)
    expect(html).toContain('RSNET s.r.o.')
    expect(html).toContain('MIMESIS NÁBYTOK, s.r.o.')
    expect(html).toContain('bez DPH')
    expect(html).toContain('Číselník firiem')
  })

  it('FirmaPonuky je vždy viditeľná pri 1 firme (editovateľná aj uzamknutá odoslaná verzia)', () => {
    const otvorena = renderToStaticMarkup(
      <FirmaPonuky
        firmy={[RSNET]}
        firmaId="f-1"
        vystavila={null}
        zakazkaId="z-1"
        verziaRiadku={1}
        cisloVerzie={1}
        menit
        admin
        onHlasenie={nic}
        onZmena={nic}
      />,
    )
    expect(otvorena).toContain('Dodávateľ ponuky')
    expect(otvorena).toContain('RSNET s.r.o.')
    expect(otvorena).toContain('Číselník firiem')

    const odoslana = renderToStaticMarkup(
      <FirmaPonuky
        firmy={[RSNET]}
        firmaId="f-1"
        vystavila="RSNET s.r.o."
        zakazkaId="z-1"
        verziaRiadku={1}
        cisloVerzie={1}
        menit
        onHlasenie={nic}
        onZmena={nic}
      />,
    )
    expect(odoslana).toContain('Dodávateľ ponuky (vystavila)')
    expect(odoslana).toContain('RSNET s.r.o.')
  })
})
