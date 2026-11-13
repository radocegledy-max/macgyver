import { describe, expect, it } from 'vitest'

import type { Polozka, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku } from '@/lib/operacie'
import type { PolozkaKonfiguratora, SekciaKonfiguratora } from '@/lib/sprava/typy'
import { malyRozpocet } from '@/lib/testy/operacie'
import { novaPolozka as polozkaTestu } from '@/lib/testy/tvorba'

import {
  adresaPohladu,
  aktivnyKrok,
  hladajVKrokoch,
  jeOdobratie,
  krokMnozstva,
  krokPolozky,
  krokyVyberu,
  mjPolozky,
  NAZOV_NEZARADENYCH,
  obsahKroku,
  operacieMnozstva,
  pohladZAdresy,
  polozkySekcie,
  pridanieVlastnej,
  pridanieZCennika,
  sekciaPredKrokom,
  stavKroku,
  suhrnKroku,
  vlastnaPolozka,
  zodpovedaDodavatelovi,
} from './vyber'

function polozkaCennika(zmena: Partial<PolozkaKonfiguratora> & { id: string; sekcia: string }): PolozkaKonfiguratora {
  return {
    nazov: 'Položka',
    mj: 'ks',
    udaje: {},
    dodavatel: null,
    predvoleneMnozstvo: null,
    predvolenaVazba: null,
    cena: { nakupMj: '10', cennikovaCena: null, rabat: null },
    kod: null,
    modulKod: 'm1',
    poradie: 0,
    staraCena: false,
    obrazok: null,
    cenaPlatiOd: '2026-01-01',
    rezim: 'inherit',
    nakupMj: '10',
    predajMj: '12',
    ...zmena,
  }
}

function sekciaCennika(nazov: string, polozky: PolozkaKonfiguratora[], zmena: Partial<SekciaKonfiguratora> = {}): SekciaKonfiguratora {
  return { kluc: nazov.trim().toLocaleLowerCase('sk'), nazov, sablonaId: `sab-${nazov}`, nezaradene: false, polozky, ...zmena }
}

const DLAZBA = polozkaCennika({ id: '00000000-0000-4000-8000-0000000000d1', sekcia: 'Prvá', nazov: 'Dlažba', mj: 'm2', udaje: { vyrobca: 'RAKO' }, dodavatel: { id: 'd1', nazov: 'IBV' } })
const SILIKON = polozkaCennika({ id: '00000000-0000-4000-8000-0000000000d2', sekcia: 'Prvá', nazov: 'Silikón', dodavatel: { id: 'd2', nazov: 'SIKO' } })
const VANA = polozkaCennika({ id: '00000000-0000-4000-8000-0000000000d3', sekcia: 'Štvrtá', nazov: 'Vaňa akrylátová', udaje: { vyrobca: 'Sapho' } })
const VOLNA = polozkaCennika({ id: '00000000-0000-4000-8000-0000000000d4', sekcia: '', nazov: 'Doprava' })

/** Cenník modulu m1: Prvá (šablóna, spáruje sa s s1), Štvrtá (šablóna, zákazka ju nemá), nezaradené. */
const CENNIK: SekciaKonfiguratora[] = [
  sekciaCennika('prvá ', [DLAZBA, SILIKON]),
  sekciaCennika('Štvrtá', [VANA]),
  sekciaCennika('', [VOLNA], { kluc: '', sablonaId: null, nezaradene: true }),
]
const CENNIK_PODLA_ID = new Map(CENNIK.flatMap((s) => s.polozky.map((p) => [p.id, p] as const)))

function modul(r: Rozpocet, kod = 'm1') {
  const m = r.moduly.find((x) => x.kod === kod)
  if (!m) throw new Error(`chýba ${kod}`)
  return m
}

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  expect(ops.length).toBeGreaterThan(0)
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

/** Rozpočet, v ktorom má s1 dve položky z cenníka (Dlažba dvakrát) a p1 z inej sekcie cenníka. */
function sVyberom(): Rozpocet {
  const r = malyRozpocet()
  return {
    ...r,
    moduly: r.moduly.map((m) =>
      m.kod !== 'm1'
        ? m
        : {
            ...m,
            polozky: [
              ...m.polozky.map((p): Polozka => (p.id === 'p2' ? { ...p, katalogPolozkaId: '00000000-0000-4000-8000-0000000000d3' } : p)),
              polozkaTestu({ id: 'd1', sekciaId: 's1', poradie: 10, predmet: 'Dlažba', mj: 'm2', katalogPolozkaId: '00000000-0000-4000-8000-0000000000d1' }),
              polozkaTestu({ id: 'd2', sekciaId: 's1', poradie: 11, predmet: 'Dlažba', mj: 'm2', katalogPolozkaId: '00000000-0000-4000-8000-0000000000d1' }),
              polozkaTestu({ id: 'x9', sekciaId: 's1', poradie: 12, predmet: 'Iný modul', katalogPolozkaId: '00000000-0000-4000-8000-0000000000d5' }),
            ],
          },
    ),
  }
}

