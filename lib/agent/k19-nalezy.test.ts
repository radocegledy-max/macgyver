/**
 * Nálezy prechodu očami kola k19 v území agenta (docs/KOLO-K19.md §4, K19/p/NALEZY.md): C7 – „zmeň <voľba> na …“, keď
 * vec v konfigurátore nie je, povie, čia je to voľba; C2 – príklad „zapni …“ pri už zapnutom konfigurátore sa nahradí
 * vypnutým; B8 – odpoveď AI bez návrhu po navrhovacom nástroji povie, že sa nič nezmenilo.
 */
import { describe, expect, it } from 'vitest'

import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { MODULY } from '@/lib/moduly'
import { definicia17, konfig17, miestnosti17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { vec } from '@/lib/testy/zdravotechnika'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { cielePrechodov, prikladyObrazovky, prikladZapnutia, zapnutieNicNespravi } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'
import { jeNavrhovyNastroj, VETA_BEZ_ZMENY, vetyOdpovedeAi } from './texty'
import { vetaVolbyMimo, vetyPovodnych, zmenyPrikazu, zmenZPrikazu } from './upravy'

const M = miestnosti17()

function sk17(konfig: KonfigModulu): KontextPrikazu {
  const d = definicia17()
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'klimatizacie' }),
    dlazdice: dlazdicePrikazu(d, konfig, null, M),
    miestnostiZakazky: M.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: 'klimatizacie',
    starty: d.rychleStarty.map((s) => ({ id: s.id, nazov: s.nazov, frazy: s.frazy ?? [] })),
    zmeny: zmenyPrikazu(d, konfig),
  }
}

const zmen = (text: string, konfig: KonfigModulu) => {
  const r = rozpoznajPrikaz(text, sk17(konfig))
  if (r.druh !== 'zmenit') throw new Error(`„${text}“: ${JSON.stringify(r)}`)
  return { r, v: zmenZPrikazu({ definicia: definicia17(), miestnosti: M, vypocet: V, noveId: idVyskytov('n') }, konfig, r) }
}

describe('C7 – „zmeň <voľba> na …“, keď vec v konfigurátore nie je', () => {
  it('parameter alebo voľba veci mimo rozpočtu: veta povie, čia je to voľba (nie „V konfigurátore nie je: „výkon““)', () => {
    const c = prazdnyKonfig17()
    const vykon = zmen('zmeň výkon na 5 kW', c)
    expect(vykon.r).toMatchObject({ mimo: '„výkon“', volbaVeci: ['Klimatizácia', 'Kazetová klimatizácia'] })
    expect(vykon.v.vety).toEqual(['Voľba „výkon“ patrí k veciam, ktoré v konfigurátore nie sú: Klimatizácia a Kazetová klimatizácia.'])
    const cerpadlo = zmen('zmeň čerpadielko na hadicu', c)
    expect(cerpadlo.v.vety[0]).toMatch(/^Voľba „čerpadielko“ patrí k vec(i|iam), ktor(á|é) v konfigurátore nie (je|sú): .*Klimatizácia/)
    expect(cerpadlo.v.konfig).toBe(c)
  })
  it('vec menovaná názvom ostáva „V konfigurátore nie je: …“; v rozpočte sa voľba mení ako doteraz (k18)', () => {
    expect(zmen('zmeň klimatizáciu na 5 kW', prazdnyKonfig17()).v.vety).toEqual(['V konfigurátore nie je: Klimatizácia.'])
    const c = konfig17({ klima: [vec('k1', { m1: 1 }, 0, { parametre: { vykon: 'k35' } })] })
    expect(zmen('zmeň výkon na 5 kW', c).v.konfig.dlazdice.klima?.vyskyty[0]?.parametre.vykon).toBe('k5')
  })
  it('vety a pôvodné položky: „nie sú:“ tiež dostane vetu o pôvodných položkách (zladené s S2)', () => {
    expect(vetaVolbyMimo('výkon', ['Klimatizácia'])).toBe('Voľba „výkon“ patrí k veci, ktorá v konfigurátore nie je: Klimatizácia.')
    expect(vetyPovodnych([vetaVolbyMimo('výkon', ['A', 'B'])], 36)).toEqual([
      'Voľba „výkon“ patrí k veciam, ktoré v konfigurátore nie sú: A a B.',
      'Pôvodné položky (36) agent nemení – upravíte ich v zozname Pôvodné položky.',
    ])
  })
})

