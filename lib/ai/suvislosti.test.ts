import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku } from '@/lib/operacie'
import { polozka, upravPolozku } from '@/lib/testy/data'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { PRAVIDLA, pravidlaModulu, vyhodnotSuvislosti } from './suvislosti'

const noveId = () => 'nova-polozka'

function texty(r: Rozpocet) {
  return vyhodnotSuvislosti(r, 'stavba-praca', { noveId }).map((k) => [k.stav, k.text])
}

describe('kontrola súvislostí – pravidlá ako dáta (bez AI)', () => {
  it('vzorová Stavba: tri pravidlá splnené, sprchovému kútu chýba hydroizolácia (texty podľa dizajnu)', () => {
    expect(texty(vzorovaZakazka())).toEqual([
      ['splnene', 'Stierkovanie má penetráciu'],
      ['splnene', 'Obklad má špárovanie a silikón'],
      ['splnene', 'Dlažba má niveláciu'],
      ['chyba', 'Sprchový kút nemá hydroizoláciu'],
    ])
  })

  it('návrh „Pridať položku“: Hydroizolácia sprchového kúta bez množstva, MJ a ceny na koniec sekcie obkladačských prác', () => {
    const r = vzorovaZakazka()
    const k = vyhodnotSuvislosti(r, 'stavba-praca', { noveId }).find((x) => x.pravidlo === 'sprcha-hydroizolacia')!
    const sekcia = polozka(r, 'stavba-praca', 64).sekciaId
    expect(k.spustace.map((s) => s.predmet)).toEqual(['Osadenie poličiek pod obklad sprch kút 1 ks'])
    expect(k.novyNavrh?.operacie).toEqual([
      {
        typ: 'polozka.pridaj',
        modul: 'stavba-praca',
        sekciaId: sekcia,
        polozka: expect.objectContaining({ id: 'nova-polozka', predmet: 'Hydroizolácia sprchového kúta', mj: '', mnozstvo: null, nakupMj: null, rezim: 'inherit' }),
      },
    ])
    expect(k.novyNavrh?.rozdiel.moduly[0]?.bezCeny).toEqual({ pred: 4, po: 5 })
    const po = aplikujDavku(r, k.novyNavrh!.operacie)
    if (!po.ok) throw new Error('aplikovanie')
    // po pridaní je pravidlo splnené (položka bez množstva → upozornenie)
    expect(texty(po.rozpocet).at(-1)).toEqual(['upozornenie', 'Sprchový kút má hydroizoláciu'])
  })

  it('nájde chýbajúcu penetráciu po jej odstránení (maliarska penetrácia sa neráta)', () => {
    const r = vzorovaZakazka()
    const p = polozka(r, 'stavba-praca', 25)
    const po = aplikujDavku(r, [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: p.id }])
    if (!po.ok) throw new Error('aplikovanie')
    const k = vyhodnotSuvislosti(po.rozpocet, 'stavba-praca', { noveId })[0]!
    expect([k.stav, k.text]).toEqual(['chyba', 'Stierkovanie nemá penetráciu'])
    expect(k.novyNavrh?.operacie[0]).toMatchObject({ typ: 'polozka.pridaj', polozka: { predmet: 'Penetrovanie stien pod stierku' } })
  })

  it('položka mimo súčtu požiadavku nespĺňa; bez množstva je upozornenie; spúšťač mimo súčtu pravidlo nespustí', () => {
    const r = vzorovaZakazka()
    const mimo = upravPolozku(r, 'stavba-praca', 29, { zapocitana: false })
    const k = vyhodnotSuvislosti(mimo, 'stavba-praca', { noveId }).find((x) => x.pravidlo === 'dlazba-nivelizacia')!
    expect(k).toMatchObject({ stav: 'chyba', text: 'Dlažba nemá niveláciu', poznamka: 'Nivelácia je iba v položke mimo súčtu – v ponuke nebude.', novyNavrh: null })

    const bezQ = upravPolozku(r, 'stavba-praca', 62, { mnozstvo: null })
    const s = vyhodnotSuvislosti(bezQ, 'stavba-praca', { noveId }).find((x) => x.pravidlo === 'obklad-sparovanie')!
    expect(s).toMatchObject({ stav: 'upozornenie', text: 'Obklad má špárovanie a silikón', poznamka: 'Silikón nemá zadané množstvo.' })

    const bezSprchy = upravPolozku(r, 'stavba-praca', 64, { zapocitana: false })
    expect(vyhodnotSuvislosti(bezSprchy, 'stavba-praca', { noveId }).map((x) => x.pravidlo)).not.toContain('sprcha-hydroizolacia')
  })

  it('pravidlá platia iba v module Stavba – práca; neznámy modul nič', () => {
    expect(pravidlaModulu('stavba-praca')).toHaveLength(PRAVIDLA.length)
    expect(pravidlaModulu('baterie-sanita-obklad-dlazba-radiatory')).toEqual([])
    expect(vyhodnotSuvislosti(vzorovaZakazka(), 'baterie-sanita-obklad-dlazba-radiatory')).toEqual([])
    expect(vyhodnotSuvislosti(vzorovaZakazka(), 'neexistuje')).toEqual([])
  })
})