describe('kroky konfigurátora (sekcie)', () => {
  it('sekcie cenníka v poradí, spárované so sekciami zákazky podľa názvu; potom sekcie zákazky mimo cenníka', () => {
    const kroky = krokyVyberu(CENNIK, modul(malyRozpocet()).sekcie)
    expect(kroky.map((k) => [k.id, k.nazov, k.sekciaId, k.klucCennika])).toEqual([
      ['s:s1', 'prvá ', 's1', 'prvá'],
      ['c:štvrtá', 'Štvrtá', null, 'štvrtá'],
      ['c:', NAZOV_NEZARADENYCH, null, ''],
      ['s:s2', 'Druhá', 's2', null],
      ['s:s3', 'Tretia', 's3', null],
    ])
    expect(kroky[0]?.cennik.map((p) => p.id)).toEqual(['00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2'])
  })

  it('každá sekcia zákazky najviac v jednom kroku – druhá rovnomenná ostane vlastným krokom', () => {
    const sekcie = [
      { id: 'a', nazov: 'Dvere', poradie: 1 },
      { id: 'b', nazov: 'dvere', poradie: 2 },
    ]
    const kroky = krokyVyberu([sekciaCennika('Dvere', [])], sekcie)
    expect(kroky.map((k) => k.id)).toEqual(['s:a', 's:b'])
    expect(kroky[1]?.klucCennika).toBeNull()
  })

  it('nezaradené položky cenníka idú do sekcie „Ostatné“, ak ju zákazka má', () => {
    const kroky = krokyVyberu(CENNIK, [{ id: 'o', nazov: 'Ostatné', poradie: 1 }])
    expect(kroky.find((k) => k.klucCennika === '')?.sekciaId).toBe('o')
  })

  it('bez cenníka (Čitateľ) = sekcie zákazky v ich poradí', () => {
    const kroky = krokyVyberu(null, [
      { id: 'z', nazov: 'Druhá', poradie: 2 },
      { id: 'y', nazov: 'Prvá', poradie: 1 },
    ])
    expect(kroky.map((k) => k.id)).toEqual(['s:y', 's:z'])
  })

  it('aktívny krok: sekcia zákazky, potom sekcia cenníka (po Späť pridania sekcie), inak prvý', () => {
    const kroky = krokyVyberu(CENNIK, modul(malyRozpocet()).sekcie)
    expect(aktivnyKrok(kroky, { sekciaId: 's2' })?.id).toBe('s:s2')
    expect(aktivnyKrok(kroky, { sekciaId: 'zmizla', klucCennika: 'štvrtá' })?.id).toBe('c:štvrtá')
    expect(aktivnyKrok(kroky, { klucCennika: '' })?.id).toBe('c:')
    expect(aktivnyKrok(kroky, { sekciaId: 'zmizla' })?.id).toBe('s:s1')
    expect(aktivnyKrok(kroky, null)?.id).toBe('s:s1')
    expect(aktivnyKrok([], null)).toBeNull()
    expect(krokPolozky(kroky, 's3')?.id).toBe('s:s3')
    expect(krokPolozky(kroky, 'nie')).toBeNull()
  })

  it('nová sekcia kroku sa vloží za sekciu predchádzajúceho kroku (inak na začiatok, bez sekcií na koniec)', () => {
    const kroky = krokyVyberu(CENNIK, modul(malyRozpocet()).sekcie)
    expect(sekciaPredKrokom(kroky, 1)).toBe('s1')
    expect(sekciaPredKrokom(kroky, 2)).toBe('s1')
    expect(sekciaPredKrokom(kroky, 0)).toBeNull()
    expect(sekciaPredKrokom(krokyVyberu(CENNIK, []), 1)).toBeUndefined()
  })
})

