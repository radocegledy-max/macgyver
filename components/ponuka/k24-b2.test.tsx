import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RiadokStavu } from '@/components/ui/RiadokStavu'
import { KontrolaPonuky } from './KontrolaPonuky'

/**
 * Kolo k24 (balík B2, a-A1): Kontrola pred odoslaním menuje miestnosti rovnakého druhu bez vecí ako tichý bod s činom
 * „Pridať to isté aj do …“ (nebrzdí „Ponuka je pripravená“); oznam po štarte má ten istý čin pred Vrátiť (`dalsia`).
 */
const nic = () => {}
const DRUH = { kluc: 'zdravotechnika', oznacenie: '03 Zdravotechnika', text: 'Kúpeľňa 2 a WC 2 nemajú to, čo Kúpeľňa a WC: WC závesné, Umývadlo a Sprchový kút.', cin: 'Pridať to isté aj do miestností Kúpeľňa 2 a WC 2' }

describe('Kontrola pred odoslaním – miestnosti rovnakého druhu (a-A1)', () => {
  it('tichý bod s činom; „Ponuka je pripravená“ ostáva (bod nebrzdí)', () => {
    const h = renderToStaticMarkup(<KontrolaPonuky brzdy={[]} hlavicka={[]} upravy admin={false} firmaId="f" onBrzda={nic} onKlient={nic} druhy={[DRUH]} onDruh={nic} />)
    expect(h).toContain('data-stav="pripravena"')
    expect(h).toContain('Ponuka je pripravená.')
    expect(h).toContain('aria-label="Odporúčanie pred odoslaním"')
    expect(h).toContain('data-nalez="zdravotechnika"')
    expect(h).toContain('03 Zdravotechnika:</span> Kúpeľňa 2 a WC 2 nemajú to, čo Kúpeľňa a WC')
    expect(h).toMatch(/data-rz="cin-druh"[^>]*>Pridať to isté aj do miestností Kúpeľňa 2 a WC 2</)
  })

  it('bez úprav (Čitateľ) a bez bodov sa tichý zoznam nekreslí; bez obsluhy bez tlačidla', () => {
    expect(renderToStaticMarkup(<KontrolaPonuky brzdy={[]} hlavicka={[]} upravy={false} admin={false} firmaId="f" onBrzda={nic} onKlient={nic} druhy={[DRUH]} />)).not.toContain('zdravotechnika')
    expect(renderToStaticMarkup(<KontrolaPonuky brzdy={[]} hlavicka={[]} upravy admin={false} firmaId="f" onBrzda={nic} onKlient={nic} />)).not.toContain('Odporúčanie pred odoslaním')
    expect(renderToStaticMarkup(<KontrolaPonuky brzdy={[]} hlavicka={[]} upravy admin={false} firmaId="f" onBrzda={nic} onKlient={nic} druhy={[DRUH]} />)).not.toContain('cin-druh')
  })
})

describe('oznam s dvoma činmi (a-A1 – „Pridať to isté aj do …“ · Vrátiť)', () => {
  it('čin oznamu pred Vrátiť; bez neho iba Vrátiť ako doteraz', () => {
    const h = renderToStaticMarkup(
      <RiadokStavu hlasenie={{ druh: 'ok', text: 'Nastavené: Kompletná zdravotechnika bytu.', akcia: { text: 'Vrátiť', onClick: nic }, dalsia: { text: 'Pridať to isté aj do miestností Kúpeľňa 2 a WC 2', onClick: nic, rz: 'pridat-to-iste' } }} />,
    )
    expect(h).toMatch(/data-rz="pridat-to-iste"[^>]*>Pridať to isté aj do miestností Kúpeľňa 2 a WC 2<\/button><button[^>]*>Vrátiť<\/button>/)
    const bez = renderToStaticMarkup(<RiadokStavu hlasenie={{ druh: 'ok', text: 'Odobraté', akcia: { text: 'Vrátiť', onClick: nic } }} />)
    expect(bez.match(/<button/g)).toHaveLength(1)
    expect(bez).toContain('ml-auto inline-flex')
  })
})
