/**
 * Generátor nad definíciou 09 Batérie / sanita / obklad / dlažba / radiátory (docs/KONFIGURATOR-SANITA.md §2.3, §2.4):
 * zlatá sada na cent nad `MIESTNOSTI_VZORU_01` (Kúpeľňa 2,4 × 1,8, WC so značkou `wc`), 01 = štart „Kúpeľňa“ (dlažba
 * Kúpeľňa + WC 5,67 m², obklad Kúpeľňa po strop 20,24 m²), 03 = štarty „Iba kúpeľňa a WC“ / „Kompletná“. Čísla sú
 * z nezávislého výpočtu `…/podklady/k17/n1/sumy.mjs` (BigInt). Polcentové stavy (umývadlo 179,27, F 374,27) nesú
 * číslo enginu (K1 – riadok `own` s prirážkou na 10 miest). Kontrola Excelu: tie isté veci a množstvá ako 37 položiek
 * vzorovej zákazky = ten istý predaj na cent (5 633,89 €). Ďalej hraničné prípady §2.3 (bez miestností, zaniknutá
 * miestnosť a plocha, 01 vypnutá, vypnutý riadok, vlastná voľba, položka bez ceny) a štarty nad šablónami firmy.
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import {
  definicia09,
  doplnok09,
  idKatalogu09,
  ine09,
  karta09,
  konfig01Kupelna,
  konfig03Start,
  konfig09,
  miestnosti09,
  odkazy09,
  POLOZKY_09 as P,
  prazdnyKonfig09,
  PRIRAZKA_09,
  vec09,
  vstup09,
} from '@/lib/testy/sanita'
import { definiciaSanita } from '@/lib/data/jadro/definicie/sanita'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { sucetRiadkov } from '../modul'
import type { Miestnost } from '../typy'
import { generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, KonfigModulu, VolbaCeny, Vyskyt, ZdrojPrac } from './typy'
import { pridajZoStartu, startZOdporucania } from './volby'
import { pridajKartu, prepniPlochu } from '@/lib/konfigurator/dynamicky/akcie'

const def = definicia09()
const k01 = konfig01Kupelna()
const id01 = (dlazdica: string, i = 0) => k01.dlazdice[dlazdica]!.vyskyty[i]!.id
const odhad = (k: KonfigModulu, zdroje: Record<string, ZdrojPrac> = ine09(k01), m: Miestnost[] = miestnosti09(), d: DefiniciaKonfiguratora = def) =>
  odhadVolieb({ ...vstup09(k, zdroje, m, d), prirazka: PRIRAZKA_09, sadzbaDph: '0.23' })
const start = (id: string, ine: Record<string, ZdrojPrac> = ine09(k01), k: KonfigModulu = prazdnyKonfig09(), m: Miestnost[] = miestnosti09()) =>
  pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, m, V, idVyskytov('s'), ine, ine)
const suma = (o: ReturnType<typeof odhad>) => [o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]
const zaokr = (x: Record<string, { zaokruhlene: string }>) => Object.fromEntries(Object.entries(x).map(([k, s]) => [k, s.zaokruhlene]))
/** Súčty po sekciách cenníka (rozpočet naživo `rozpocetPoSekciach`). */
const sekcie = (o: ReturnType<typeof odhad>) => {
  const ids = new Map<string, string[]>()
  for (const r of o.generovanie.riadky) ids.set(r.sekcia, [...(ids.get(r.sekcia) ?? []), r.konfigKluc])
  return Object.fromEntries([...ids].map(([s, x]) => [s, sucetRiadkov(x, o.modul).zaokruhlene]))
}
const vyskytDlazdice = (k: KonfigModulu, dlazdica: string) => k.dlazdice[dlazdica]!.vyskyty[0]!
/** Prepíše prvý výskyt dlaždice (parametre, súčasti …). */
const uprav = (k: KonfigModulu, dlazdica: string, x: (v: Vyskyt) => Partial<Vyskyt>): KonfigModulu => {
  const v = vyskytDlazdice(k, dlazdica)
  return { ...k, dlazdice: { ...k.dlazdice, [dlazdica]: { zapnuta: true, vyskyty: [{ ...v, ...x(v) }] } } }
}
const pridaj = (k: KonfigModulu, dlazdice: Record<string, Vyskyt[]>): KonfigModulu => ({
  ...k,
  dlazdice: { ...k.dlazdice, ...Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty: [...(k.dlazdice[id]?.vyskyty ?? []), ...vyskyty] }])) },
})

