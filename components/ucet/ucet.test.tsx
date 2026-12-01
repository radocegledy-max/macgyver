import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }))
vi.mock('@/components/shell/ThemeProvider', () => ({ useTema: () => ({ tema: 'light', volba: 'system', nastav: () => {}, prepni: () => {} }) }))

import { DvojstupnoveOverenie } from './DvojstupnoveOverenie'
import { FormularPrihlasenia } from './FormularPrihlasenia'
import { FormularZmenyHesla, poleChybyNovehoHesla } from './FormularZmenyHesla'
import { PoleHesla } from './PoleHesla'
import { RamUctu } from './RamUctu'
import { Relacie } from './Relacie'
import { ZmenaHesla } from './ZmenaHesla'

/** Prihlásenie, zmena hesla a Môj účet vo Vzhľade B (§4.8). */

/** zvyšky starého vzhľadu: karty rounded-3xl a elev-card, Sora, farby skupín, sivé 44 px boxy polí, vrhnuté tiene */
const ZAKAZANE = ['rounded-3xl', 'elev-card', 'font-display', 'data-g', 'h-11 items-center gap-1.5 rounded-xl bg-card-2', 'stavba-ink']
const TIEN = /\bshadow-(sm|md|lg|xl|2xl)\b/

describe('RamUctu – tmavý panel s vetou a formulár mimo rámu aplikácie', () => {
  it('slovo MacGyver so znakom nie je odkaz, panel s jednou vetou, prepínač témy je tiché tlačidlo 44 px s názvom', () => {
    const html = renderToStaticMarkup(
      <RamUctu>
        <p>obsah</p>
      </RamUctu>,
    )
    expect(html).toContain('<main class="mx-auto w-full max-w-[432px]')
    // tmavý panel (od 1 024 px) s logom a jednou vetou; vo formulári logo iba na mobile
    expect(html).toMatch(/<aside aria-label="MacGyver" class="hidden [^"]*bg-panel[^"]*lg:flex">/)
    expect(html).toContain('Rozpočty a ponuky rekonštrukcií – od výmer po PDF.')
    expect(html.match(/>MacGyver<\/span>/g)).toHaveLength(2)
    expect(html).toContain('by Správcovia')
    expect(html).toMatch(/<svg aria-hidden="true"[^>]*viewBox="0 0 240 240"/)
    expect(html).toMatch(/<span class="inline-flex items-center gap-2\.5 text-ink min-h-11 lg:hidden">/)
    expect(html).not.toContain('<a ')
    expect(html).toContain('aria-label="Prepnúť na tmavý režim"')
    expect(html).toContain('size-11')
  })
})

describe('FormularPrihlasenia – nadpis, jedna veta, dve polia a jedno hlavné tlačidlo', () => {
  it('h1 Prihlásenie, e-mail a heslo so štítkom nad poľom, čierne tlačidlo cez celú šírku', () => {
    const html = renderToStaticMarkup(<FormularPrihlasenia spat="/" />)
    expect(html).toMatch(/<h1[^>]*>Prihlásenie<\/h1>/)
    expect(html).toContain('<span id="prihlasenie-popis">Prihláste sa svojím e-mailom a heslom.</span>')
    expect(html).toContain('autoComplete="username"')
    expect(html).toMatch(/<span class="flex flex-col gap-1.5 text-sm font-bold text-ink"><label for="[^"]+">E-mail<\/label>/)
    expect(html).toMatch(/<label for="[^"]+" class="text-sm font-bold text-ink">Heslo<\/label>/)
    expect(html).toMatch(/<button type="submit" class="[^"]*min-h-12 w-full[^"]*bg-accent[^"]*">Prihlásiť sa<\/button>/)
    expect(html.match(/bg-accent /g)).toHaveLength(1)
    expect(html).toContain('role="status"')
    for (const z of ZAKAZANE) expect(html).not.toContain(z)
    expect(html).not.toMatch(TIEN)
  })
})

describe('PoleHesla – pole 44 px s tlačidlom Zobraziť / Skryť', () => {
  it('štítok for, typ password, tlačidlo 44 px s menom poľa v názve', () => {
    const html = renderToStaticMarkup(<PoleHesla id="h" popis="Nové heslo" name="nove" napoveda="Aspoň 12 znakov." />)
    expect(html).toContain('<label for="h" class="text-sm font-bold text-ink">Nové heslo</label>')
    expect(html).toContain('type="password"')
    expect(html).toContain('aria-describedby="h-napoveda"')
    expect(html).toContain('min-h-11')
    expect(html).toMatch(/<button type="button" aria-controls="h" aria-label="Zobraziť heslo – Nové heslo" class="[^"]*min-h-11 min-w-11[^"]*">Zobraziť<\/button>/)
  })

  it('chyba nahradí nápovedu: aria-invalid, hláška pod poľom', () => {
    const html = renderToStaticMarkup(<PoleHesla id="h" popis="Nové heslo znova" chyba="Heslá sa nezhodujú." napoveda="x" />)
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="h-chyba"')
    expect(html).toContain('<span id="h-chyba" class="text-sm font-semibold text-error">Heslá sa nezhodujú.</span>')
    expect(html).not.toContain('h-napoveda')
  })
})

