import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { prazdnyRozpocet } from '@/lib/data/jadro/zakazky'
import { MODULY } from '@/lib/moduly'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { PRIPADY_SPRIEVODCU } from './evaluacie/pripady'
import { CHYBA_V_ODHADE, koeficient, nasobokVyskytu, noveMnozstvo, PRAVIDLA_MODULOV, poctyOdhadu, popisPoctov, type KontextOdhadu } from './rozsah-odhadu'
import { odhadSumy, overVstupSprievodcu, zakladPlanu } from './sprievodca'
import type { VstupSprievodcu } from './typy'

let id = 0
const noveId = () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}`
const prazdny = () => prazdnyRozpocet({ sadzbaDph: '0.23', prirazka: '0.2' })
const pripad = (kod: string): VstupSprievodcu => PRIPADY_SPRIEVODCU.find((p) => p.kod === kod)!.vstup
const plan = (v: VstupSprievodcu) => zakladPlanu(v, prazdny(), vzorovaZakazka(), noveId)

function polozky(r: Rozpocet, kod: string) {
  const m = r.moduly.find((x) => x.kod === kod)!
  const v = vypocitajZakazku(r).moduly[kod]!
  return m.polozky.map((p) => ({ ...p, sekcia: m.sekcie.find((s) => s.id === p.sekciaId)!.nazov, efektivne: v.polozky[p.id]?.mnozstvo ?? null }))
}
const najdi = (r: Rozpocet, kod: string, predmet: string) => polozky(r, kod).filter((p) => p.predmet.startsWith(predmet))
const predaj = (r: Rozpocet, kod: string) => Number(vypocitajZakazku(r).moduly[kod]!.predaj.zaokruhlene)
const suma = (r: Rozpocet) => Number(vypocitajZakazku(r).dph.zaklad)

describe('zúženie odhadu – dáta a výpočet', () => {
  it('pravidlá má každý konfigurátor', () => {
    expect(Object.keys(PRAVIDLA_MODULOV).sort()).toEqual(MODULY.map((m) => m.kod).sort())
  })

  it('počty miestností podľa rozsahu (izby bez zadania z plochy)', () => {
    expect(poctyOdhadu({ izby: 3, kupelne: 1, wc: 1, plocha: '68' }, 'kompletna')).toEqual({ izby: 3, kupelne: 1, toalety: 1, dvere: 5, okna: 3, kuchyna: 1, vstup: 1, vodneBody: 2, byt: 1 })
    expect(poctyOdhadu({ izby: 0, kupelne: 1, wc: 0, plocha: '68' }, 'kompletna').izby).toBe(3)
    expect(poctyOdhadu({ izby: 0, kupelne: 0, wc: 0, plocha: '5' }, 'kupelna')).toEqual({ izby: 0, kupelne: 1, toalety: 1, dvere: 1, okna: 0, kuchyna: 0, vstup: 0, vodneBody: 1, byt: 0 })
    expect(popisPoctov(poctyOdhadu({ izby: 3, kupelne: 1, wc: 1, plocha: '68' }, 'kompletna'), 'kompletna')).toBe(
      'Kusové položky vzoru (2 izby, kúpeľňa s WC) sú prepočítané na 3 izby, 1 kúpeľňa, 1 WC, 5 interiérových dverí.',
    )
  })

  it('koeficienty kategórií', () => {
    const x: KontextOdhadu = {
      rozsah: 'kupelna',
      pocty: poctyOdhadu({ izby: 0, kupelne: 1, wc: 0, plocha: '5' }, 'kupelna'),
      pomerPlochy: '0.5',
      vymery: { obklad_120x60: '28.6', podlaha_laminat: '0' },
      vymeryVzoru: { obklad_120x60: '14.3', podlaha_laminat: '30.24' },
      zapnute: new Set(['zdravotechnika']),
    }
    expect(koeficient('kupelne', x).toString()).toBe('1')
    expect(koeficient('vodneBody', x).toString()).toBe('0.5')
    expect(koeficient('izby', x).toString()).toBe('0')
    expect(koeficient('byt', x).toString()).toBe('0')
    expect(koeficient('bytPlocha', x).toString()).toBe('0')
    expect(koeficient('dispozicia', x).toString()).toBe('0')
    expect(koeficient('dispozicia', { ...x, rozsah: 'kompletna' }).toString()).toBe('0.5')
    expect(koeficient('plocha', x).toString()).toBe('0.5')
    expect(koeficient('zakazka', x).toString()).toBe('1')
    expect(koeficient('nie', x).toString()).toBe('0')
    expect(koeficient('vymera:obklad_120x60', x).toString()).toBe('2')
    expect(koeficient('vymera:podlaha_laminat', x).toString()).toBe('0')
    expect(koeficient('vymera:neznama', x).toString()).toBe('0')
    expect(koeficient('modul:zdravotechnika', x).toString()).toBe('1')
    expect(koeficient('modul:okna', x).toString()).toBe('0')
  })

  it('množstvo: celé MJ zaokrúhlené (aspoň 1), ostatné na desatiny, koeficient 0 = bez položky', () => {
    expect(noveMnozstvo('3', 'ks', d('0.333'))).toEqual({ mnozstvo: '1' })
    expect(noveMnozstvo('3', 'ks', d('1.6667'))).toEqual({ mnozstvo: '5' })
    expect(noveMnozstvo('15.84', 'm2', d('1.2168'))).toEqual({ mnozstvo: '19.3' })
    expect(noveMnozstvo('1', 'set', d('0.04'))).toEqual({ mnozstvo: '0.1' })
    expect(noveMnozstvo(null, 'ks', d('2'))).toEqual({ mnozstvo: null })
    expect(noveMnozstvo('2', 'ks', d('0'))).toBeNull()
  })

  it('opakované výskyty: 3 sekcie vzoru → 5 dverí = 2 + 2 + 1, kúpeľňa = 1 + 0 + 0', () => {
    expect([0, 1, 2].map((i) => nasobokVyskytu(i, 3, d('5').div(3)))).toEqual([2, 2, 1])
    expect([0, 1, 2].map((i) => nasobokVyskytu(i, 3, d('1').div(3)))).toEqual([1, 0, 0])
  })
})

describe('zúženie odhadu – tri prípady evaluácií', () => {
  it('byt 68 m² kompletne: kusové položky na 3 izby / 1 kúpeľňu / 5 dverí, nábytok jedného bytu', () => {
    const v = pripad('byt-68')
    const z = plan(v)
    const r = z.rozpocet
    // interiérové dvere: osadenie 5 ks, sekcie dverí 2 + 2 + 1
    expect(najdi(r, 'stavba-praca', 'Osadenie interiérových dverí')[0]!.mnozstvo).toBe('5')
    expect(najdi(r, 'dvere', 'Interiérové dvere').map((p) => p.mnozstvo)).toEqual(['2', '2', '1'])
    // okná a radiátory podľa izieb, WC raz (kúpeľňa + samostatné WC)
    expect(najdi(r, 'okna', 'Plastové okno')[0]!.mnozstvo).toBe('3')
    expect(najdi(r, 'zdravotechnika', 'Teleso vykurovacie')[0]!.mnozstvo).toBe('3')
    expect(najdi(r, 'baterie-sanita-obklad-dlazba-radiatory', 'Závesné WC')[0]!.mnozstvo).toBe('1')
    // materiál bez väzby úmerne výmere (obklad 24 m² oproti 14,3 m² vzoru), laminát úmerne laminátu
    expect(najdi(r, 'baterie-sanita-obklad-dlazba-radiatory', 'Obklad').map((p) => p.mnozstvo)).toEqual(['26.6', '3'])
    expect(najdi(r, 'podlaha', 'Podlaha laminátová')[0]!.mnozstvo).toBe('64.1')
    // nábytok druhého bytu vo vzore (miestnosti 2.xx) vypadne – jedna kuchynská linka
    expect(polozky(r, 'vstavany-nabytok').filter((p) => /^\s*2\./.test(p.udaje.miestnost ?? ''))).toEqual([])
    expect(najdi(r, 'vstavany-nabytok', '02_KUCHYNSKÁ LINKA')).toHaveLength(1)
    expect(najdi(r, 'vstavany-nabytok', '11_KUCHYNSKÁ LINKA')).toHaveLength(0)
    expect(suma(r)).toBe(69006)
    expect(predaj(r, 'vstavany-nabytok')).toBe(15383.39)
    expect(z.chyba).toEqual(CHYBA_V_ODHADE.kompletna)
  })

  it('garzónka iba zariadenie: interiér jedného bytu, réžia iba za zapnuté konfigurátory', () => {
    const z = plan(pripad('garzonka-zariadenie'))
    const r = z.rozpocet
    const zapnute = r.moduly.filter((m) => m.zapnuty && m.polozky.length > 0).map((m) => m.kod)
    expect(zapnute).toEqual(['svietidla', 'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok', 'elektrospotrebice', 'calunenie', 'mobiliar', 'rezijne-naklady'])
    expect(polozky(r, 'rezijne-naklady').map((p) => p.predmet)).toEqual([
      'Dohľad pri zameraní nábytku',
      'Dohľad pri montáži nábytku',
      'Dohľad pri montáži elektriky v nábytku a spustení spotrebičov do prevádzky',
      'Tieniaca technika zameranie a inštalácia',
      'Mobiliár dodanie a inštalácia',
      'Odovzdanie stavby, preberacie protokoly a revízne správy',
    ])
    // svietidlá: 1 izba oproti 2 vo vzore, kúpeľňové ostanú
    expect(najdi(r, 'svietidla', 'Prisadené stropné – LARISA R 12')[0]!.mnozstvo).toBe('5')
    expect(najdi(r, 'svietidla', 'Nástenné kúpeľňové')[0]!.mnozstvo).toBe('2')
    expect(suma(r)).toBe(25736.77)
    expect(Number(odhadSumy(r, 'zariadenie').bezDph)).toBeLessThan(30_000)
    expect(z.chyba).toEqual(CHYBA_V_ODHADE.zariadenie)
  })

  it('samostatná kúpeľňa: bez rozvádzača, vstupných dverí, okien, kuchyne a laminátu; jedny dvere; čo chýba, povie plán', () => {
    const z = plan(pripad('kupelna'))
    const r = z.rozpocet
    const vsetky = r.moduly.flatMap((m) => m.polozky.map((p) => p.predmet))
    for (const nema of ['Osadenie a nastavenie bezpečnostných dverí', 'Vstupné dvere bezpečnostné', 'B16', 'osadenie a výroba rozvádzača', 'Montáž kuchynských drezov', 'Zapojenie do prevádzky vstavanej umývačky', 'Teleso vykurovacie doskové', 'Pokládka plávajúcej podlahy', 'Montáž soklových profilov', 'Demontáž parapetných dosiek', 'Murovanie do hrúbky 100 mm', 'Aktive Standard']) {
      expect(vsetky.some((p) => p.startsWith(nema)), nema).toBe(false)
    }
    expect(najdi(r, 'stavba-praca', 'Osadenie interiérových dverí')[0]!.mnozstvo).toBe('1')
    expect(najdi(r, 'dvere', 'Interiérové dvere').map((p) => p.mnozstvo)).toEqual(['1'])
    expect(najdi(r, 'baterie-sanita-obklad-dlazba-radiatory', 'Závesné WC')[0]!.mnozstvo).toBe('1')
    expect(najdi(r, 'baterie-sanita-obklad-dlazba-radiatory', 'Obklad')[0]!.mnozstvo).toBe('19.3')
    // naviazané položky ostanú naviazané (obklad 17,4 m² z odhadu výmer kúpeľne)
    expect(najdi(r, 'stavba-praca', 'Montáž obkladu s rozmerom 120 x 60')[0]).toMatchObject({ vazba: 'obklad_120x60', efektivne: '17.4' })
    // rozvody vody: polovica vzoru (kúpeľňa bez kuchyne)
    expect(najdi(r, 'zdravotechnika', 'Izolácie tepelné')[0]!.mnozstvo).toBe('0.5')
    expect(suma(r)).toBe(11378.57)
    expect(suma(r)).toBeLessThan(13_000)
    expect(z.chyba).toEqual(CHYBA_V_ODHADE.kupelna)
    expect(z.chyba.join(' ')).toMatch(/búranie pôvodného obkladu/)
  })

  it('kusové položky kúpeľne úmerne počtu kúpeľní (byt s 2 kúpeľňami)', () => {
    const v = overVstupSprievodcu({ typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '90', izby: '4', kupelne: '2', wc: '1' })
    if (!v.ok) throw new Error(v.sprava)
    const r = plan(v.vstup).rozpocet
    expect(najdi(r, 'baterie-sanita-obklad-dlazba-radiatory', 'Závesné WC')[0]!.mnozstvo).toBe('2')
    expect(najdi(r, 'baterie-sanita-obklad-dlazba-radiatory', 'Sprchový set podomietkový')[0]!.mnozstvo).toBe('2')
    expect(najdi(r, 'stavba-praca', 'Osadenie interiérových dverí')[0]!.mnozstvo).toBe('7')
  })
})