/** Stav A: štart „Kúpeľňa so sprchou“ nad 01 = „Kúpeľňa“. */
const stavA = () => start('sprcha').konfig

describe('zlatá sada 09 – rýchle štarty (§2.4)', () => {
  it('A Kúpeľňa so sprchou: 23 riadkov · 3 561,03 € (presne 3 561,0330000454); kroky 1 255,68 · 69,30 · 1 700,29 · 535,77; sekcie ako Excel', () => {
    const p = start('sprcha')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect(o.generovanie.chyby).toEqual([])
    expect(suma(o)).toEqual([23, 0, '3561.03'])
    expect(o.predaj.presne).toMatch(/^3561\.0330000453/)
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim, r.sekcia])).toEqual([
      ['Dlažba – Kúpeľňa, WC', '6.48', 'm²', 'own', 'Dlažba / Obklad'],
      ['Obklad 60 × 120 cm – Kúpeľňa', '23.04', 'm²', 'own', 'Dlažba / Obklad'],
      ['Škárovacia hmota', '2', 'ks', 'own', 'Dlažba / Obklad'],
      ['Silikón', '2', 'ks', 'own', 'Dlažba / Obklad'],
      ['Ukonč. lista L na dver. otvor', '2', 'ks', 'own', 'Dlažba / Obklad'],
      ['Umývadlo na dosku – Kúpeľňa', '1', 'ks', 'own', 'Umývadlá / Batérie'],
      ['Pileta umývadlová – Kúpeľňa', '1', 'ks', 'own', 'Umývadlá / Batérie'],
      ['Polsifón nábytkový – Kúpeľňa', '1', 'ks', 'own', 'Umývadlá / Batérie'],
      ['Batéria umývadlová stojanková – Kúpeľňa', '1', 'ks', 'inherit', 'Umývadlá / Batérie'],
      ['Sprchové dvere posuvné – Kúpeľňa', '1', 'ks', 'own', 'Sprchový kút / Batéria'],
      ['Podlahový žľab – Kúpeľňa', '1', 'ks', 'own', 'Sprchový kút / Batéria'],
      ['Rošt pre podlahový žľab – Kúpeľňa', '1', 'ks', 'own', 'Sprchový kút / Batéria'],
      ['Sprchový set podomietkový – Kúpeľňa', '1', 'ks', 'own', 'Sprchový kút / Batéria'],
      ['Sprchová hlavica – Kúpeľňa', '1', 'ks', 'own', 'Sprchový kút / Batéria'],
      ['Závesné WC – WC', '1', 'ks', 'own', 'WC'],
      ['Modul podomietkový – WC', '1', 'ks', 'own', 'WC'],
      ['Súprava kotviaca k WC – WC', '1', 'ks', 'own', 'WC'],
      ['Súprava zvukovej izolácie – WC', '1', 'ks', 'own', 'WC'],
      ['Tlačítko ovládacie – WC', '1', 'ks', 'own', 'WC'],
      ['Sedátko pomalé sklápanie – WC', '1', 'ks', 'own', 'WC'],
      ['Radiátor rebrík – Kúpeľňa', '1', 'ks', 'own', 'Radiátor / Ventilátor'],
      ['Záslepka – Kúpeľňa', '1', 'ks', 'own', 'Radiátor / Ventilátor'],
      ['Ventilátor axiálny s časov. – Kúpeľňa', '1', 'ks', 'own', 'Radiátor / Ventilátor'],
    ])
    expect(zaokr(o.kroky)).toEqual({ obklad: '1255.68', doplnky: '69.30', kupelna: '1700.29', radiator: '535.77' })
    expect(sekcie(o)).toEqual({ 'Dlažba / Obklad': '1324.98', 'Umývadlá / Batérie': '179.27', 'Sprchový kút / Batéria': '1157.61', WC: '363.40', 'Radiátor / Ventilátor': '535.77' })
    // s DPH 23 %
    expect(o.modul.dph.sDph).toBe('4380.07')
    // rezerva a balenie: 5,67 + 10 % = 6,24 → 6 balení po 1,08; 20,24 + 10 % = 22,26 → 16 po 1,44
    const dl = o.generovanie.vyskyty[vyskytDlazdice(p.konfig, 'dlazba').id]
    const ob = o.generovanie.vyskyty[vyskytDlazdice(p.konfig, 'obklad').id]
    expect([dl?.rezerva, dl?.balenie]).toEqual([{ percento: '10', zaklad: '5.67' }, { balenie: '1.08', pocet: '6', pred: '6.24' }])
    expect([ob?.rezerva, ob?.balenie]).toEqual([{ percento: '10', zaklad: '20.24' }, { balenie: '1.44', pocet: '16', pred: '22.26' }])
    expect(dl?.plochy?.map((x) => [x.vyskyt, x.mnozstvo])).toEqual([[id01('dlazba'), '5.67']])
    expect(ob?.plochy?.map((x) => [x.vyskyt, x.mnozstvo])).toEqual([[id01('obklad'), '20.24']])
  })

  it('B Kúpeľňa s vaňou: 23 riadkov · 3 205,26 €; vaňa 801,84 €', () => {
    const p = start('vana')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect(suma(o)).toEqual([23, 0, '3205.26'])
    expect(o.predaj.presne).toMatch(/^3205\.2620000000/)
    expect(o.dlazdice.vana?.zaokruhlene).toBe('801.84')
    expect(o.dlazdice.sprcha).toBeUndefined()
  })

  it('C Ako zdravotechnika (03 Iba kúpeľňa a WC): umývadlo a sprcha v Kúpeľni, WC na WC – 15 riadkov · 1 700,29 €', () => {
    const ine = ine09(k01, konfig03Start('kupelna'))
    const p = start('zdravotechnika', ine)
    const o = odhad(p.konfig, ine)
    expect(suma(o)).toEqual([15, 0, '1700.29'])
    expect(o.predaj.presne).toMatch(/^1700\.2860000270/)
    expect(Object.keys(p.konfig.dlazdice).sort()).toEqual(['sprcha', 'umyvadlo', 'wc'])
    expect(vyskytDlazdice(p.konfig, 'umyvadlo')).toMatchObject({ parametre: { bat: 'stoj' }, rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' } })
    expect(vyskytDlazdice(p.konfig, 'wc')).toMatchObject({ parametre: { typ: 'zavesne' }, rozmiestnenie: { miestnosti: { m6: '1' }, inde: '0' } })
  })

  it('C2 Ako zdravotechnika (03 Kompletná): + rebríkový radiátor s tyčou – 18 riadkov · 2 373,64 €; radiátor s tyčou 673,35 €', () => {
    const ine = ine09(k01, konfig03Start('kompletna'))
    const p = start('zdravotechnika', ine)
    const o = odhad(p.konfig, ine)
    expect(suma(o)).toEqual([18, 0, '2373.64'])
    expect(vyskytDlazdice(p.konfig, 'radiator').parametre).toMatchObject({ tyc: true })
    expect(o.dlazdice.radiator?.zaokruhlene).toBe('673.35')
  })

  it('Ako zdravotechnika bez 03 (prázdna, vypnutá): štart nič nepridá', () => {
    for (const ine of [ine09(k01, null), ine09(k01, konfig03Start('kupelna'), { z03: false })]) {
      const p = start('zdravotechnika', ine)
      expect(p.pridane).toEqual([])
      expect(p.konfig.dlazdice).toEqual({})
    }
  })
})

