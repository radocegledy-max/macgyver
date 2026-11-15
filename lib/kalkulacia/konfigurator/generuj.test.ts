import { describe, expect, it } from 'vitest'
import { doStlpca } from '@/lib/data/jadro/prevod'
import { RE_KONFIG_KLUC } from '@/lib/operacie/schemy-konfiguratora'
import { definicia01, idKatalogu01, idVyskytov, miestnostiVzoru, prazdnyKonfig, vstup01 } from '@/lib/testy/konfigurator'
import { vypocitajModul } from '../modul'
import type { Miestnost } from '../typy'
import { aktivneDlazdice, dlazdicaVlastnejPrace, dlazdiceModulu, generujModul, maVyskyt, platiStav, polozkaZRiadku } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from './miestnosti'
import { modulZGenerovania, odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, StavDlazdice, Vyskyt } from './typy'
import { konfigZRychlehoStartu } from './volby'

const def = definicia01()

function vyskyt(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

function konfig(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  const stav: Record<string, StavDlazdice> = {}
  for (const [id, vyskyty] of Object.entries(dlazdice)) stav[id] = { zapnuta: true, vyskyty }
  return prazdnyKonfig({ dlazdice: stav, ...x })
}

const gen = (k: KonfigModulu, miestnosti: Miestnost[] = miestnostiVzoru()) => generujModul(vstup01(k, miestnosti))
const riadok = (k: KonfigModulu, kluc: string) => gen(k).riadky.find((r) => r.konfigKluc === kluc)
const kompletna = () => konfigZRychlehoStartu(def, def.rychleStarty[0]!, prazdnyKonfig(), miestnostiVzoru(), VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov())

describe('zlaté sumy z ukážky (§4.3)', () => {
  it('dlažba 60 × 60 v Kúpeľni a WC: 5,67 m², pokládka 238,14 + špárovanie 20,412 = 258,55 €', () => {
    const k = konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m6', 'm5'] })] })
    const g = gen(k)
    expect(g.chyby).toEqual([])
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.rezim, r.nakupMj, r.sekcia])).toEqual([
      ['d1:hl', 'Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC', '5.67', 'inherit', '35', 'Montáž podláh'],
      ['d1:spar', 'Špárovanie dlažby 60 × 60 cm – Kúpeľňa, WC', '5.67', 'inherit', '3', 'Montáž podláh'],
    ])
    const m = vypocitajModul(modulZGenerovania(g, '0.2'), { vymery: null, sadzbaDph: '0.23' })
    expect(m.polozky['d1:hl']).toMatchObject({ predajMj: '42', predaj: '238.14' })
    expect(m.polozky['d1:spar']).toMatchObject({ predajMj: '3.6', predaj: '20.412' })
    expect(m.predaj.zaokruhlene).toBe('258.55')
    expect(g.vyskyty.d1).toMatchObject({
      mnozstvo: '5.67',
      kratko: '60 × 60 · Kúpeľňa, WC',
      riadky: ['d1:hl', 'd1:spar'],
      miestnosti: [
        { kod: 'm5', nazov: 'Kúpeľňa', hodnota: '4.32', hruba: '4.32', odpocty: [], chybaRozmer: false },
        { kod: 'm6', nazov: 'WC', hodnota: '1.35', hruba: '1.35', odpocty: [], chybaRozmer: false },
      ],
    })
  })

  it('vlastný formát 90 × 90 za 50 € diagonálne = 57,50 € / m²; bez prepisu pásmo „formát do 90 cm“ × 1,15', () => {
    const f90 = { id: 'x-90', nazov: '90 × 90', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: { a: '90', b: '90' } }
    const v = vyskyt('d1', { miestnosti: ['m5'], parametre: { format: 'x-90', klad: 'diag' } })
    const sPrepisom = konfig({ dlazba: [v] }, { vlastneVolby: { 'dlazba.format': [f90] }, prepisyCien: { 'dlazba.format.x-90': { predajMj: '50', nakupMj: null } } })
    const r = riadok(sPrepisom, 'd1:hl')
    expect(r).toMatchObject({ rezim: 'fixed', pevnaCena: '57.5', nakupMj: '44.0795', katalogPolozkaId: idKatalogu01('Pokládka dlažby – formát do 90 cm') })
    expect(r?.predmet).toBe('Pokládka dlažby 90 × 90 cm, diagonálne – Kúpeľňa')
    const m = vypocitajModul(modulZGenerovania(gen(sPrepisom), '0.2'), { vymery: null, sadzbaDph: '0' })
    expect(m.polozky['d1:hl']?.predajMj).toBe('57.5')
    expect(gen(sPrepisom).vyskyty.d1?.cena).toMatchObject({ zdroj: 'vlastna', kluc: 'dlazba.format.x-90' })
    const bezPrepisu = konfig({ dlazba: [v] }, { vlastneVolby: { 'dlazba.format': [f90] } })
    expect(riadok(bezPrepisu, 'd1:hl')).toMatchObject({ rezim: 'inherit', nakupMj: '44.0795', pevnaCena: null })
    expect(gen(bezPrepisu).vyskyty.d1?.cena).toMatchObject({ zdroj: 'priklad', popis: 'formát do 90 cm' })
  })

  it('Kompletná rekonštrukcia: 30 riadkov, 2 bez ceny, výskyty 3 · 4 · 2 · 2 · 2 · 2 · 4, plochy z ukážky', () => {
    const k = kompletna()
    const o = odhadVolieb({ ...vstup01(k), prirazka: '0.2', sadzbaDph: '0.23' })
    const g = o.generovanie
    expect(g.chyby).toEqual([])
    expect(o.pocetRiadkov).toBe(30)
    expect(o.bezCeny).toBe(2)
    expect(g.riadky.filter((r) => r.nakupMj === null).map((r) => r.predmet)).toEqual(['Osadenie interiérových dverí', 'Montáž kovania'])
    const vyskytyKroku = def.kroky.map((kr) => Object.values(g.vyskyty).filter((v) => v.krok === kr.id).length)
    expect(vyskytyKroku).toEqual([3, 4, 2, 2, 2, 2, 4])
    const podla = (predmet: string) => g.riadky.find((r) => r.predmet.startsWith(predmet))
    for (const p of ['Odstránenie starej omietky', 'Stierkovanie stien', 'Penetrovanie stien – murárske', 'Montáž podomietkovej sieťky']) {
      expect(podla(p)?.mnozstvo).toBe('195.12')
    }
    expect(podla('Nivelizácia do 3 mm – celý byt')?.mnozstvo).toBe('68.43')
    const farebna = g.riadky.find((r) => r.predmet === 'Maľovanie – farebná, DULUX K 5.07.77 – Obývačka, 1 stena')
    expect(farebna).toMatchObject({ mnozstvo: '13.52', vzorka: '#8DB580' })
    expect(g.vyskyty[farebna?.vyskyt as string]?.riadky).toEqual([`${farebna?.vyskyt}:hl`, `${farebna?.vyskyt}:penSt`])
    const biela = Object.values(g.vyskyty).find((v) => v.dlazdica === 'malba' && v.vzorka === null)
    expect(biela?.miestnosti[0]).toEqual({
      kod: 'm1',
      nazov: 'Obývačka',
      hodnota: '52.2',
      hruba: '65.72',
      odpocty: [{ popis: 'farebná', hodnota: '13.52' }],
      chybaRozmer: false,
    })
    // biela maľba stien v obývačke 43,88 − 13,52 = 30,36 (+ strop 21,84)
    expect(biela?.sucasti.find((s) => s.id === 'penSt')?.mnozstvo).toBe('161.36')
    expect(podla('Silikónovanie')?.mnozstvo).toBe('8.4')
    // overí koordinátor – ukážka zaokrúhľuje ceny na centy
    expect(o.predaj.zaokruhlene).toBe('11478.86')
    expect(o.kroky).toMatchObject({ dvere: { zaokruhlene: '213.00' }, zaver: { zaokruhlene: '732.00' } })
  })
})

