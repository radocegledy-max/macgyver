import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { aplikujDavku } from '@/lib/operacie'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'

import { HLASKY, hlaskaNerozpoznany, hlaskaPrazdnyPrikaz } from './hlasky'
import { navrhCiela, rozoberPrikaz } from './prikaz'
import { kandidatiCiela, krokZaokruhlenia, UKAZKOVY_PRIKAZ_POLOZKY, UKAZKOVY_PRIKAZ_STAVBY, ukazkovyPrikaz } from './ukazka'

const VZOR = vzorovaZakazka()
const ciele = (x: string) => kandidatiCiela(d(x)).map((c) => c.toString())

/** Rozpočet s jedným modulom „x“: jedna zdedená položka s nákupom (množstvo 1) a prirážkou modulu. */
function jednaPolozka(nakup: string, prirazka: string): Rozpocet {
  return novyRozpocet({ moduly: [novyModul({ kod: 'x', prirazka, polozky: [novaPolozka({ id: 'p', mnozstvo: '1', nakupMj: nakup })] })] })
}

describe('ukážkový príkaz asistenta (R56)', () => {
  it('Stavba – práca: text dizajnu doslova; pravidlo zaokrúhlenia by dalo tú istú sumu', () => {
    expect(ukazkovyPrikaz(VZOR, 'stavba-praca')).toEqual({ text: 'zaokrúhli predaj na 9 000 €', druh: 'dizajn', ai: false })
    expect(UKAZKOVY_PRIKAZ_STAVBY).toBe('zaokrúhli predaj na 9 000 €')
    expect(ciele(vypocitajZakazku(VZOR).moduly['stavba-praca']!.predaj.zaokruhlene)).toEqual(['9000'])
    // aj keď sa súčet Stavby zmení, text ostáva podľa dizajnu
    const zmenena = aplikujDavku(VZOR, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.5' } }])
    if (!zmenena.ok) throw new Error(zmenena.chyba.dovod)
    expect(ukazkovyPrikaz(zmenena.rozpocet, 'stavba-praca').text).toBe(UKAZKOVY_PRIKAZ_STAVBY)
  })

  it('krok zaokrúhlenia: prvá číslica 1 → desatina rádu, 2 – 9 → polovica rádu; najmenej 10 €', () => {
    expect(['7', '99.99', '100', '199.99', '200', '312.4', '983.61', '1881', '8893.58', '40000', '125000'].map((x) => krokZaokruhlenia(d(x)).toString())).toEqual([
      '10',
      '10',
      '10',
      '10',
      '50',
      '50',
      '50',
      '100',
      '500',
      '5000',
      '10000',
    ])
  })

  it('kandidáti: najbližší násobok, potom násobok nad predajom; okrúhly predaj (300 €, 40 000 €) → ďalší krok nahor', () => {
    expect(ciele('300')).toEqual(['350'])
    expect(ciele('312.4')).toEqual(['300', '350'])
    expect(ciele('326')).toEqual(['350'])
    expect(ciele('40000')).toEqual(['45000'])
    expect(ciele('41234.56')).toEqual(['40000', '45000'])
    expect(ciele('43000')).toEqual(['45000'])
    expect(ciele('1000000')).toEqual(['1100000'])
    expect(ciele('1249')).toEqual(['1200', '1300'])
    // nula ako cieľ nie je
    expect(ciele('3.2')).toEqual(['10'])
  })

  it('300 € a 40 000 €: prirodzené sumy vo formáte dizajnu (medzera v tisícoch, celé eurá)', () => {
    expect(ukazkovyPrikaz(jednaPolozka('250', '0.2'), 'x')).toEqual({ text: 'zaokrúhli predaj na 350 €', druh: 'predaj', ai: false })
    expect(ukazkovyPrikaz(jednaPolozka('32000', '0.25'), 'x').text).toBe('zaokrúhli predaj na 45 000 €')
    expect(ukazkovyPrikaz(jednaPolozka('34000', '0.2'), 'x').text).toBe('zaokrúhli predaj na 40 000 €')
    expect(ukazkovyPrikaz(jednaPolozka('1000000', '0'), 'x').text).toBe('zaokrúhli predaj na 1 100 000 €')
  })

  it('cieľ pod predajom by vyžadoval zápornú prirážku → násobok nad predajom; nad 10 000 % → príkaz na prirážku', () => {
    // prirážka 0 %: menej sa nedá
    expect(ukazkovyPrikaz(jednaPolozka('2078.69', '0'), 'x').text).toBe('zaokrúhli predaj na 2 500 €')
    // 1 € nákupu by na 15 € potreboval 1 400 % – ide; na 10 € pri 0,01 € nákupu nie (99 900 %)
    expect(ukazkovyPrikaz(jednaPolozka('1', '0'), 'x').text).toBe('zaokrúhli predaj na 10 €')
    expect(ukazkovyPrikaz(jednaPolozka('0.01', '0'), 'x')).toEqual({ text: 'zvýš prirážku na 5 %', druh: 'prirazka', ai: false })
  })

  it('vzorová zákazka: ukážka v každom module mimo Stavby vytvorí návrh (bez AI), presne na cieľ', () => {
    const vz = vypocitajZakazku(VZOR)
    const texty = Object.fromEntries(VZOR.moduly.map((m) => [m.kod, ukazkovyPrikaz(VZOR, m.kod, vz).text]))
    expect(texty).toEqual({
      'stavba-praca': 'zaokrúhli predaj na 9 000 €',
      'stavba-material': 'zaokrúhli predaj na 1 900 €',
      zdravotechnika: 'zaokrúhli predaj na 2 500 €',
      elektroinstalacia: 'zaokrúhli predaj na 3 500 €',
      podlaha: UKAZKOVY_PRIKAZ_POLOZKY,
      kamenarstvo: 'zaokrúhli predaj na 250 €',
      // prirážka 0 % – pod 2 078,69 € sa nedá, preto nahor
      okna: 'zaokrúhli predaj na 2 500 €',
      kovovyroba: 'zaokrúhli predaj na 550 €',
      'baterie-sanita-obklad-dlazba-radiatory': 'zaokrúhli predaj na 5 000 €',
      svietidla: 'zaokrúhli predaj na 1 000 €',
      // 2 500 € by vyžadovalo zápornú prirážku 4 zdedených položiek
      dvere: 'zaokrúhli predaj na 3 000 €',
      'drez-bateria-a-vybavenie-kuchyne': 'zaokrúhli predaj na 650 €',
      'vstavany-nabytok': 'zaokrúhli predaj na 25 000 €',
      elektrospotrebice: 'zaokrúhli predaj na 3 000 €',
      calunenie: UKAZKOVY_PRIKAZ_POLOZKY,
      mobiliar: 'zaokrúhli predaj na 5 500 €',
      // predaj 0 € (36 položiek bez množstva) – ukážka na prirážku
      klimatizacie: 'zvýš prirážku na 15 %',
      'rezijne-naklady': 'zaokrúhli predaj na 1 800 €',
    })
    for (const m of VZOR.moduly) {
      const u = ukazkovyPrikaz(VZOR, m.kod, vz)
      const ciel = rozoberPrikaz(u.text)
      if (u.ai) {
        // modul bez zdedenej prirážky: cieľ ani prirážka nič nezmenia – ukážka je pre AI
        expect(ciel, m.kod).toBeNull()
        expect(navrhCiela(VZOR, m.kod, { druh: 'predaj', hodnota: '1000', zmena: 'na' })).toMatchObject({ ok: false })
        continue
      }
      const v = navrhCiela(VZOR, m.kod, ciel!)
      if (!v.ok) throw new Error(`${m.kod}: ${v.sprava}`)
      if (ciel!.druh === 'predaj') expect(v.riadky.find((x) => x.popis === 'predaj')?.po, m.kod).toBe(d(ciel!.hodnota).toFixed(2))
    }
  })

  it('bez vstupného výsledku si ho spočíta sám; neznámy modul → text dizajnu', () => {
    expect(ukazkovyPrikaz(VZOR, 'svietidla')).toEqual(ukazkovyPrikaz(VZOR, 'svietidla', vypocitajZakazku(VZOR)))
    expect(ukazkovyPrikaz(VZOR, 'neexistuje').text).toBe(UKAZKOVY_PRIKAZ_STAVBY)
  })

  it('hlášky R27 a prázdny príkaz: v Stavbe doslova ako doteraz, inde s ukážkou modulu, bez ukážky iba prvá veta', () => {
    expect(hlaskaNerozpoznany(UKAZKOVY_PRIKAZ_STAVBY)).toBe(HLASKY.nerozpoznany)
    expect(hlaskaPrazdnyPrikaz(UKAZKOVY_PRIKAZ_STAVBY)).toBe(HLASKY.prazdnyPrikaz)
    expect(hlaskaNerozpoznany('zaokrúhli predaj na 1 000 €')).toBe('Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zaokrúhli predaj na 1 000 €“.')
    expect(hlaskaNerozpoznany(null)).toBe('Príkaz sa nepodarilo rozpoznať.')
  })
})