describe('zlatá sada 09 – zostavenia (§2.4)', () => {
  it('D = A + tyč, 2 vešiaky, polička, revízne dvierka, 2 jolly: 28 riadkov · 4 016,44 €', () => {
    let k = uprav(stavA(), 'radiator', (v) => ({ parametre: { ...v.parametre, tyc: true } }))
    k = pridaj(k, { vesiak: [vec09('ve', { m5: 2 })], policka: [vec09('po', { m5: 1 })], revizne: [vec09('re', { m5: 1 })], jolly: [doplnok09('jo')] })
    const o = odhad(k)
    expect(suma(o)).toEqual([28, 0, '4016.44'])
    expect(o.predaj.presne).toMatch(/^4016\.4420000408/)
    expect(zaokr(o.dlazdice)).toMatchObject({ jolly: '21.60', revizne: '36.00', vesiak: '26.92', policka: '180.77', radiator: '673.35' })
  })

  it('E = A + mozaika 2,50 m² (vlastné množstvo v 01 → 3,00 m²) + podomietková batéria: škárovacia 3 – 26 riadkov · 4 234,95 €', () => {
    const k01E: KonfigModulu = {
      ...k01,
      dlazdice: {
        ...k01.dlazdice,
        obklad: { zapnuta: true, vyskyty: [...k01.dlazdice.obklad!.vyskyty, { id: 'pmoz', parametre: { format: 'moz', vyska: 'strop' }, miestnosti: [], vlastne: '2.5', kusy: null, rozmer: null, sucasti: {} }] },
      },
    }
    let k = pridaj(stavA(), { obklad: [karta09('moz', 'mozaika', ['pmoz'])] })
    k = uprav(k, 'umyvadlo', (v) => ({ parametre: { ...v.parametre, bat: 'podom' } }))
    const o = odhad(k, ine09(k01E))
    expect(suma(o)).toEqual([26, 0, '4234.95'])
    expect(o.predaj.presne).toMatch(/^4234\.9500000374/)
    expect(o.generovanie.riadky.find((r) => r.predmet.startsWith('Mozaika'))).toMatchObject({ predmet: 'Mozaika 30 × 30 (5 × 15) cm – bez miestnosti', mnozstvo: '3' })
    expect(o.generovanie.riadky.find((r) => r.predmet === 'Škárovacia hmota')?.mnozstvo).toBe('3')
    expect(o.dlazdice.umyvadlo?.zaokruhlene).toBe('432.94')
    // ten istý štart nad 01 s mozaikou dá kartu Mozaika sám (prepojenie `moz → mozaika`)
    const sMozaikou = start('sprcha', ine09(k01E)).konfig
    expect(sMozaikou.dlazdice.obklad?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([
      ['obklad120', [id01('obklad')]],
      ['mozaika', ['pmoz']],
    ])
  })

  it('F WC kombi + závesné umývadlo so stojankovou batériou na WC: 5 riadkov · 374,27 € – pol cent (s predajom cenníka 374,275 → 374,28)', () => {
    const k = konfig09({ wc: [vec09('w1', { m6: 1 }, 0, { parametre: { typ: 'kombi' } })], umyvadlo: [vec09('u1', { m6: 1 }, 0, { parametre: { typ: 'zavesne', bat: 'stoj' } })] })
    const o = odhad(k)
    expect(suma(o)).toEqual([5, 0, '374.27'])
    expect(o.predaj.presne).toMatch(/^374\.27499999/)
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.rezim])).toEqual([
      ['Umývadlo závesné – WC', 'inherit'],
      ['Pileta umývadlová – WC', 'own'],
      ['Polsifón nábytkový – WC', 'own'],
      ['Batéria umývadlová stojanková – WC', 'inherit'],
      ['WC kombi so sedátkom – WC', 'inherit'],
    ])
  })

  it('hlavičky vecí: umývadlo 179,27 (presne 179,2749999968 – pol cent) / podomietková 432,94, sprcha 1 157,61 / s prahovou lištou 1 665,20, WC 363,40, radiátor 483,23', () => {
    const k = konfig09({
      umyvadlo: [vec09('u1', { m5: 1 }), vec09('u2', { m5: 1 }, 0, { parametre: { bat: 'podom' } })],
      sprcha: [vec09('s1', { m5: 1 }), vec09('s2', { m5: 1 }, 0, { sucasti: { prah: { zapnuta: true } } })],
      wc: [vec09('w1', { m6: 1 })],
      radiator: [vec09('r1', { m5: 1 })],
    })
    const o = odhad(k)
    expect(o.vyskyty.u1?.presne).toMatch(/^179\.27499999/)
    expect(zaokr(o.vyskyty)).toEqual({ u1: '179.27', u2: '432.94', s1: '1157.61', s2: '1665.20', w1: '363.40', r1: '483.23' })
  })

  it('odporúčanie kroku 2 „Pridať všetky tri“ = 69,30 € (škárovacia 2, silikón 2, lišta 2)', () => {
    const k = pridaj(prazdnyKonfig09(), { dlazba: vyskytyStartu('dlazba'), obklad: vyskytyStartu('obklad') })
    const o = def.kroky[1]!.odporucania[0]!
    const x = odhad(pridajZoStartu(def, startZOdporucania(o), k, miestnosti09(), V, idVyskytov('o'), ine09(k01), ine09(k01)).konfig)
    expect(['skarovacia', 'silikon', 'listaL'].map((id) => x.dlazdice[id]?.zaokruhlene)).toEqual(['30.50', '18.27', '20.53'])
    expect(x.kroky.doplnky?.zaokruhlene).toBe('69.30')
  })
})