describe('odpočty a silikón', () => {
  const malba = (id: string, x: Partial<Vyskyt>) => vyskyt(id, { miestnosti: ['m5'], ...x })

  it('biela − farebná (jedna stena) − obklad v tej istej miestnosti, každý najviac do zvyšku', () => {
    const k = konfig({
      malba: [malba('b', {}), malba('f', { parametre: { farba: 'far', rozsah: 'stena', stena: '2.4' } })],
      obklad: [vyskyt('o', { miestnosti: ['m5'], parametre: { vyska: 'h120' } })],
    })
    const g = gen(k)
    expect(g.vyskyty.b?.miestnosti[0]?.odpocty).toEqual([
      { popis: 'farebná', hodnota: '6.24' },
      { popis: 'obklad', hodnota: '9.12' },
    ])
    expect(g.vyskyty.b?.sucasti.find((s) => s.id === 'penSt')?.mnozstvo).toBe('4.88')
    // obklad po strop zje zvyšok – odpočet nikdy pod nulu
    const poStrop = konfig({ malba: [malba('b', { parametre: { co: 'steny' } }), malba('f', { parametre: { farba: 'far', rozsah: 'stena', stena: '2.4' } })], obklad: [vyskyt('o', { miestnosti: ['m5'] })] })
    expect(gen(poStrop).vyskyty.b?.miestnosti[0]).toMatchObject({ hodnota: '0', odpocty: [{ popis: 'farebná', hodnota: '6.24' }, { popis: 'obklad', hodnota: '14' }] })
    expect(riadok(poStrop, 'b:hl')).toBeUndefined()
  })

  it('výskyt s vlastným množstvom sa neodpočítava; farebný strop; obklad inde sa neodpočíta', () => {
    const k = konfig({
      malba: [malba('b', {}), malba('f', { parametre: { farba: 'far', co: 'stropy' } }), malba('v', { parametre: { farba: 'far' }, vlastne: '5' })],
      obklad: [vyskyt('o', { miestnosti: ['m6'] }), vyskyt('ov', { miestnosti: ['m5'], vlastne: '3' })],
    })
    const g = gen(k)
    expect(g.vyskyty.b?.miestnosti[0]?.odpocty).toEqual([{ popis: 'farebný strop', hodnota: '4.32' }])
    expect(g.vyskyty.b?.mnozstvo).toBe('20.24')
    // vlastné množstvo: prvý člen (steny) dostane celé množstvo, stropy 0
    expect(g.vyskyty.v).toMatchObject({ mnozstvo: '5', vlastne: true, miestnosti: [], kratko: 'Farebná · vlastné množstvo' })
    expect(g.vyskyty.v?.sucasti.map((s) => [s.id, s.mnozstvo])).toEqual([
      ['penSt', '5'],
      ['penSp', '0'],
    ])
    expect(riadok(k, 'v:hl')?.predmet).toBe('Maľovanie – farebná, steny a stropy – vlastné množstvo')
  })

  it('silikón = obvod miestností s obkladom bez duplicít, bez výskytov s vlastným množstvom; vlastné množstvo silikónu', () => {
    const k = konfig({
      obklad: [vyskyt('o1', { miestnosti: ['m6', 'm5'] }), vyskyt('o2', { miestnosti: ['m5'] }), vyskyt('o3', { miestnosti: ['m2'], vlastne: '4' })],
      silikon: [vyskyt('s')],
    })
    const g = gen(k)
    expect(g.vyskyty.s).toMatchObject({ mnozstvo: '13.2', vlastne: false })
    expect(g.vyskyty.s?.miestnosti.map((m) => [m.nazov, m.hodnota])).toEqual([
      ['Kúpeľňa', '8.4'],
      ['WC', '4.8'],
    ])
    const vlastne = konfig({ obklad: [vyskyt('o1', { miestnosti: ['m5'] })], silikon: [vyskyt('s', { vlastne: '2.345' })] })
    expect(gen(vlastne).vyskyty.s).toMatchObject({ mnozstvo: '2.35', vlastne: true })
    // detaily k obkladu bez obkladu sa negenerujú
    expect(gen(konfig({ silikon: [vyskyt('s')], jolly: [vyskyt('j')] })).riadky).toEqual([])
  })
})

