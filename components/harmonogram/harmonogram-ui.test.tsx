import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PREDVOLENE_PROFESIE, vypocitajHarmonogram, vzorovyHarmonogramInterier, zostavMesiaceKalendara } from '@/lib/harmonogram'
import { EditorEtap } from './EditorEtap'
import { KalendarHarmonogramu } from './KalendarHarmonogramu'

describe('UI Harmonogramu prác – kalendár a tabuľka nadväzností', () => {
  const harmonogram = vzorovyHarmonogramInterier('2027-02-22')
  const vypocet = vypocitajHarmonogram(harmonogram, PREDVOLENE_PROFESIE)
  const mesiace = zostavMesiaceKalendara(vypocet, true)

  it('KalendarHarmonogramu vykreslí oba mesiace (FEBRUÁR, MAREC), profesie aj poznámku v papierovom bloku', () => {
    const html = renderToStaticMarkup(
      <KalendarHarmonogramu
        mesiace={mesiace}
        nazovZakazky="Rekonštrukcia interiéru detskej izby"
        cisloZakazky="2027-001"
        klient="Byt č.23, 3NP"
        adresa="Košická 22, Bratislava"
        poznamka={harmonogram.poznamka}
        zvyraznenaProfesia={null}
      />,
    )
    expect(html).toContain('data-papier=""')
    expect(html).toContain('FEBRUÁR')
    expect(html).toContain('MAREC')
    expect(html).toContain('PREVZATIE STAVBY')
    expect(html).toContain('ODOVZDANIE DIELA')
    expect(html).toContain('STAVBÁRI')
    expect(html).toContain('ELEKTRIKÁRI')
    expect(html).toContain('TAPETÁRI')
    expect(html).toContain('STOLÁRI')
    expect(html).toContain('50. kalendárnom týždni 2026')
    expect(html).toContain('Strana 1 z 2')
    expect(html).toContain('Strana 2 z 2')
  })

  it('EditorEtap zobrazí nadväznosti (Po:, Súbežne:), ikonu konfigurátora a kritickú cestu', () => {
    const html = renderToStaticMarkup(
      <EditorEtap
        etapy={vypocet.etapy}
        upravy
        zvyraznenaProfesia={null}
        onUprav={() => {}}
        onZmenTrvanie={() => {}}
        onPosun={() => {}}
        onZmaz={() => {}}
        onPridaj={() => {}}
      />,
    )
    expect(html).toContain('Súbežne:')
    expect(html).toContain('Po:')
    expect(html).toContain('kritická cesta')
    expect(html).toContain('montáž nábytku')
    expect(html).toContain('ikona-13.webp')
  })
})