/** Výskyty dlaždice po štarte A (dlažba / obklad s plochami 01). */
function vyskytyStartu(dlazdica: string): Vyskyt[] {
  return stavA().dlazdice[dlazdica]!.vyskyty
}

/** Kontrola Excelu (K1): plochy 01 s vlastným množstvom ako ručné položky 01 vzoru, veci ako 37 položiek vzoru 09. */
function stavExcelu(x: { jolly?: true } = {}): { konfig: KonfigModulu; zdroje: Record<string, ZdrojPrac> } {
  const plocha = (id: string, format: string, vlastne: string): Vyskyt => ({ id, parametre: { format }, miestnosti: [], vlastne, kusy: null, rozmer: null, sucasti: {} })
  const k = {
    ...k01,
    dlazdice: { dlazba: { zapnuta: true, vyskyty: [plocha('xd', 'f60x60', '6.4')] }, obklad: { zapnuta: true, vyskyty: [plocha('xo', 'f120x60', '14.3'), plocha('xm', 'moz', '2.5')] } },
  }
  const konfig = konfig09({
    dlazba: [karta09('d1', 'dlazba60', ['xd'])],
    obklad: [karta09('o1', 'obklad120', ['xo']), karta09('o2', 'mozaika', ['xm'])],
    skarovacia: [doplnok09('sk')],
    // plochy bez miestností – návrh 0, rozpočtár zadá 2 (ako Excel)
    silikon: [doplnok09('si', { vlastne: '2' })],
    listaL: [doplnok09('li', { vlastne: '2' })],
    umyvadlo: [vec09('u1', { m5: 1 }, 0, { parametre: { typ: 'doska', bat: 'podom' } })],
    sprcha: [vec09('sp', { m5: 1 }, 0, { sucasti: { prah: { zapnuta: true } } })],
    vana: [vec09('va', { m5: 1 })],
    wc: [vec09('wc', { m6: 1 })],
    radiator: [vec09('ra', { m5: 1 }, 0, { parametre: { typ: 'rebrik', tyc: true } })],
    ventilator: [vec09('ve', { m5: 1 })],
    vesiak: [vec09('vs', { m5: 2 })],
    policka: [vec09('po', { m5: 1 })],
    ...(x.jolly ? { jolly: [doplnok09('jo')], revizne: [vec09('re', { m5: 1 })] } : {}),
  })
  return { konfig, zdroje: ine09(k) }
}