describe('FormularZmenyHesla', () => {
  it('chyba nového hesla pri správnom poli: dĺžka a zhoda so súčasným → nové heslo, nezhoda → znova', () => {
    expect(poleChybyNovehoHesla('kratke', 'kratke')).toBe('nove')
    expect(poleChybyNovehoHesla('Dlhe-nove-heslo-2026', 'Ine-heslo-2026-xyz')).toBe('znova')
    expect(poleChybyNovehoHesla('Dlhe-nove-heslo-2026', 'Dlhe-nove-heslo-2026')).toBe('nove')
  })

  it('vynútená: dočasné heslo, jedno hlavné tlačidlo cez celú šírku, bez voľby ostatných zariadení', () => {
    const html = renderToStaticMarkup(<FormularZmenyHesla vynutena />)
    expect(html).toContain('>Dočasné heslo</label>')
    expect(html).toMatch(/<button type="submit" class="[^"]*w-full[^"]*bg-accent[^"]*">Nastaviť heslo a pokračovať<\/button>/)
    expect(html).not.toContain('ostatných zariadení')
  })

  it('v Mojom účte: súčasné heslo, voľba odhlásiť ostatné (zapnutá), hlavné tlačidlo (iné na stránke nie je) a tiché Zrušiť', () => {
    const html = renderToStaticMarkup(<FormularZmenyHesla vynutena={false} />)
    expect(html).toContain('>Súčasné heslo</label>')
    expect(html).toMatch(/<input type="checkbox"[^>]*checked=""\/>Odhlásiť sa aj z ostatných zariadení/)
    expect(html).toMatch(/<button type="submit" class="[^"]*bg-accent [^"]*">Uložiť nové heslo<\/button>/)
    expect(html.match(/bg-accent /g)).toHaveLength(1)
    expect(html).toContain('>Zrušiť</button>')
  })

  it('Môj účet: formulár je zbalený za tlačidlom „Zmeniť heslo“', () => {
    const html = renderToStaticMarkup(<ZmenaHesla />)
    expect(html).toMatch(/<button type="button" class="[^"]*ramik-pola[^"]*">Zmeniť heslo<\/button>/)
    expect(html).not.toContain('type="password"')
  })
})

describe('Môj účet – zariadenia a dvojstupňové overenie', () => {
  const relacie = [
    { id: 'a', aktualna: true, prehliadac: 'Chrome · Linux', ip: '10.0.0.1', posledna: '13. 11. 2026 10:00' },
    { id: 'b', aktualna: false, prehliadac: 'Safari · iOS', ip: '10.0.0.2', posledna: '12. 11. 2026 08:00' },
  ]

  it('tabuľka (hlavička so štítkami stĺpcov, riadky s oddeľovačom, aktuálne zariadenie vybrané), odhlásenie z ostatných', () => {
    const html = renderToStaticMarkup(<Relacie relacie={relacie} />)
    expect(html).toContain('<table aria-label="Prihlásené zariadenia"')
    expect(html).toMatch(/<thead><tr class="[^"]*bg-hlavicka stitok-stlpca/)
    expect(html.match(/<th scope="col"/g)).toHaveLength(3)
    expect(html.match(/<tr class="[^"]*border-t border-line-2/g)).toHaveLength(2)
    expect(html).toMatch(/<tr class="[^"]*bg-vybrany" data-relacia="aktualna">/)
    expect(html).toContain('toto zariadenie')
    expect(html).toMatch(/<button type="button" class="[^"]*ramik-pola[^"]*">Odhlásiť z ostatných zariadení<\/button>/)
  })

  it('bez iných zariadení je „Odhlásiť z ostatných zariadení“ neaktívne', () => {
    expect(renderToStaticMarkup(<Relacie relacie={relacie.slice(0, 1)} />)).toMatch(/disabled="">Odhlásiť z ostatných zariadení/)
  })

  it('2FA vypnuté: veta a jedno vedľajšie tlačidlo; zapnuté: nové záložné kódy a tiché Vypnúť', () => {
    const vyp = renderToStaticMarkup(<DvojstupnoveOverenie zapnute={false} />)
    expect(vyp).toContain('Vypnuté. Okrem hesla')
    expect(vyp).toMatch(/data-akcia="zapnut"[^>]*>Zapnúť dvojstupňové overenie<\/button>/)
    const zap = renderToStaticMarkup(<DvojstupnoveOverenie zapnute />)
    expect(zap).toContain('Zapnuté.')
    expect(zap).toMatch(/ramik-pola[^"]*" data-akcia="kody">Nové záložné kódy<\/button>/)
    expect(zap).toMatch(/text-ink-2 hover:bg-card-2 hover:text-ink" data-akcia="vypnut">Vypnúť<\/button>/)
    for (const z of ZAKAZANE) expect(zap + vyp).not.toContain(z)
    expect(zap + vyp).not.toMatch(TIEN)
  })
})
