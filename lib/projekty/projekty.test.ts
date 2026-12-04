import { describe, expect, it } from 'vitest'
import { htmlRozpoctuProjektu } from '@/lib/export/pdf/projekt'
import { vytvorXlsxRozsiahlehoProjektu } from '@/lib/export/xlsx/projekt'
import {
  analyzujPriestoroveVymery,
  naPrehladProjektu,
  vygenerujRozpocetZPodkladov,
  vykonajPrikazMilanaBezAi,
  vypocitajRozpocetProjektu,
  vytvorPredvoleneRozsiahleProjekty,
  vytvorStrukturuZPodkladov,
  zosuladRozpocetSoZivymCennikom,
  zostavKlientskyRozpocetProjektu,
} from './index'

describe('Archív rozsiahlych projektov: Heksov roh a Poliklinika Lučenec', () => {
  const predvolene = vytvorPredvoleneRozsiahleProjekty()
  const heksov = predvolene.find((p) => p.slug === 'heksov-roh')!
  const poliklinika = predvolene.find((p) => p.slug === 'poliklinika-lucenec')!

  it('obsahuje autenticky natiahnutý Heksov roh so všetkými podlažiami, miestnosťami a 08-DOMČEKom', () => {
    expect(heksov).toBeDefined()
    expect(heksov.repozitar).toBe('radocegledy-max/heksovroh.cegledy.sk')
    expect(heksov.prehliadkaUrl).toBe('https://heksovroh.cegledy.sk')
    expect(heksov.struktura.podlazia).toHaveLength(3)
    expect(heksov.struktura.miestnosti).toHaveLength(51)
    expect(heksov.struktura.konstrukcie.dverneKridlaPocet).toBe(68)
    expect(heksov.struktura.konstrukcie.oknaPocet).toBe(35)
    expect(heksov.struktura.konstrukcie.klenbyPocet).toBe(4)
    expect(heksov.struktura.konstrukcie.tapetyMotivyPocet).toBe(24)

    const a = analyzujPriestoroveVymery(heksov.struktura)
    expect(a.celkovaPlochaM2).toBeCloseTo(805.1, 1)
    expect(a.maObjektDomcek).toBe(true)

    const p = naPrehladProjektu(heksov)
    expect(Number(p.predajBezDph)).toBeGreaterThan(500_000)
    expect(p.podielCennikaMacGyverPct).toBeGreaterThan(70)
  })

  it('obsahuje autenticky natiahnutú Polikliniku Lučenec so 182 miestnosťami, 3 podlažiami a PDF zdrojmi', () => {
    expect(poliklinika).toBeDefined()
    expect(poliklinika.repozitar).toBe('radocegledy-max/poliklinika')
    expect(poliklinika.prehliadkaUrl).toBe('https://poliklinika.cegledy.sk')
    expect(poliklinika.struktura.podlazia).toHaveLength(3)
    expect(poliklinika.struktura.miestnosti).toHaveLength(182)
    expect(poliklinika.struktura.konstrukcie.stenyPocet).toBe(422)
    expect(poliklinika.struktura.konstrukcie.stlpyPocet).toBe(92)
    expect(poliklinika.struktura.konstrukcie.vytahyPocet).toBe(6)
    expect(poliklinika.podklady.length).toBeGreaterThanOrEqual(15)

    const a = analyzujPriestoroveVymery(poliklinika.struktura)
    expect(a.celkovaPlochaM2).toBeCloseTo(4377.24, 2)
    expect(a.vytahyKompletyPocet).toBe(2)

    const vys = vypocitajRozpocetProjektu(poliklinika.rozpocet, a.celkovaPlochaM2)
    expect(Number(vys.celkomPredajBezDph)).toBeGreaterThan(2_500_000)
    expect(Number(vys.celkomPredajSDph)).toBeGreaterThan(Number(vys.celkomPredajBezDph))
  })
})

describe('Strážca súkromia klientskej ponuky pri rozsiahlych projektoch', () => {
  it('klientská snímka, HTML PDF aj XLSX neobsahujú nákupné ceny, prirážky, dodávateľov ani interné poznámky', async () => {
    const projekt = structuredClone(vytvorPredvoleneRozsiahleProjekty()[0]!)
    // Podstrčíme unikátne interné reťazce na overenie, že do klientskych výstupov nepreniknú
    const pol = projekt.rozpocet.etapy[0]!.polozky[0]!
    pol.dodavatel = 'TAJNY_DODAVATEL_XYZ'
    pol.internaPoznamka = 'TAJNA_INTERNA_POZNAMKA_999'
    pol.nakupMj = '137.49'
    pol.prirazka = '0.37'

    const plocha = analyzujPriestoroveVymery(projekt.struktura).celkovaPlochaM2
    const klientsky = zostavKlientskyRozpocetProjektu(projekt.rozpocet, plocha)
    const jsonKlient = JSON.stringify(klientsky)
    expect(jsonKlient).not.toContain('TAJNY_DODAVATEL_XYZ')
    expect(jsonKlient).not.toContain('TAJNA_INTERNA_POZNAMKA_999')
    expect(jsonKlient).not.toContain('137.49')
    expect(jsonKlient).not.toContain('nakup')

    const htmlKlient = htmlRozpoctuProjektu(projekt, 'klient')
    expect(htmlKlient).toContain('CENOVÁ PONUKA')
    expect(htmlKlient).not.toContain('TAJNY_DODAVATEL_XYZ')
    expect(htmlKlient).not.toContain('TAJNA_INTERNA_POZNAMKA_999')
    expect(htmlKlient).not.toContain('137,49')

    const xlsxKlient = await vytvorXlsxRozsiahlehoProjektu(projekt, 'klient')
    expect(xlsxKlient.byteLength).toBeGreaterThan(2_000)
  })
})

