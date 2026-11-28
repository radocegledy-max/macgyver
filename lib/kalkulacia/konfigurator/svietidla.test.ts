/**
 * Konfigurátor 10 Svietidlá (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §3.5 – §3.6): definícia (karty veci, prepojenie na
 * svetlá 04 s voľbou podľa značky miestnosti a „nenavrhovať“, overenie bez chýb aj so zdrojom 04, zod round-trip),
 * zlatá sada na cent nad miestnosťami šablóny – vzorová zákazka (kontrola Excelu 983,61 € – 4 riadky `own` s prirážkou
 * na 10 miest), sada s dvoma textilnými tienidlami, štart „Podľa elektroinštalácie“ so zmenami a LED pásmi –
 * a hraničné prípady (karta bez kusu, vypnutý hlavný riadok, vlastná karta, zaniknutá miestnosť, „m na pás“).
 */
import { describe, expect, it } from 'vitest'
import { POLOZKY_10 } from '@/lib/data/jadro/definicie/svietidla'
import { definiciaSchema, katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { vecTestu as vec, konfigTestu } from '@/lib/testy/cennik-modulu'
import { definicia04, konfig04, miestnostiSablony04, miestnostiStarsie04, vec04 } from '@/lib/testy/elektroinstalacia'
import { CENNIK_10, definicia10, ine04, prazdnyKonfig10, PRIRAZKA_10 } from '@/lib/testy/svietidla'
import { pridajKartu, uberKus } from '@/lib/konfigurator/dynamicky/akcie'
import type { Miestnost } from '../typy'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu } from './typy'
import { navrhPrepojenia, pridajZoStartu, vyskytySPrepojenia } from './volby'
import { idVyskytov } from '@/lib/testy/konfigurator'

const def = definicia10()
const m = () => miestnostiSablony04()
const odhad = (k: KonfigModulu, mm: Miestnost[] = m()) => odhadVolieb({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_10, sadzbaDph: '0.23' })
const k10 = (dlazdice: Parameters<typeof konfigTestu>[1], x: Partial<KonfigModulu> = {}) => konfigTestu(prazdnyKonfig10(), dlazdice, x)
const riadky = (k: KonfigModulu, mm: Miestnost[] = m()) => odhad(k, mm).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim])
const svietidlo = (id: string, typ: string, kusy: Record<string, number>, inde = 0, x: Parameters<typeof vec>[4] = {}) => vec(id, kusy, { typ }, inde, x)

/** Vzorová zákazka (hárok „Svietidlá“): 9 riadkov s cenou, LED pásy vzoru bez ceny sa nezadajú. */
const VZOR = () =>
  k10({
    svietidlo: [
      svietidlo('zm', 'zavesneMale', { m2: 2 }),
      svietidlo('na', 'nastenne', { m5: 1, m6: 1 }),
      svietidlo('za', 'zavesne', { m1: 1 }),
      svietidlo('bo', 'bodove', { m7: 2 }),
      svietidlo('pl', 'plafon', { m1: 2, m3: 2, m4: 2, m7: 3 }),
      svietidlo('ti', 'tienidla', { m3: 1 }),
      svietidlo('p30', 'plafon30', { m4: 1 }),
    ],
  })

describe('definícia 10', () => {
  it('prejde overením bez chýb aj upozornení, aj so zdrojom 04 (prepojenie na svetlá: kusy s kusmi, voľby tam a tu)', () => {
    expect(overDefiniciu(def)).toEqual({ ok: true, definicia: def })
    expect(overDefiniciu(def, { zdroje: { elektroinstalacia: definicia04() } })).toEqual({ ok: true, definicia: def })
  })

  it('zod round-trip; 12 položiek cenníka (9 firmy + 3 nové – staré LED pásy v ks nie); karty veci bez „Naraz:“ (K9)', () => {
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
    expect(katalogyDefinicie(def)).toHaveLength(12)
    expect(katalogyDefinicie(def)).not.toContain(CENNIK_10.idPolozky('LED pás izba'))
    const dl = def.kroky[0]!.dlazdice[0]!
    expect([dl.kartyVolieb, dl.mnozstvo, dl.navrhyMiestnosti, dl.zvycajne]).toEqual([{ parameter: 'typ', nadpis: 'Pridané svietidlá' }, { druh: 'kusyVMiestnostiach', predvolene: [] }, undefined, undefined])
    expect(dl.prepojenie).toMatchObject({ volby: { zaves: 'zavesne', nast: 'nastenne', pris: 'plafon', bez: null }, inak: 'plafon' })
  })
})