describe('obsah kroku a hľadanie', () => {
  const r = sVyberom()
  const kroky = krokyVyberu(CENNIK, modul(r).sekcie)
  const prvy = kroky[0]!

  it('karty cenníka s položkami zákazky tej istej sekcie (aj viackrát) a ostatné položky sekcie hore', () => {
    const obsah = obsahKroku(prvy, modul(r).polozky, CENNIK_PODLA_ID)
    expect(obsah.karty.map((k) => [k.polozka.id, k.instancie.map((p) => p.id)])).toEqual([
      ['00000000-0000-4000-8000-0000000000d1', ['d1', 'd2']],
      ['00000000-0000-4000-8000-0000000000d2', []],
    ])
    expect(obsah.ine.map((x) => [x.polozka.id, x.mimoCennika, x.cennik?.id ?? null])).toEqual([
      ['p1', true, null],
      ['p2', false, '00000000-0000-4000-8000-0000000000d3'],
      ['p3', true, null],
      ['x9', false, null],
    ])
  })

  it('krok bez sekcie zákazky nemá vybrané položky; polozkySekcie triedi podľa poradia', () => {
    expect(obsahKroku(kroky[1]!, modul(r).polozky, CENNIK_PODLA_ID).karty[0]?.instancie).toEqual([])
    expect(polozkySekcie(modul(r).polozky, null)).toEqual([])
    expect(polozkySekcie([polozkaTestu({ id: 'b', sekciaId: 'x', poradie: 2 }), polozkaTestu({ id: 'a', sekciaId: 'x', poradie: 1 })], 'x').map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('filter dodávateľa: nevybrané karty podľa dodávateľa, vybrané ostanú vždy', () => {
    const [dlazba, silikon] = obsahKroku(prvy, modul(r).polozky, CENNIK_PODLA_ID).karty
    expect(zodpovedaDodavatelovi(silikon!, '')).toBe(true)
    expect(zodpovedaDodavatelovi(silikon!, 'd2')).toBe(true)
    expect(zodpovedaDodavatelovi(silikon!, 'd1')).toBe(false)
    expect(zodpovedaDodavatelovi(silikon!, 'bez')).toBe(false)
    expect(zodpovedaDodavatelovi(dlazba!, 'd2')).toBe(true)
    const vana = obsahKroku(kroky[1]!, modul(r).polozky, CENNIK_PODLA_ID).karty[0]!
    expect(zodpovedaDodavatelovi(vana, 'bez')).toBe(true)
  })

  it('hľadá v celom cenníku modulu (názov, výrobca) a vracia výsledky po krokoch', () => {
    const v = hladajVKrokoch(kroky, modul(r).polozky, CENNIK_PODLA_ID, 'sapho')
    expect(v.map((s) => [s.krok.id, s.karty.map((k) => k.polozka.id)])).toEqual([['c:štvrtá', ['00000000-0000-4000-8000-0000000000d3']]])
    const vsetko = hladajVKrokoch(kroky, modul(r).polozky, CENNIK_PODLA_ID, 'a')
    expect(vsetko.map((s) => s.krok.id)).toEqual(['s:s1', 'c:štvrtá', 'c:'])
    expect(hladajVKrokoch(kroky, modul(r).polozky, CENNIK_PODLA_ID, 'dlazba', 'd2')[0]?.karty.map((k) => k.polozka.id)).toEqual(['00000000-0000-4000-8000-0000000000d1'])
    expect(hladajVKrokoch(kroky, modul(r).polozky, CENNIK_PODLA_ID, 'nič také')).toEqual([])
  })

  it('súhrn a stav kroku z výsledku enginu', () => {
    const vm = vypocitajZakazku(r).moduly['m1']!
    const s = suhrnKroku(prvy, vm)
    expect(s.pocet).toBe(6)
    expect(s.bezCeny).toBe(1)
    expect(stavKroku(s)).toBe('upozornenie')
    expect(suhrnKroku(kroky[1]!, vm)).toEqual({ pocet: 0, predaj: '0', bezCeny: 0, bezMnozstva: 0 })
    expect(stavKroku(suhrnKroku(kroky[1]!, vm))).toBe('prazdna')
    expect(stavKroku({ pocet: 2, predaj: '10', bezCeny: 0, bezMnozstva: 0 })).toBe('vybrane')
    expect(stavKroku({ pocet: 2, predaj: '10', bezCeny: 0, bezMnozstva: 1 })).toBe('upozornenie')
  })
})

describe('pridanie z cenníka', () => {
  it('do existujúcej sekcie: jedna operácia polozka.pridaj s odkazom na cenník, cenou a množstvom 1', () => {
    const r = malyRozpocet()
    const p = pridanieZCennika(r, 'm1', { sekciaId: 's1', nazov: 'Prvá' }, SILIKON, { polozka: 'n1', sekcia: 'ns' })!
    expect(p.operacie.map((o) => o.typ)).toEqual(['polozka.pridaj'])
    expect(p.sekciaId).toBe('s1')
    const po = aplikuj(r, p.operacie)
    const nova = modul(po).polozky.find((x) => x.id === 'n1')!
    expect(nova).toMatchObject({ sekciaId: 's1', predmet: 'Silikón', mnozstvo: '1', nakupMj: '10', rezim: 'inherit', katalogPolozkaId: '00000000-0000-4000-8000-0000000000d2', dodavatel: 'SIKO' })
    expect(polozkySekcie(modul(po).polozky, 's1').at(-1)?.id).toBe('n1')
  })

  it('sekciu, ktorú zákazka nemá, založí v tej istej dávke za sekciu predchádzajúceho kroku', () => {
    const r = malyRozpocet()
    const p = pridanieZCennika(r, 'm1', { sekciaId: null, nazov: 'Štvrtá', za: 's1' }, VANA, { polozka: 'n2', sekcia: 'nova-sekcia' })!
    expect(p.operacie.map((o) => o.typ)).toEqual(['sekcia.pridaj', 'polozka.pridaj'])
    const po = aplikuj(r, p.operacie)
    expect([...modul(po).sekcie].sort((a, b) => a.poradie - b.poradie).map((s) => s.nazov)).toEqual(['Prvá', 'Štvrtá', 'Druhá', 'Tretia'])
    expect(modul(po).polozky.find((x) => x.id === 'n2')?.sekciaId).toBe('nova-sekcia')
    // Späť = inverzia dávky: sekcia aj položka zmiznú
    const v = aplikujDavku(r, p.operacie)
    if (!v.ok) throw new Error()
    expect(aplikuj(v.rozpocet, v.inverzne)).toEqual(r)
  })

  it('sekcia na koniec, keď predchádzajúca neexistuje; sekcia, ktorá zmizla, sa založí znova', () => {
    const r = malyRozpocet()
    const a = pridanieZCennika(r, 'm1', { sekciaId: 'zmizla', nazov: 'Nová', za: 'tiez-nie' }, VANA, { polozka: 'n3', sekcia: 'ns3' })!
    expect(a.operacie[0]).toEqual({ typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'ns3', nazov: 'Nová' } })
    const b = pridanieZCennika(r, 'm1', { sekciaId: null, nazov: 'Nová', za: null }, VANA, { polozka: 'n4', sekcia: 'ns4' })!
    expect(b.operacie[0]).toMatchObject({ typ: 'sekcia.pridaj', za: null })
    expect(pridanieZCennika(r, 'neznamy', { sekciaId: 's1', nazov: 'x' }, VANA, { polozka: 'n', sekcia: 's' })).toBeNull()
  })

  it('„Pridať ďalšiu“ vloží za poslednú položku tej istej karty; neznáma „za“ = na koniec', () => {
    const r = sVyberom()
    const p = pridanieZCennika(r, 'm1', { sekciaId: 's1', nazov: 'Prvá' }, DLAZBA, { polozka: 'd3', sekcia: 'x' }, 'd1')!
    expect(p.operacie[0]).toMatchObject({ typ: 'polozka.pridaj', za: 'd1' })
    const po = aplikuj(r, p.operacie)
    expect(polozkySekcie(modul(po).polozky, 's1').map((x) => x.id).slice(-4)).toEqual(['d1', 'd3', 'd2', 'x9'])
    const q = pridanieZCennika(r, 'm1', { sekciaId: 's1', nazov: 'Prvá' }, DLAZBA, { polozka: 'd4', sekcia: 'x' }, 'q1')!
    expect(q.operacie[0]).not.toHaveProperty('za')
  })

  it('predvolená väzba cenníka sa naviaže na výmeru zákazky (množstvo z výmery)', () => {
    const r = malyRozpocet()
    const p = pridanieZCennika(r, 'm1', { sekciaId: 's1', nazov: 'Prvá' }, { ...DLAZBA, predvolenaVazba: 'a' }, { polozka: 'n5', sekcia: 'x' })!
    const po = aplikuj(r, p.operacie)
    expect(modul(po).polozky.find((x) => x.id === 'n5')).toMatchObject({ vazba: 'a', mnozstvo: null })
    expect(vypocitajZakazku(po).moduly['m1']?.polozky['n5']?.mnozstvo).toBe('10')
  })

  it('vlastná položka mimo cenníka', () => {
    const r = malyRozpocet()
    const v = vlastnaPolozka('v1', { nazov: '  Montáž zrkadla ', mj: 'm²', mnozstvo: '2,5', nakup: '12,40 €' })
    if (!v.ok) throw new Error()
    const p = pridanieVlastnej(r, 'm1', { sekciaId: 's3', nazov: 'Tretia' }, v.polozka, 'nic')!
    const po = aplikuj(r, p.operacie)
    expect(modul(po).polozky.find((x) => x.id === 'v1')).toMatchObject({
      sekciaId: 's3',
      predmet: 'Montáž zrkadla',
      mj: 'm2',
      mnozstvo: '2.5',
      nakupMj: '12.4',
      rezim: 'inherit',
      katalogPolozkaId: null,
    })
  })
})

describe('množstvo (stepper)', () => {
  it('± 1 cez decimal.js; bez množstva + dá 1; ≤ 0 = odobrať; mimo rozsahu bez zmeny', () => {
    expect(krokMnozstva(null, 1)).toBe('1')
    expect(krokMnozstva(null, -1)).toBe('bezZmeny')
    expect(krokMnozstva('2.5', 1)).toBe('3.5')
    expect(krokMnozstva('2.5', -1)).toBe('1.5')
    expect(krokMnozstva('1', -1)).toBeNull()
    expect(krokMnozstva('0.4', -1)).toBeNull()
    expect(krokMnozstva('0.1', 1)).toBe('1.1')
    expect(krokMnozstva('1000000000', 1)).toBe('bezZmeny')
  })

  it('zápis z poľa: 0 položku vyradí, iné číslo je bunka množstva (aj prerušenie väzby)', () => {
    const r = malyRozpocet()
    expect(operacieMnozstva(r, 'm1', 'p1', '0')).toEqual([{ typ: 'polozka.odstran', modul: 'm1', id: 'p1' }])
    expect(operacieMnozstva(r, 'm1', 'p1', '0,00')).toEqual([{ typ: 'polozka.odstran', modul: 'm1', id: 'p1' }])
    expect(operacieMnozstva(r, 'm1', 'p1', '3')).toEqual([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '3' } }])
    expect(operacieMnozstva(r, 'm1', 'q1', '7')).toEqual([
      { typ: 'polozka.uprav', modul: 'm1', id: 'q1', zmeny: { vazbaPrerusena: true, mnozstvo: '7' } },
    ])
    expect(operacieMnozstva(r, 'm1', 'p1', 'abc')).toEqual([])
    expect(jeOdobratie('0')).toBe(true)
    expect(jeOdobratie(' 0 ks')).toBe(false)
    expect(jeOdobratie('2')).toBe(false)
    expect(jeOdobratie('')).toBe(false)
  })
})