describe('množstvá, súčasti a vlastná práca', () => {
  it('kusy na celé, vypínač, ručné na 2 miesta, rozmer s predvolenou výškou a vlastným rozmerom', () => {
    const k = konfig({
      parapety: [vyskyt('p', { kusy: '2.5' })],
      doprava: [vyskyt('dop')],
      jolly: [vyskyt('j')],
      listy: [vyskyt('l', { vlastne: '6.555' })],
      obklad: [vyskyt('o', { miestnosti: ['m5'] })],
      priecky: [vyskyt('pr'), vyskyt('pr2', { rozmer: { dlzka: '4.5', vyska: '2.75' }, parametre: { hr: 'h30' } })],
    })
    const g = gen(k)
    const q = (kl: string) => g.riadky.find((r) => r.konfigKluc === kl)?.mnozstvo
    expect([q('p:hl'), q('dop:hl'), q('j:hl'), q('l:hl'), q('pr:hl'), q('pr2:hl')]).toEqual(['3', '1', '4', '6.56', '7.8', '12.38'])
    expect(g.vyskyty.pr2).toMatchObject({ rozmer: { dlzka: '4.5', vyska: '2.75' }, kratko: 'do 30 cm · 4,50 × 2,75 m' })
    expect(g.riadky.find((r) => r.konfigKluc === 'pr2:hl')?.predmet).toBe('Demontáž nenosnej priečky do 30 cm, 4,50 × 2,75 m')
  })

  it('súčasti: zapnutie, ručné množstvo, obvod bez dverí, počet miestností, štvorec pri vlastnom množstve', () => {
    const k = konfig({
      plavajuca: [
        vyskyt('a', { miestnosti: ['m1', 'm3'], sucasti: { prechod: { zapnuta: true } } }),
        vyskyt('b', { vlastne: '25', sucasti: { prechod: { zapnuta: true } } }),
        vyskyt('c', { miestnosti: ['m4'], sucasti: { sokel: { mnozstvo: '10.555' }, prechod: { zapnuta: true, mnozstvo: '3' } } }),
      ],
      dlazba: [vyskyt('d', { vlastne: '9', sucasti: { sokel: { zapnuta: true } } })],
      intDvere: [vyskyt('i', { kusy: '3', sucasti: { skr: { zapnuta: true } } })],
    })
    const g = gen(k)
    const s = (v: string, id: string) => g.vyskyty[v]?.sucasti.find((x) => x.id === id)
    expect(s('a', 'sokel')).toMatchObject({ mnozstvo: '31.2', zapnuta: true, rucne: false })
    expect(s('a', 'prechod')?.mnozstvo).toBe('1.8')
    expect(s('b', 'sokel')?.mnozstvo).toBe('20')
    expect(s('b', 'prechod')?.mnozstvo).toBe('0.9')
    expect(s('c', 'sokel')).toMatchObject({ mnozstvo: '10.56', rucne: true })
    expect(s('c', 'prechod')).toMatchObject({ mnozstvo: '3', rucne: true })
    expect(s('d', 'sokel')?.mnozstvo).toBe('12')
    expect(g.riadky.find((r) => r.konfigKluc === 'i:skr')).toMatchObject({ mnozstvo: '3', nakupMj: null, sekcia: 'Montáž dverí' })
    expect(g.riadky.find((r) => r.konfigKluc === 'a:sokel')?.predmet).toBe('Montáž soklových profilov – Obývačka, Spálňa')
    // vypnutá súčasť: v rozpise je, riadok nie
    const vyp = gen(konfig({ dlazba: [vyskyt('d', { miestnosti: ['m5'], sucasti: { spar: { zapnuta: false } } })] }))
    expect(vyp.riadky.map((r) => r.konfigKluc)).toEqual(['d:hl'])
    expect(vyp.vyskyty.d?.sucasti[0]).toMatchObject({ id: 'spar', zapnuta: false, mnozstvo: '4.32', zdrojCeny: 'cennik' })
  })

  it('vlastná práca zo zákazky: kusy, ručne, z miestností; cena z cenníka alebo prepis; neznámy krok', () => {
    const k = konfig(
      { 'x-a': [vyskyt('va', { kusy: '2' })], 'x-b': [vyskyt('vb')], 'x-c': [vyskyt('vc', { miestnosti: ['m1', 'm2'] })], 'x-d': [vyskyt('vd')] },
      {
        vlastneDlazdice: [
          { id: 'x-a', krok: 'zaver', nazov: 'Montáž lišty', mj: 'ks', katalog: null, mnozstvo: 'kusy' },
          { id: 'x-b', krok: 'zaver', nazov: 'Hodinová práca', mj: 'hod', katalog: idKatalogu01('Zakrývanie'), mnozstvo: 'rucne' },
          { id: 'x-c', krok: 'malovanie', nazov: 'Tapetovanie', mj: 'm²', katalog: null, mnozstvo: { velicina: 'steny' } },
          { id: 'x-d', krok: 'nie-je', nazov: 'Stratená', mj: 'ks', katalog: null, mnozstvo: 'kusy' },
        ],
        prepisyCien: { 'x-a': { predajMj: '12', nakupMj: '10' } },
      },
    )
    const g = gen(k)
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.rezim, r.pevnaCena, r.nakupMj, r.sekcia])).toEqual([
      ['vc:hl', 'Tapetovanie – Obývačka, Kuchyňa', '72.72', 'inherit', null, null, 'Práce maliarske'],
      ['va:hl', 'Montáž lišty', '2', 'fixed', '12', '10', 'Ostatné práce'],
      ['vb:hl', 'Hodinová práca', '1', 'inherit', null, '80', 'Ostatné práce'],
    ])
    expect(g.vyskyty.va?.cena.zdroj).toBe('vlastna')
    expect(g.chyby).toEqual([{ kod: 'neznamyKrok', dlazdica: 'x-d', vyskyt: null, sprava: 'Vlastná práca „Stratená“ patrí kroku, ktorý definícia nemá.' }])
    expect(dlazdicaVlastnejPrace({ id: 'x', krok: 'zaver', nazov: 'N', mj: 'ks', katalog: null, mnozstvo: 'rucne' }).mnozstvo).toEqual({ druh: 'rucne', predvolene: '1' })
  })
})