describe('C2 – príklad „zapni …“ iba keď niečo spraví', () => {
  const kontext = (zapnute: readonly string[], obrazovka: KontextPrikazu['obrazovka'] = 'ponuka'): KontextPrikazu => ({
    obrazovka,
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: zapnute.includes(m.kod) })),
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
  })
  it('zapnutá Podlaha: „zapni podlahy“ sa nahradí vypnutým konfigurátorom, ktorého názov sa nemení (nie ženský rod na -a)', () => {
    const k = kontext(['stavba-praca', 'podlaha'])
    expect(zapnutieNicNespravi('zapni podlahy', k)).toBe(true)
    expect(zapnutieNicNespravi('zapni podlahy', kontext(['stavba-praca']))).toBe(false)
    expect(prikladZapnutia(k)).toBe('zapni kamenárstvo')
    expect(prikladyObrazovky('ponuka', { rola: 'rozpoctar', vZakazke: true, bezTextovPonuky: true, prikaz: k })).toEqual(['výmery', 'zapni kamenárstvo'])
    // príklad naozaj zapne ten konfigurátor
    expect(rozpoznajPrikaz('zapni kamenárstvo', k)).toMatchObject({ druh: 'konfiguratory', zapnut: ['kamenarstvo'] })
  })
  it('vypnutá Podlaha: príklad ostáva; všetko zapnuté: príklad sa vynechá; bez kontextu ako doteraz', () => {
    expect(prikladyObrazovky('ponuka', { rola: 'rozpoctar', vZakazke: true, bezTextovPonuky: true, prikaz: kontext(['stavba-praca']) })).toEqual(['výmery', 'zapni podlahy'])
    const vsetky = kontext(MODULY.map((m) => m.kod))
    expect(prikladZapnutia(vsetky)).toBeNull()
    expect(prikladyObrazovky('ponuka', { rola: 'rozpoctar', vZakazke: true, bezTextovPonuky: true, prikaz: vsetky })).toEqual(['výmery'])
    expect(prikladyObrazovky('ponuka', { rola: 'rozpoctar', vZakazke: true, bezTextovPonuky: true })).toEqual(['výmery', 'zapni podlahy'])
    // „zapni podlahy a elektro“ (elektro = otázka) nič nevynecháva
    expect(prikladyObrazovky('konfiguratory', { rola: 'rozpoctar', vZakazke: true, prikaz: kontext(['podlaha']) })[0]).toBe('zapni podlahy a elektro')
  })
})

describe('B8 – odpoveď AI bez návrhu', () => {
  it('po navrhovacom nástroji: najprv „V rozpočte sa nič nezmenilo.“, veta modelu pod ňou; inak iba veta modelu', () => {
    expect(vetyOdpovedeAi('Navrhujem bielu maľbu – obývačka aj spálňa ju už majú.', true)).toEqual({ hlavna: VETA_BEZ_ZMENY, dalsie: ['Navrhujem bielu maľbu – obývačka aj spálňa ju už majú.'], preskocene: [] })
    expect(vetyOdpovedeAi('Zisk zákazky je 1 200 €.', false)).toEqual({ hlavna: 'Zisk zákazky je 1 200 €.', dalsie: [], preskocene: [] })
    expect(vetyOdpovedeAi('  ', true)).toEqual({ hlavna: VETA_BEZ_ZMENY, dalsie: [], preskocene: [] })
    expect(['navrhni_prace', 'navrhni_polozky', 'navrhni_miestnosti', 'citaj_zakazku', 'hladaj_v_katalogu'].map(jeNavrhovyNastroj)).toEqual([true, true, true, false, false])
  })
})
