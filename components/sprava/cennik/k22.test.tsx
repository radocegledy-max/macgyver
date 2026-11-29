import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import { ZoznamCennika } from './ZoznamCennika'

/**
 * Cenník – kolo k22 C10: v boxe užšom ako tabuľka (mobil 390) je predajná cena aj pod názvom položky (ako „cena platí
 * od“), v širokom boxe ju skryje container query; položka bez ceny ju nemá.
 */

const nb = (t: string) => t.replace(/[  ]/g, ' ')

function polozka(x: Partial<PolozkaCennika>): PolozkaCennika {
  return {
    id: 'p1',
    kod: null,
    nazov: 'Demontáž parapetných dosiek',
    mj: 'ks',
    popis: '',
    modulKod: 'stavba-praca',
    sekcia: 'Práce búracie',
    udaje: {},
    poradie: 1,
    predvoleneMnozstvo: null,
    predvolenaVazba: null,
    poznamka: '',
    dodavatel: null,
    obrazok: null,
    aktivna: true,
    cena: null,
    buducaCena: null,
    rezim: 'inherit',
    prirazka: '0.2',
    nakupMj: '10',
    predajMj: '12',
    pouzitaVZakazkach: 0,
    pouzitaVZostavach: 0,
    verziaRiadku: 1,
    zmenene: { kedy: '2026-11-12T10:00:00.000Z', kto: null },
    ...x,
  }
}

const zoznam = (polozky: PolozkaCennika[], upravy = true) =>
  nb(renderToStaticMarkup(<ZoznamCennika polozky={polozky} poctySkupin={{}} upravy={upravy} vybrane={new Set()} onVyber={() => undefined} onVyberVsetky={() => undefined} onOtvor={() => undefined} />))

describe('C10 – predaj pod názvom pri úzkej šírke', () => {
  it('predaj / MJ pod názvom, skrytý v boxe od šírky tabuľky (600 px)', () => {
    const h = zoznam([polozka({})])
    expect(h).toMatch(/<span class="[^"]*@min-\[600px\]:hidden[^"]*" data-rz="predaj-uzky">predaj <span[^>]*>12,00 €<\/span> \/ ks<\/span>/)
    // aj Čitateľ (bez úprav) ho vidí
    expect(zoznam([polozka({})], false)).toContain('data-rz="predaj-uzky"')
  })
  it('položka bez ceny ho nemá (štítok „bez ceny“ a „+ Doplniť cenu“ ako doteraz)', () => {
    const h = zoznam([polozka({ rezim: 'bezCeny', nakupMj: null, predajMj: null })])
    expect(h).not.toContain('data-rz="predaj-uzky"')
    expect(h).toContain('bez ceny')
  })
})