/**
 * Vzorová zákazka 09 (Excel hárok Bateria_sanita_dlažba, `vzorova-zakazka-06-18.txt`): množstvo, režim, nákup, pevná
 * cena – 37 položiek; jolly a revízne dvierka sú bez ceny (0 €).
 */
const VZOR_09: readonly [string, string, 'fixed' | 'inherit', string | null, string | null][] = [
  ['Dlažba', '7.56', 'fixed', '27.683', '32'],
  ['Obklad RAKO', '15.84', 'fixed', '39.368', '45.5'],
  ['Obklad ALFA LUX', '3', 'fixed', '116.95', '135'],
  ['Škárovacia hmota', '2', 'fixed', '13.43', '15.25'],
  ['Silikón', '2', 'fixed', '7.86', '9.133'],
  ['Ukončovacie profily jolly', '2', 'inherit', null, null],
  ['L lišta', '2', 'fixed', '8.925', '10.267'],
  ['Umývadlo na dosku', '1', 'fixed', '69.62', '75'],
  ['Pileta', '1', 'fixed', '13.71', '18.042'],
  ['Polsifón', '1', 'fixed', '6.18', '8.233'],
  ['Modul podom. umývadlo', '1', 'fixed', '88.75', '97.375'],
  ['Súprava kotviaca (umývadlo)', '1', 'fixed', '10.34', '13.792'],
  ['Batéria podom.', '1', 'fixed', '179.96', '220.5'],
  ['Sprchové dvere', '1', 'fixed', '400.99', '507.583'],
  ['Prahová lišta', '1', 'fixed', '400.99', '507.583'],
  ['Žľab', '1', 'fixed', '139.34', '155.83'],
  ['Rošt', '1', 'fixed', '34.5', '38.33'],
  ['Sprchový set', '1', 'fixed', '326.93', '404.2'],
  ['Sprchová hlavica', '1', 'fixed', '43.15', '51.67'],
  ['Vaňa', '1', 'fixed', '218.12', '266'],
  ['Podstavec', '1', 'fixed', '19.951', '24.33'],
  ['Sifón vaňový', '1', 'fixed', '14.42', '15.33'],
  ['Páska', '1', 'fixed', '10.75', '14.142'],
  ['Vaňová batéria', '1', 'fixed', '394.24', '482.04'],
  ['Modul podomietkový', '1', 'fixed', '87.69', '111'],
  ['Súprava kotviaca (WC)', '1', 'fixed', '25.75', '32.6'],
  ['Izolácia', '1', 'fixed', '9.12', '12.158'],
  ['Tlačítko', '1', 'fixed', '28.44', '36'],
  ['Sedátko', '1', 'fixed', '50.28', '56.5'],
  ['Závesné WC', '1', 'fixed', '100.22', '115.14'],
  ['Radiátor rebrík', '1', 'fixed', '414.75', '481.2'],
  ['Tyč', '1', 'fixed', '150.2', '190.125'],
  ['Záslepka', '1', 'fixed', '1.52', '2.025'],
  ['Revízne dvierka', '1', 'inherit', null, null],
  ['Ventilátor', '1', 'fixed', '41.51', '52.542'],
  ['Vešiaky', '2', 'fixed', '9.96', '13.458'],
  ['Polička', '1', 'inherit', '150.64', null],
]