describe('zlatá sada 10 (§3.6) nad miestnosťami šablóny', () => {
  it('B „Jedno svietidlo do každej miestnosti“: plafoniéra 5 · nástenné 2 = 242,61 € (presne 242,607); C + LED pás v kuchyni 2 m a zdroj = 308,61 €', () => {
    const b = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'jedno')!, prazdnyKonfig10(), m(), V, idVyskytov('b'))
    expect(b.preskocene).toEqual([])
    const ob = odhad(b.konfig)
    expect([ob.pocetRiadkov, ob.predaj.zaokruhlene, ob.predaj.presne]).toEqual([2, '242.61', '242.607'])
    expect(ob.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim])).toEqual([
      ['Prisadené stropné – LARISA R 12 – Obývačka, Kuchyňa a 3 ďalšie', '5', 'inherit'],
      ['Nástenné kúpeľňové – NOWODVORSKI BRAZOS 6948 + zdroj – Kúpeľňa, WC', '2', 'own'],
    ])
    // balkón (vonkajšia) sa vynechá – vonku treba IP44 a firma vonkajšie svietidlo v cenníku nemá
    const sBalkonom: Miestnost[] = [...m(), { kod: 'm8', nazov: 'Balkón', poradie: 8, dlzka: '3', sirka: '1.2', vyska: null, dvere: 1, okna: 0, znacky: ['vonkajsia'] }]
    expect(odhad(pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'jedno')!, prazdnyKonfig10(), sBalkonom, V, idVyskytov('b')).konfig, sBalkonom).generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['5', '2'])
    const c = odhad(pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'jednoLed')!, prazdnyKonfig10(), m(), V, idVyskytov('c')).konfig)
    expect([c.pocetRiadkov, c.predaj.zaokruhlene, c.predaj.presne, c.generovanie.riadky.slice(2).map((r) => [r.predmet, r.mnozstvo])]).toEqual([
      4,
      '308.61',
      '308.607',
      [
        ['LED pás 24 V s hliníkovým profilom, IP20 – Kuchyňa', '2'],
        ['Napájací zdroj pre LED pás 24 V, 60 W – Kuchyňa', '1'],
      ],
    ])
  })

  it('štarty bez miestností: „Jedno svietidlo …“ nemá kam pridať; LED pás bez kuchyne sa nepridá', () => {
    const prazdna = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'jedno')!, prazdnyKonfig10(), [], V, idVyskytov('p'))
    expect(odhad(prazdna.konfig, []).pocetRiadkov).toBe(0)
    // stíšená karta / veta „… sa nepridá – zákazka nemá vhodnú miestnosť“ (pohľad)
    expect(prazdna.preskocene.map((x) => [x.dlazdica.id, x.dovod, 'miesto' in x ? x.miesto : null])).toEqual([['svietidlo', 'bezMiesta', 'vhodna']])
    expect(def.rychleStarty.map((s) => s.bezMiesta ?? null)).toEqual(['V Elektroinštalácii zatiaľ nie sú svetlá v miestnostiach.', 'Zákazka zatiaľ nemá miestnosti.', 'Zákazka zatiaľ nemá miestnosti.'])
    const bezKuchyne = m().filter((x) => !x.znacky.includes('kuchyna'))
    const c = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'jednoLed')!, prazdnyKonfig10(), bezKuchyne, V, idVyskytov('c'))
    expect(c.konfig.dlazdice.ledpas).toBeUndefined()
    expect(c.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['ledpas', 'bezMiesta']])
    expect(odhad(c.konfig, bezKuchyne).generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['4', '2'])
  })

  it('D vzorová zákazka = 983,61 € (presne 983,608000000408) – Excel 983,608 na cent; 4 pevné ceny ako `own` s prirážkou na 10 miest', () => {
    const o = odhad(VZOR())
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([9, 0, '983.61', '983.608000000408'])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim, r.vlastnaPrirazka ?? null])).toEqual([
      ['Závesné stropné – IDEAL LUX 232690 A-LINE SP1 D13 – Kuchyňa 2×', '2', 'own', '0.4285714286'],
      ['Nástenné kúpeľňové – NOWODVORSKI BRAZOS 6948 + zdroj – Kúpeľňa, WC', '2', 'own', '0.25'],
      ['Závesné stropné – NOWODVORSKI WORKS 6612 + zdroj – Obývačka', '1', 'own', '0.2497951752'],
      ['Stropné – NOWODVORSKI EYE 8930 + zdroj – Chodba 2×', '2', 'own', '0.25'],
      // viac ako dve miestnosti skráti názov riadku ako 03 („A, B a 2 ďalšie“), návrh mal všetky štyri
      ['Prisadené stropné – LARISA R 12 – Obývačka 2×, Spálňa 2× a 2 ďalšie', '9', 'inherit', null],
      ['Doplnky k závesnému svietidlu – KOMBIX 2 + svetelný zdroj 2ks G13026 – Spálňa', '1', 'inherit', null],
      ['Závesné stropné tienidlo – RENDL DOUBLE KOMBIX 2 R11553 – Spálňa', '2', 'inherit', null],
      ['Doplnky k závesnému svietidlu – DIFFUSER R 40 – Spálňa', '2', 'inherit', null],
      ['Stropné prisadené – RENDL LARISA R 30 – Detská izba', '1', 'inherit', null],
    ])
    // riadky IDEAL LUX a WORKS sa od Excelu líšia o menej ako 1·10⁻⁸ € (K1) – súčet na cent rovnaký
    expect(o.generovanie.riadky[0]!.udaje).toMatchObject({ vyrobca: 'IDEAL LUX', kodProduktu: 'IDL 232690' })
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ svietidla: '983.61' })
  })

  it('F jedna sada s dvoma textilnými tienidlami = 297,32 € (presne 297,315): základňa + 2 tienidlá + 2 difuzéry', () => {
    const o = odhad(k10({ svietidlo: [svietidlo('t', 'tienidla', { m1: 1 })] }))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([3, '297.32', '297.315'])
    expect(o.generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['1', '2', '2'])
  })

  it('E A + v Obývačke sada s tienidlami a plafoniéra 30 W namiesto 2 plafoniér + LED pás kuchyňa 2,4 m + LED pás kúpeľňa = 974,36 € / 11', () => {
    const k = k10({
      svietidlo: [
        svietidlo('pl', 'plafon', { m3: 2, m4: 2, m7: 3 }),
        svietidlo('bo', 'bodove', { m2: 3 }),
        svietidlo('na', 'nastenne', { m5: 3, m6: 1 }),
        svietidlo('ti', 'tienidla', { m1: 1 }),
        svietidlo('p30', 'plafon30', { m1: 1 }),
      ],
      ledpas: [vec('lk', { m2: 1 }, {}, 0, { sucasti: { pas: { krat: '2.4' } } })],
      ledpasKupelna: [vec('lb', { m5: 1 })],
    })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([11, '974.36', '974.364'])
    expect(o.generovanie.riadky.slice(7).map((r) => [r.predmet, r.mnozstvo, r.mj])).toEqual([
      ['LED pás 24 V s hliníkovým profilom, IP20 – Kuchyňa', '2.4', 'm'],
      ['Napájací zdroj pre LED pás 24 V, 60 W – Kuchyňa', '1', 'ks'],
      ['LED pás 24 V s hliníkovým profilom, IP65 – Kúpeľňa', '1.5', 'm'],
      ['Napájací zdroj pre LED pás 24 V, 60 W – Kúpeľňa', '1', 'ks'],
    ])
    expect(Object.fromEntries(Object.entries(o.kroky).map(([kr, s]) => [kr, s.zaokruhlene]))).toEqual({ svietidla: '837.26', led: '137.10' })
    // „m na pás“: upravené 2 → 2,4 (štítok „upravené · pôvodne 2“)
    expect(o.generovanie.vyskyty.lk?.sucasti[0]?.naKus).toEqual({ krat: '2.4', povodne: '2', upravene: true })
  })

  it('LED pás kuchyňa s predvoleným „m na pás“: 1 pás × 2 m = 33,00 € + zdroj 33,00 € = 66,00 €; dva pásy 132,00 €', () => {
    expect(riadky(k10({ ledpas: [vec('l', { m2: 1 })] }))).toEqual([
      ['LED pás 24 V s hliníkovým profilom, IP20 – Kuchyňa', '2', 'inherit'],
      ['Napájací zdroj pre LED pás 24 V, 60 W – Kuchyňa', '1', 'inherit'],
    ])
    expect(odhad(k10({ ledpas: [vec('l', { m2: 1 })] })).predaj.zaokruhlene).toBe('66.00')
    expect(odhad(k10({ ledpas: [vec('l', { m2: 2 })] })).predaj.zaokruhlene).toBe('132.00')
    expect(odhad(k10({ ledpasKupelna: [vec('l', { m5: 1 })] })).predaj.zaokruhlene).toBe('64.50')
  })
})