describe('odolnosť', () => {
  it('miestnosť, ktorá už nie je, sa ticho vynechá; chýbajúci rozmer prispeje nulou', () => {
    const miestnosti = miestnostiVzoru().map((m) => (m.kod === 'm6' ? { ...m, dlzka: null } : m))
    const g = gen(konfig({ dlazba: [vyskyt('d', { miestnosti: ['m5', 'm9', 'm6', 'm5'] })] }), miestnosti)
    expect(g.vyskyty.d?.miestnosti.map((m) => [m.kod, m.hodnota, m.chybaRozmer])).toEqual([
      ['m5', '4.32', false],
      ['m6', '0', true],
    ])
    expect(g.riadky[0]?.predmet).toBe('Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC')
  })

  it('neznáma voľba, neznáma dlaždica a duplicitný výskyt: chyby, riadok nevznikne', () => {
    const k = konfig({ dlazba: [vyskyt('d', { miestnosti: ['m5'], parametre: { format: 'zly' } }), vyskyt('e', { miestnosti: ['m6'] })], nieco: [vyskyt('n')], malba: [vyskyt('e')] })
    const g = gen(k)
    expect(g.chyby.map((c) => [c.kod, c.dlazdica, c.vyskyt])).toEqual([
      ['neznamaDlazdica', 'nieco', null],
      ['neznamaVolba', 'dlazba', 'd'],
      ['duplicitnyVyskyt', 'malba', 'e'],
    ])
    expect(g.riadky.map((r) => r.konfigKluc)).toEqual(['e:hl', 'e:spar'])
    // skrytý parameter s neznámou voľbou nevadí
    expect(gen(konfig({ malba: [vyskyt('m', { miestnosti: ['m1'], parametre: { rozsah: 'zly' } })] })).chyby).toEqual([])
  })

  it('prázdna definícia, vypnutá dlaždica a dlaždica bez výskytu nevyrobia nič', () => {
    const prazdna: DefiniciaKonfiguratora = { ...def, kroky: [], rychleStarty: [] }
    expect(generujModul({ ...vstup01(konfig({ dlazba: [vyskyt('d', { miestnosti: ['m5'] })] })), definicia: prazdna })).toEqual({
      riadky: [],
      vyskyty: {},
      chyby: [{ kod: 'neznamaDlazdica', dlazdica: 'dlazba', vyskyt: null, sprava: 'Dlaždica „dlazba“ v definícii nie je – jej riadky sa nevyrobia.' }],
    })
    const vypnuta = prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: false, vyskyty: [vyskyt('d', { miestnosti: ['m5'] })] }, malba: { zapnuta: true, vyskyty: [] } } })
    expect(gen(vypnuta)).toEqual({ riadky: [], vyskyty: {}, chyby: [] })
  })

  it('člen bez platnej podmienky, vlastné množstvo bez členov, súčasti mimo miestností (vlastná definícia)', () => {
    const dl: Dlazdica = {
      ...(def.kroky[0]!.dlazdice[1] as Dlazdica),
      id: 'test',
      mnozstvo: {
        druh: 'miestnosti',
        cleny: [{ id: 'y', velicina: 'jednaStena', parameter: 'nie-je', podmienka: null }],
        predvoleneMiestnosti: { druh: 'vsetky' },
        odhadPriVlastnom: null,
      },
      odpocty: [{ ak: null, clen: 'x', odcitaj: { dlazdica: 'test', ak: null, cleny: ['x'] }, popis: 'x' }],
      sucasti: [
        { id: 'pev', nazov: 'P', nazovRiadku: ['Pevná'], mj: null, sekcia: 'Iná', cena: { druh: 'ziadna' }, mnozstvo: { druh: 'pevne', mnozstvo: '2' }, zapnuta: true, upravitelna: false },
        { id: 'obv', nazov: 'O', nazovRiadku: ['Obvod'], mj: 'bm', sekcia: null, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'miestnosti', velicina: 'obvod' }, zapnuta: true, upravitelna: false },
        { id: 'cl', nazov: 'C', nazovRiadku: ['Členy'], mj: null, sekcia: null, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'cleny', cleny: ['y'] }, zapnuta: true, upravitelna: false },
      ],
    }
    const kusovy: Dlazdica = { ...dl, id: 'kus', mnozstvo: { druh: 'kusy', predvolene: '1' }, odpocty: [] }
    const bezClenov: Dlazdica = { ...dl, id: 'bez', mnozstvo: { druh: 'miestnosti', cleny: [], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null }, odpocty: [] }
    const d2: DefiniciaKonfiguratora = { ...def, kroky: [{ ...def.kroky[0]!, dlazdice: [dl, kusovy, bezClenov], detaily: null }] }
    const k = konfig({
      test: [vyskyt('t', { vlastne: '7' }), vyskyt('u', { miestnosti: ['m1'] }), vyskyt('z', { vlastne: '-5' })],
      kus: [vyskyt('k')],
      bez: [vyskyt('w', { vlastne: '3' })],
    })
    const g = generujModul({ ...vstup01(k), definicia: d2 })
    expect(g.riadky.map((r) => [r.konfigKluc, r.mnozstvo, r.sekcia])).toEqual([
      ['t:hl', '7', 'Práce búracie'],
      ['t:pev', '2', 'Iná'],
      ['t:cl', '7', 'Práce búracie'],
      ['u:pev', '2', 'Iná'],
      ['u:obv', '18.8', 'Práce búracie'],
      ['z:pev', '2', 'Iná'],
      ['k:hl', '1', 'Práce búracie'],
      ['k:pev', '2', 'Iná'],
      ['w:hl', '3', 'Práce búracie'],
      ['w:pev', '2', 'Iná'],
    ])
  })
})