describe('kontrola Excelu (K1, §2.4)', () => {
  it('X: tie isté veci a množstvá ako 37 položiek vzoru – 35 riadkov, predaj 5 633,89 € = súčet vzoru na cent, nákup 4 696,13 €', () => {
    const vzor = VZOR_09.reduce(
      (s, [, q, rezim, n, p]) => (n === null ? s : { predaj: s.predaj + Number(q) * (rezim === 'fixed' ? Number(p) : Number(n) * 1.2), nakup: s.nakup + Number(q) * Number(n) }),
      { predaj: 0, nakup: 0 },
    )
    expect([vzor.predaj.toFixed(2), vzor.nakup.toFixed(2), VZOR_09.length]).toEqual(['5633.89', '4696.13', 37])
    const { konfig, zdroje } = stavExcelu()
    const o = odhad(konfig, zdroje)
    expect(o.generovanie.chyby).toEqual([])
    expect(suma(o)).toEqual([35, 0, '5633.89'])
    expect([o.predaj.presne, o.naklad.zaokruhlene]).toEqual([expect.stringMatching(/^5633\.8940000341/), '4696.13'])
    // tile riadky z pravidla vyjdú presne ako Excel: 6,40 → 7,04 → 7 × 1,08; 14,30 → 15,73 → 11 × 1,44; 2,50 → 2,75 → 3 × 1
    expect(['Dlažba', 'Obklad 60 × 120 cm', 'Mozaika 30 × 30 (5 × 15) cm', 'Škárovacia hmota'].map((n) => o.generovanie.riadky.find((r) => r.predmet.startsWith(n))?.mnozstvo)).toEqual(['7.56', '15.84', '3', '2'])
    // Zhrnutie Excelu má 4 780,38 € – vynecháva sprchovú hlavicu a sekciu Vaňa (853,51 €); konfigurátor ráta všetko
    expect(sekcie(o)['Vaňa / Batéria']).toBe('801.84')
  })

  it('X2 = X + jolly 2 ks a revízne dvierka 1 ks (v Exceli bez ceny, tu „príklad“ 21,60 + 36,00 €): 37 riadkov · 5 691,49 €', () => {
    const { konfig, zdroje } = stavExcelu({ jolly: true })
    const o = odhad(konfig, zdroje)
    expect(suma(o)).toEqual([37, 0, '5691.49'])
    expect(zaokr(o.dlazdice)).toMatchObject({ jolly: '21.60', revizne: '36.00' })
  })

  it('so zlúčenou položkou „Obklad“ (135 €) by obklad 60 × 120 vyšiel o 1 417,68 € drahšie – definícia ju nepoužíva', () => {
    const { konfig, zdroje } = stavExcelu()
    expect(konfig.dlazdice.obklad?.vyskyty[0]?.parametre.vyrobok).toBe('obklad120')
    const o = odhad(konfig, zdroje)
    const obklad = o.generovanie.riadky.find((r) => r.predmet.startsWith('Obklad'))!
    expect([obklad.predmet, obklad.katalogPolozkaId]).toEqual(['Obklad 60 × 120 cm – bez miestnosti', idKatalogu09(P.obklad120)])
    expect(o.generovanie.riadky.some((r) => r.katalogPolozkaId === idKatalogu09('Obklad') || r.katalogPolozkaId === idKatalogu09('Súprava kotviaca'))).toBe(false)
    expect((15.84 * (135 - 45.5)).toFixed(2)).toBe('1417.68')
  })
})