describe('zlatá sada 10 – štart „Podľa elektroinštalácie“ nad svetlami 04 (J-N4-1, J-N4-2)', () => {
  const start = (id: string, mm: Miestnost[] = m(), ine = ine04(mm), k = prazdnyKonfig10()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, mm, V, idVyskytov('a'), undefined, ine)

  it('A nad štartom 04 „Kompletná“: plafoniéra 9 · bodové 3 · nástenné 4 = 526,21 € (presne 526,209) – „Stropné“ podľa značky miestnosti', () => {
    const a = start('elektro')
    expect(a.preskocene).toEqual([])
    const o = odhad(a.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([3, 0, '526.21', '526.209'])
    expect(a.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '2', m3: '2', m4: '2', m7: '3' }, inde: '0' }],
      ['bodove', { miestnosti: { m2: '3' }, inde: '0' }],
      ['nastenne', { miestnosti: { m5: '3', m6: '1' }, inde: '0' }],
    ])
  })

  it('G zákazka bez WC = 495,54 €; H miestnosti staršej zákazky (Chodba bez značky → 04 dá 1 svetlo) = 453,70 €', () => {
    const bezWc = m().filter((x) => x.nazov !== 'WC')
    const g = odhad(start('elektro', bezWc).konfig, bezWc)
    expect([g.pocetRiadkov, g.predaj.zaokruhlene, g.generovanie.riadky.map((r) => r.mnozstvo)]).toEqual([3, '495.54', ['9', '3', '3']])
    const starsie = miestnostiStarsie04()
    const h = odhad(start('elektro', starsie).konfig, starsie)
    expect([h.pocetRiadkov, h.predaj.zaokruhlene, h.generovanie.riadky.map((r) => r.mnozstvo)]).toEqual([3, '453.70', ['7', '3', '4']])
  })

  it('E štart A, potom v Obývačke sada s tienidlami a plafoniéra 30 W namiesto 2 plafoniér a dva LED pásy = 974,36 €', () => {
    const a = start('elektro').konfig
    const sv = a.dlazdice.svietidlo!.vyskyty.map((v) => (v.parametre.typ === 'plafon' ? { ...v, rozmiestnenie: { miestnosti: { m3: '2', m4: '2', m7: '3' }, inde: '0' } } : v))
    const e = {
      ...a,
      dlazdice: {
        svietidlo: { zapnuta: true, vyskyty: [...sv, svietidlo('ti', 'tienidla', { m1: 1 }), svietidlo('p30', 'plafon30', { m1: 1 })] },
        ledpas: { zapnuta: true, vyskyty: [vec('lk', { m2: 1 }, {}, 0, { sucasti: { pas: { krat: '2.4' } } })] },
        ledpasKupelna: { zapnuta: true, vyskyty: [vec('lb', { m5: 1 })] },
      },
    }
    expect([odhad(e).pocetRiadkov, odhad(e).predaj.zaokruhlene]).toEqual([11, '974.36'])
  })

  it('mapovanie: závesné zo 04 aj v kuchyni = Závesné Ø 33 cm (mapovanie pred značkou), „iba vývod“ sa nenavrhne, kusy „Inde“ tiež nie', () => {
    const k04 = konfig04({ svetla: [vec04('z', { m2: 2 }, 0, { parametre: { svietidlo: 'zaves' } }), vec04('b', { m1: 2 }, 0, { parametre: { svietidlo: 'bez' } }), vec04('s', { m5: 1 }, 3, { parametre: { svietidlo: 'strop' } })] })
    const dl = def.kroky[0]!.dlazdice[0]!
    expect(vyskytySPrepojenia(dl, ine04(m(), k04), m())).toEqual([
      { volba: 'zavesne', kody: ['m2'], rozmiestnenie: { miestnosti: { m2: '2' }, inde: '0' } },
      { volba: 'nastenne', kody: ['m5'], rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' } },
    ])
    // 04 vypnutý alebo bez svetiel – štart stíšený, nič sa nepridá
    const vyp = start('elektro', m(), ine04(m(), undefined, false))
    expect([vyp.preskocene.map((x) => x.dovod), Object.keys(vyp.konfig.dlazdice)]).toEqual([['bezMiesta'], []])
    // miestnosť, kde už svietidlo je, sa znova nenavrhne (iba pridáva)
    const uz = k10({ svietidlo: [svietidlo('n', 'nastenne', { m5: 1 })] })
    expect(navrhPrepojenia(def, uz, dl, ine04(), m()).find((x) => x.volba === 'nastenne')).toEqual({ volba: 'nastenne', kody: ['m6'], rozmiestnenie: { miestnosti: { m6: '1' }, inde: '0' } })
  })

  it('karta veci (J-N4-3): ťuk na kartu = svietidlo bez kusu (žiadny riadok); „−“ na poslednom kuse kartu nechá; štart do pridanej karty iba do prázdnych miestností', () => {
    const k = { definicia: def, miestnosti: m(), vypocet: V, noveId: idVyskytov('k') }
    const p = pridajKartu(k, prazdnyKonfig10(), 'svietidlo', 'plafon')
    expect(p.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([['plafon', { miestnosti: {}, inde: '0' }]])
    expect(odhad(p.konfig).pocetRiadkov).toBe(0)
    const jeden = k10({ svietidlo: [svietidlo('p', 'plafon', { m1: 1 })] })
    expect(uberKus(k, jeden, 'svietidlo', 'p', 'm1').konfig.dlazdice.svietidlo?.vyskyty.map((v) => v.rozmiestnenie)).toEqual([{ miestnosti: {}, inde: '0' }])
    const doKarty = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'jedno')!, k10({ svietidlo: [svietidlo('p', 'plafon', { m1: 3 })] }), m(), V, idVyskytov('d'))
    expect(doKarty.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie?.miestnosti])).toEqual([
      ['plafon', { m1: '3', m2: '1', m3: '1', m4: '1', m7: '1' }],
      ['nastenne', { m5: '1', m6: '1' }],
    ])
  })
})