describe('Rozpočtársky agent Milan (deterministický engine + parser podkladov)', () => {
  it('vykoná audit podkladov, zmení štandard/rezervu/prirážku, vypne etapu a pridá položku', () => {
    const projekt = structuredClone(vytvorPredvoleneRozsiahleProjekty()[1]!)
    const plocha = analyzujPriestoroveVymery(projekt.struktura).celkovaPlochaM2
    const zakladPredaj = Number(vypocitajRozpocetProjektu(projekt.rozpocet, plocha).celkomPredajBezDph)

    const audit = vykonajPrikazMilanaBezAi(projekt, 'audit podkladov a rizík')
    expect(audit).not.toBeNull()
    expect(audit!.zmenenyRozpocet).toBe(false)
    expect(audit!.odpoved).toContain('Poliklinika Lučenec')

    const nadstandard = vykonajPrikazMilanaBezAi(projekt, 'prepočítaj na nadštandard')
    expect(nadstandard).not.toBeNull()
    expect(nadstandard!.rozpocet.standard).toBe('nadstandard')
    const vyssiPredaj = Number(vypocitajRozpocetProjektu(nadstandard!.rozpocet, plocha).celkomPredajBezDph)
    expect(vyssiPredaj).toBeGreaterThan(zakladPredaj)

    const bezRezervy = vykonajPrikazMilanaBezAi(projekt, 'zruš rezervu')
    expect(bezRezervy!.rozpocet.rezervaPodiel).toBe('0')

    const prirazkaElektro = vykonajPrikazMilanaBezAi(projekt, 'nastav prirážku elektro 25 %')
    expect(prirazkaElektro).not.toBeNull()
    const elEtapa = prirazkaElektro!.rozpocet.etapy.find((e) => e.kod === 'elektro-osvetlenie-eps')!
    expect(elEtapa.prirazkaDefault).toBe('0.25')

    const vypniVytahy = vykonajPrikazMilanaBezAi(projekt, 'vypni výťahy')
    expect(vypniVytahy).not.toBeNull()
    expect(vypniVytahy!.rozpocet.etapy.find((e) => e.kod.includes('vytahy'))?.zapnuta).toBe(false)

    const pridajPolozku = vykonajPrikazMilanaBezAi(
      projekt,
      'pridaj položku: Statický posudok prierazov | 2 kpl | 1450 €',
    )
    expect(pridajPolozku).not.toBeNull()
    const posledna = pridajPolozku!.rozpocet.etapy.at(-1)!.polozky.at(-1)!
    expect(posledna.predmet).toBe('Statický posudok prierazov')
    expect(posledna.mnozstvo).toBe('2')
    expect(posledna.nakupMj).toBe('1450')
  })

  it('zosúladí položky so živým cenníkom MacGyvera a parsuje textový/JSON podklad nového projektu', () => {
    const { struktura } = vytvorStrukturuZPodkladov({
      nazov: 'Zubné centrum Banská Bystrica',
      podtitul: '',
      lokalita: 'Banská Bystrica',
      typStavby: 'klinika_administrativa',
      firmaId: null,
      repozitar: null,
      prehliadkaUrl: null,
      standard: 'klinika_komercny',
      rozsah: 'kompletna_rekonstrukcia',
      surovyPodkladNazov: 'vykaz.txt',
      surovyPodkladText: [
        '1.01 Recepcia a čakáreň 54,0 m2',
        '1.02 Stomatologická ambulancia 1 23,5 m2',
        '1.03 Stomatologická ambulancia 2 24,0 m2',
        '1.04 RTG diagnostika OPG 14,5 m2',
        '1.05 WC pacientov 6,8 m2',
      ].join('\n'),
    })

    expect(struktura.miestnosti).toHaveLength(5)
    const a = analyzujPriestoroveVymery(struktura)
    expect(a.celkovaPlochaM2).toBeCloseTo(122.8, 1)
    expect(a.ambulanciePocet).toBe(2)
    expect(a.zakrokovneRtgPocet).toBe(1)

    const rozpocet = vygenerujRozpocetZPodkladov(struktura)
    const sync = zosuladRozpocetSoZivymCennikom(rozpocet, [
      {
        id: '019392a0-9999-7000-8000-000000000099',
        nazov: 'Montáž sádrokartónových stropov',
        mj: 'm2',
        modulKod: 'stavba-praca',
        nakupMj: '32.5000',
        dodavatelNazov: 'SDK Majstri s.r.o.',
      },
    ])
    expect(sync.sparovane).toBeGreaterThanOrEqual(1)
    expect(sync.zmeneneCeny).toBe(1)
  })
})