describe('hraničné prípady (§2.3)', () => {
  it('zákazka bez miestností: veci idú „Inde“, dlažba a obklad bez m² ani škáry a lišty nevzniknú – 18 riadkov · 2 236,05 €', () => {
    const k01bez = konfig01Kupelna([])
    const ine = ine09(k01bez)
    const p = start('sprcha', ine, prazdnyKonfig09(), [])
    const o = odhad(p.konfig, ine, [])
    expect(suma(o)).toEqual([18, 0, '2236.05'])
    expect(o.generovanie.riadky.every((r) => r.predmet.endsWith(' – Inde'))).toBe(true)
    expect(vyskytDlazdice(p.konfig, 'umyvadlo').rozmiestnenie).toEqual({ miestnosti: {}, inde: '1' })
  })

  it('zaniknutá miestnosť veci = „Inde“; zaniknutá plocha 01 sa neráta (zanikle 1); 01 vypnutá = výrobky bez plôch', () => {
    const veci = odhad(konfig09({ umyvadlo: [vec09('u1', { m9: 1 })] }))
    expect(veci.generovanie.riadky.map((r) => r.predmet)).toEqual(['Umývadlo na dosku – Inde', 'Pileta umývadlová – Inde', 'Polsifón nábytkový – Inde', 'Batéria umývadlová stojanková – Inde'])
    const zanikla = generujModul(vstup09(konfig09({ dlazba: [karta09('d1', 'dlazba60', [id01('dlazba'), 'zmazana'])] })))
    expect(zanikla.vyskyty.d1).toMatchObject({ mnozstvo: '6.48', zanikle: 1 })
    const vypnuta = odhad(stavA(), ine09(k01, null, { z01: false }))
    expect(vypnuta.generovanie.riadky.some((r) => /^(Dlažba|Obklad|Škárovacia|Silikón|Ukonč)/.test(r.predmet))).toBe(false)
    expect(vypnuta.pocetRiadkov).toBe(18)
  })

  it('presun plochy: obklad z karty 60 × 120 na novú kartu Mozaika – 20,24 + 10 % = 22,26 → 23 m² mozaiky, obklad bez plochy nevyrobí riadok; 23 riadkov · 5 617,71 €', () => {
    const a = stavA()
    const ine = ine09(k01)
    const moz = pridajKartu({ definicia: def, miestnosti: miestnosti09(), vypocet: V, noveId: idVyskytov('m'), zdroje: ine, ine }, a, 'obklad', 'mozaika')
    expect(moz.konfig.dlazdice.obklad?.vyskyty.find((v) => v.id === moz.vyskyt)?.plochy).toBeUndefined()
    const p = prepniPlochu(moz.konfig, 'obklad', moz.vyskyt!, id01('obklad'))
    expect(p.presun).not.toBeNull()
    const o = odhad(p.konfig)
    expect(suma(o)).toEqual([23, 0, '5617.71'])
    expect(o.generovanie.riadky.find((r) => r.predmet.startsWith('Mozaika'))).toMatchObject({ predmet: 'Mozaika 30 × 30 (5 × 15) cm – Kúpeľňa', mnozstvo: '23' })
    expect(o.generovanie.riadky.some((r) => r.predmet.startsWith('Obklad'))).toBe(false)
    expect(['Škárovacia hmota', 'Silikón'].map((n) => o.generovanie.riadky.find((r) => r.predmet === n)?.mnozstvo)).toEqual(['2', '2'])
  })

  it('vypnutý riadok veci (pileta) a vypnutý hlavný riadok dlažby (klient ju kupuje) – škárovacia hmota ráta ďalej m² dlažby', () => {
    const bezPilety = odhad(konfig09({ umyvadlo: [vec09('u1', { m5: 1 }, 0, { sucasti: { pileta: { zapnuta: false } } })] }))
    expect(bezPilety.generovanie.riadky.map((r) => r.predmet)).toEqual(['Umývadlo na dosku – Kúpeľňa', 'Polsifón nábytkový – Kúpeľňa', 'Batéria umývadlová stojanková – Kúpeľňa'])
    const k = uprav(stavA(), 'dlazba', () => ({ hlavnyVypnuty: true }))
    const o = odhad(k)
    expect(o.generovanie.riadky.some((r) => r.predmet.startsWith('Dlažba'))).toBe(false)
    expect(o.generovanie.riadky.find((r) => r.predmet === 'Škárovacia hmota')?.mnozstvo).toBe('2')
    expect(o.pocetRiadkov).toBe(22)
  })

  it('vlastná voľba: „Iná dlažba“ 18 € / m² s 1,44 m² v balení → 5,67 + 10 % = 6,24 → 5 balení = 7,20 m² · 129,60 €; iné umývadlo 150 € s názvom voľby (176,27 € – pol cent)', () => {
    const ina: VolbaCeny = { id: 'x-ina', nazov: 'Iná dlažba', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null, balenie: '1.44' }
    const laufen: VolbaCeny = { id: 'x-lau', nazov: 'Umývadlo Laufen', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const k = konfig09(
      { dlazba: [karta09('d1', 'x-ina', [id01('dlazba')])], umyvadlo: [vec09('u1', { m5: 1 }, 0, { parametre: { typ: 'x-lau', bat: 'bez' } })] },
      {
        vlastneVolby: { 'dlazba.vyrobok': [ina], 'umyvadlo.typ': [laufen] },
        prepisyCien: { 'dlazba.vyrobok.x-ina': { predajMj: '18', nakupMj: '15' }, 'umyvadlo.typ.x-lau': { predajMj: '150', nakupMj: '125' } },
      },
    )
    const o = odhad(k)
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo])).toEqual([
      ['Iná dlažba – Kúpeľňa, WC', '7.2'],
      ['Umývadlo Laufen – Kúpeľňa', '1'],
      ['Pileta umývadlová – Kúpeľňa', '1'],
      ['Polsifón nábytkový – Kúpeľňa', '1'],
    ])
    expect(zaokr(o.dlazdice)).toMatchObject({ dlazba: '129.60' })
    // 150 + 18,042 + 8,233 = 176,275 – pol cent ako umývadlo 179,27 (K1: riadky `own` s prirážkou na 10 miest)
    expect([o.vyskyty.u1?.zaokruhlene, o.vyskyty.u1?.presne]).toEqual(['176.27', expect.stringMatching(/^176\.27499999/)])
  })

  it('položka bez ceny / chýbajúca v cenníku: riadok „bez ceny“ (ventilátor), voľba karty bez položky nevyrobí cenu', () => {
    const d = definiciaSanita(odkazy09([P.ventilator]))
    const o = odhad(konfig09({ ventilator: [vec09('v1', { m5: 1 })] }), ine09(k01), miestnosti09(), d)
    expect([o.pocetRiadkov, o.bezCeny]).toEqual([1, 1])
    expect(o.generovanie.riadky[0]).toMatchObject({ predmet: 'Ventilátor – Kúpeľňa', katalogPolozkaId: null })
  })
})