describe('hraničné prípady 10 (§3.5)', () => {
  it('karta bez kusu = žiadny riadok; kusy „Inde“ (zákazka bez miestností) = riadok „– Inde“', () => {
    expect(odhad(k10({ svietidlo: [svietidlo('p', 'plafon', {})] })).pocetRiadkov).toBe(0)
    expect(riadky(k10({ svietidlo: [svietidlo('p', 'plafon', {}, 3)] }), [])).toEqual([['Prisadené stropné – LARISA R 12 – Inde 3×', '3', 'inherit']])
  })

  it('vypnutý hlavný riadok sady s tienidlami – tienidlá a difuzéry sa rátajú ďalej (súčasti majú vlastné prepínače)', () => {
    const o = odhad(k10({ svietidlo: [svietidlo('t', 'tienidla', { m1: 1 }, 0, { hlavnyVypnuty: true })] }))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([2, '184.14'])
    const bez = odhad(k10({ svietidlo: [svietidlo('t', 'tienidla', { m1: 1 }, 0, { sucasti: { difuzer: { zapnuta: false } } })] }))
    expect([bez.pocetRiadkov, bez.predaj.zaokruhlene]).toEqual([2, '263.18'])
  })

  it('zaniknutá miestnosť → kusy pod „Inde“ s vetou o odobratej miestnosti; vlastná karta „Luster Maria“ 180 €', () => {
    const g = odhad(k10({ svietidlo: [svietidlo('p', 'plafon', { m1: 2, m9: 1 })] })).generovanie
    expect([g.riadky[0]?.predmet, g.riadky[0]?.mnozstvo, g.vyskyty.p?.inde]).toEqual(['Prisadené stropné – LARISA R 12 – Obývačka 2×, Inde', '3', { kusy: '1', zOdobratych: '1' }])
    const X = 'x-33333333-4444-4555-8666-777777777777'
    const o = odhad(
      k10(
        { svietidlo: [svietidlo('x', X, { m1: 1 })] },
        {
          vlastneVolby: { 'svietidlo.typ': [{ id: X, nazov: 'Luster Maria', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] },
          prepisyCien: { [`svietidlo.typ.${X}`]: { predajMj: '180', nakupMj: '120' } },
        },
      ),
    )
    expect([o.generovanie.riadky.map((r) => [r.predmet, r.katalogPolozkaId]), o.predaj.zaokruhlene]).toEqual([[['Luster Maria – Obývačka', null]], '180.00'])
  })

  it('položka bez ceny (karta „— / ks“) = riadok bez ceny; ceny príkladov LED pásu nesú štítok', () => {
    const bez = odhad(k10({ svietidlo: [svietidlo('p', 'plafon30', { m1: 1 })] }, { ceny: { ...CENNIK_10.snimka(), [CENNIK_10.idPolozky(POLOZKY_10.plafon30)]: { nakupMj: null, cennikovaCena: null, rabat: null, platnostOd: null, priklad: false } } }))
    expect([bez.pocetRiadkov, bez.bezCeny]).toEqual([1, 1])
    expect(odhad(k10({ ledpas: [vec('l', { m2: 1 })] })).generovanie.vyskyty.l?.sucasti.map((s) => s.zdrojCeny)).toEqual(['priklad', 'priklad'])
  })
})