describe('vlastná položka – formulár', () => {
  it('prázdne množstvo = 1, prázdny nákup = bez ceny, MJ z číselníka', () => {
    const v = vlastnaPolozka('v', { nazov: 'Doprava', mj: 'ks', mnozstvo: '', nakup: '' })
    expect(v.ok && v.polozka).toMatchObject({ predmet: 'Doprava', mj: 'ks', mnozstvo: '1', nakupMj: null })
  })

  it('hlášky pri poliach', () => {
    const v = vlastnaPolozka('v', { nazov: '  ', mj: 'ks', mnozstvo: '-2', nakup: 'veľa' })
    expect(v).toEqual({
      ok: false,
      chyby: { nazov: 'Zadajte názov položky.', mnozstvo: 'Zadajte množstvo, napr. 2 alebo 12,5.', nakup: 'Zadajte cenu, napr. 12,50.' },
    })
    expect(vlastnaPolozka('v', { nazov: 'x', mj: 'ks', mnozstvo: '0', nakup: '-1' })).toMatchObject({ ok: false, chyby: { mnozstvo: expect.any(String), nakup: expect.any(String) } })
    expect(mjPolozky(' m² ')).toBe('m2')
  })
})

describe('pohľad v adrese', () => {
  it('Konfigurátor je predvolený, Tabuľka a Pre klienta z ?pohlad=', () => {
    expect(pohladZAdresy(undefined)).toBe('konfigurator')
    expect(pohladZAdresy('tabulka')).toBe('tabulka')
    expect(pohladZAdresy(['klient', 'tabulka'])).toBe('klient')
    expect(pohladZAdresy('niečo')).toBe('konfigurator')
    expect(pohladZAdresy(null)).toBe('konfigurator')
  })

  it('adresa so zmeneným pohľadom zachová ostatné parametre', () => {
    expect(adresaPohladu('', 'tabulka')).toBe('?pohlad=tabulka')
    expect(adresaPohladu('?pohlad=tabulka', 'konfigurator')).toBe('')
    expect(adresaPohladu('?x=1&pohlad=klient', 'tabulka')).toBe('?x=1&pohlad=tabulka')
    expect(adresaPohladu('?x=1', 'konfigurator')).toBe('?x=1')
  })
})