describe('rýchle štarty nad šablónami firmy (SABLONY_MIESTNOSTI_01)', () => {
  const sablony = (bez: string[] = []): Miestnost[] =>
    SABLONY_MIESTNOSTI_01.filter((s) => !bez.includes(s.nazov)).map((s, i) => ({
      kod: `s${i + 1}`,
      nazov: s.nazov,
      poradie: i + 1,
      dlzka: s.dlzka,
      sirka: s.sirka,
      vyska: null,
      dvere: s.dvere,
      okna: s.okna,
      znacky: [...(ZNACKY_MIESTNOSTI[s.nazov] ?? [])],
    }))

  it('všetky šablóny: Kúpeľňa so sprchou dá predmety do Kúpeľne a WC na WC; bez kúpeľne a WC idú „Inde“ (nič sa nestratí)', () => {
    const m = sablony()
    const ine = ine09(konfig01Kupelna(m))
    const p = start('sprcha', ine, prazdnyKonfig09(), m)
    const kupelna = m.find((x) => x.nazov === 'Kúpeľňa')!.kod
    const wc = m.find((x) => x.nazov === 'WC')!.kod
    expect(vyskytDlazdice(p.konfig, 'umyvadlo').rozmiestnenie?.miestnosti).toEqual({ [kupelna]: '1' })
    expect(vyskytDlazdice(p.konfig, 'wc').rozmiestnenie?.miestnosti).toEqual({ [wc]: '1' })
    const bez = sablony(['Kúpeľňa', 'WC'])
    const pb = start('sprcha', ine09(konfig01Kupelna(bez)), prazdnyKonfig09(), bez)
    expect(['umyvadlo', 'sprcha', 'wc', 'radiator', 'ventilator'].map((id) => vyskytDlazdice(pb.konfig, id).rozmiestnenie)).toEqual(Array(5).fill({ miestnosti: {}, inde: '1' }))
  })
})