describe('determinizmus a náhodné voľby', () => {
  it('dvakrát ten istý vstup dá zhodný JSON; poradie kľúčov vstupu výstup nezmení', () => {
    const k = kompletna()
    const a = JSON.stringify(gen(k))
    expect(JSON.stringify(gen(structuredClone(k)))).toBe(a)
    const otoc = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).reverse())
    const prehodene: KonfigModulu = {
      ...k,
      ceny: otoc(k.ceny),
      dlazdice: otoc(Object.fromEntries(Object.entries(k.dlazdice).map(([id, s]) => [id, { ...s, vyskyty: s.vyskyty.map((v) => ({ ...v, parametre: otoc(v.parametre) })) }]))),
    }
    expect(JSON.stringify(gen(prehodene))).toBe(a)
  })

  it('náhodné voľby: množstvá ≥ 0, ceny a množstvá vojdú do stĺpcov, konfigKluc jedinečné', () => {
    let seed = 20261114
    const nahodne = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const vyber = <T,>(pole: readonly T[]): T => pole[Math.floor(nahodne() * pole.length)] as T
    const cislo = (max: number, miest: number) => (nahodne() * max).toFixed(miest)
    const vsetky = dlazdiceModulu(def, prazdnyKonfig())
    for (let beh = 0; beh < 60; beh++) {
      const miestnosti = miestnostiVzoru().map((m) => ({ ...m, dlzka: nahodne() < 0.1 ? null : cislo(12, 3), sirka: cislo(9, 3), vyska: nahodne() < 0.5 ? null : cislo(4, 2), dvere: Math.floor(nahodne() * 6), okna: Math.floor(nahodne() * 4) }))
      const dlazdice: Record<string, StavDlazdice> = {}
      let n = 0
      for (const x of vsetky) {
        if (nahodne() < 0.4) continue
        const vyskyty: Vyskyt[] = []
        const pocet = 1 + Math.floor(nahodne() * 3)
        for (let i = 0; i < pocet; i++) {
          const parametre: Vyskyt['parametre'] = {}
          for (const p of x.dlazdica.parametre) {
            if ('volby' in p) parametre[p.id] = vyber(p.volby).id
            else if (p.typ === 'prepinac') parametre[p.id] = nahodne() < 0.5
            else if (p.typ === 'cislo') parametre[p.id] = cislo(8, 2)
          }
          vyskyty.push(
            vyskyt(`n${++n}`, {
              parametre,
              miestnosti: miestnosti.filter(() => nahodne() < 0.5).map((m) => m.kod),
              vlastne: nahodne() < 0.2 ? cislo(80, 3) : null,
              kusy: nahodne() < 0.5 ? cislo(9, 0) : null,
              rozmer: nahodne() < 0.5 ? { dlzka: cislo(9, 3), vyska: cislo(4, 3) } : null,
              sucasti: Object.fromEntries(x.dlazdica.sucasti.map((s) => [s.id, nahodne() < 0.5 ? { zapnuta: nahodne() < 0.5 } : { mnozstvo: cislo(30, 3) }])),
            }),
          )
        }
        dlazdice[x.dlazdica.id] = { zapnuta: true, vyskyty }
      }
      const g = gen(prazdnyKonfig({ dlazdice }), miestnosti)
      expect(g.chyby).toEqual([])
      const kluce = g.riadky.map((r) => r.konfigKluc)
      expect(new Set(kluce).size).toBe(kluce.length)
      for (const r of g.riadky) {
        expect(RE_KONFIG_KLUC.test(r.konfigKluc)).toBe(true)
        expect(Number(r.mnozstvo)).toBeGreaterThan(0)
        doStlpca(r.mnozstvo, 'mnozstvo', r.predmet)
        for (const c of [r.nakupMj, r.pevnaCena, r.cennikovaCena]) if (c !== null) doStlpca(c, 'cenaMj', r.predmet)
        expect(r.predmet.length).toBeLessThanOrEqual(500)
        const p = polozkaZRiadku(r, { id: r.konfigKluc, sekciaId: 's', poradie: 1 })
        expect(p).toMatchObject({ konfigKluc: r.konfigKluc, zapocitana: true, udaje: {}, vazba: null, dodavatel: '' })
      }
    }
  })
})

describe('stav modulu: aktívne dlaždice, odporúčania', () => {
  it('detaily iba pri obklade; odporúčanie kontajnera pri búraní bez kontajnera', () => {
    const k = konfig({ omietka: [vyskyt('o', { miestnosti: ['m1'] })], silikon: [vyskyt('s')] })
    expect([...aktivneDlazdice(def, k)]).toEqual(['omietka'])
    expect(maVyskyt(k, 'silikon')).toBe(true)
    expect(maVyskyt(k, 'obklad')).toBe(false)
    const buranie = def.kroky[0]!.odporucania[0]!
    expect(platiStav(def, k, buranie.podmienka)).toBe(true)
    expect(platiStav(def, konfig({ omietka: [vyskyt('o')], kontajner: [vyskyt('k')] }), buranie.podmienka)).toBe(false)
    expect(platiStav(def, konfig({}), buranie.podmienka)).toBe(false)
    expect(platiStav(def, k, { krok: 'obklady' })).toBe(false)
    // detaily s podmienkou na krok
    const d2: DefiniciaKonfiguratora = { ...def, kroky: def.kroky.map((kr) => (kr.detaily ? { ...kr, detaily: { ...kr.detaily, podmienka: { krok: 'obklady' } } } : kr)) }
    expect([...aktivneDlazdice(d2, konfig({ obklad: [vyskyt('o')], silikon: [vyskyt('s')] }))]).toEqual(['obklad', 'silikon'])
    expect([...aktivneDlazdice(d2, konfig({ omietka: [vyskyt('o')] }))]).toEqual(['omietka'])
  })
})
