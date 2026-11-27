import { describe, expect, it } from 'vitest'

import type { Miestnost } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { malyRozpocet, zmraz } from '@/lib/testy/operacie'

import { aplikujDavku, aplikujOperaciu } from './aplikuj'
import { dotknuteEntity, klucOperacie, rozlozKluc } from './entity'
import { normalizujKonfig, normalizujMiestnost, normalizujVypocet, normalizujVyskyt } from './konfig'
import { delitelSchema, kladneMnozstvo, konfigModuluSchema, miestnostSchema, podmienkaPraceSchema, podmienkaVyskytuSchema, RE_KLUC_POLOZKY, RE_KLUC_PREPISU } from './schemy-konfiguratora'
import { operaciaSchema, rozpocetSchema } from './schemy'
import type { Operacia, VysledokAplikovania } from './typy'

function ok(v: VysledokAplikovania) {
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v
}
function chyba(v: VysledokAplikovania) {
  if (v.ok) throw new Error('očakávaná chyba')
  return v.chyba
}

const miestnost = (kod: string, x: Partial<Miestnost> = {}): Omit<Miestnost, 'poradie'> => ({
  kod,
  nazov: `Izba ${kod}`,
  dlzka: '4',
  sirka: '3',
  vyska: null,
  dvere: 1,
  okna: 1,
  znacky: ['izba'],
  ...x,
})

const konfig = (x: Partial<KonfigModulu> = {}): KonfigModulu => ({
  definiciaId: '11111111-1111-4111-8111-111111111111',
  dlazdice: {},
  vlastneVolby: {},
  vlastneDlazdice: [],
  prepisyCien: {},
  ceny: {},
  ...x,
})

describe('miestnosti', () => {
  const R = zmraz(ok(aplikujDavku(malyRozpocet(), [
    { typ: 'miestnost.pridaj', miestnost: miestnost('m1') },
    { typ: 'miestnost.pridaj', miestnost: miestnost('m2', { dlzka: '2.50' }) },
  ])).rozpocet)

  it('pridanie na koniec, na začiatok a za miestnosť (kanonické čísla, poradie medzi susedmi); inverzia', () => {
    expect(R.miestnosti.map((m) => [m.kod, m.poradie, m.dlzka])).toEqual([['m1', 1, '4'], ['m2', 2, '2.5']])
    const v = ok(aplikujDavku(R, [
      { typ: 'miestnost.pridaj', miestnost: miestnost('m0'), za: null },
      { typ: 'miestnost.pridaj', miestnost: miestnost('m15'), za: 'm1' },
    ]))
    expect(v.rozpocet.miestnosti.map((m) => [m.kod, m.poradie])).toEqual([['m0', 0], ['m1', 1], ['m15', 1.5], ['m2', 2]])
    expect(ok(aplikujDavku(v.rozpocet, v.inverzne)).rozpocet).toEqual(R)
    expect(v.inverzne).toEqual([{ typ: 'miestnost.odstran', kod: 'm15' }, { typ: 'miestnost.odstran', kod: 'm0' }])
  })

  it('chyby: duplicitný kód, „za“ mimo zoznamu, poradie mimo susedov, neexistujúca miestnosť', () => {
    expect(chyba(aplikujOperaciu(R, { typ: 'miestnost.pridaj', miestnost: miestnost('m1') })).dovod).toBe('Miestnosť s kódom „m1“ už existuje.')
    expect(chyba(aplikujOperaciu(R, { typ: 'miestnost.pridaj', miestnost: miestnost('m3'), za: 'm9' })).kod).toBe('umiestnenie')
    expect(chyba(aplikujOperaciu(R, { typ: 'miestnost.pridaj', miestnost: miestnost('m3'), za: 'm1', poradie: 7 })).kod).toBe('umiestnenie')
    expect(chyba(aplikujOperaciu(R, { typ: 'miestnost.uprav', kod: 'm9', zmeny: { nazov: 'x' } })).dovod).toBe('Miestnosť „m9“ neexistuje.')
    expect(chyba(aplikujOperaciu(R, { typ: 'miestnost.odstran', kod: 'm9' })).kod).toBe('neexistuje')
    expect(chyba(aplikujOperaciu(R, { typ: 'miestnost.uprav', kod: 'm1', zmeny: { dvere: 120 } })).kod).toBe('neplatna')
  })

  it('úprava: rozmery kanonicky, značky sa nahradia celé, bez zmeny = ten istý objekt; inverzia', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'miestnost.uprav', kod: 'm2', zmeny: { dlzka: '3.000', vyska: '2.75', znacky: ['mokra'] } }))
    expect(v.rozpocet.miestnosti[1]).toMatchObject({ dlzka: '3', vyska: '2.75', znacky: ['mokra'] })
    expect(v.inverzne).toEqual([{ typ: 'miestnost.uprav', kod: 'm2', zmeny: { dlzka: '2.5', vyska: null, znacky: ['izba'] } }])
    expect(ok(aplikujDavku(v.rozpocet, v.inverzne)).rozpocet).toEqual(R)
    const bez = ok(aplikujOperaciu(R, { typ: 'miestnost.uprav', kod: 'm2', zmeny: { dlzka: '2.50' } }))
    expect(bez.rozpocet).toBe(R)
    const nedef = ok(aplikujOperaciu(R, { typ: 'miestnost.uprav', kod: 'm2', zmeny: { dlzka: undefined } } as unknown as Operacia))
    expect(nedef.rozpocet).toBe(R)
    expect(nedef.inverzne).toEqual([])
  })

  it('odstránenie: inverzia vráti miestnosť s pôvodným poradím na pôvodné miesto', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'miestnost.odstran', kod: 'm2' }))
    expect(v.inverzne).toEqual([{ typ: 'miestnost.pridaj', miestnost: R.miestnosti[1] && { ...miestnost('m2', { dlzka: '2.5' }) }, za: 'm1', poradie: 2 }])
    expect(ok(aplikujDavku(v.rozpocet, v.inverzne)).rozpocet).toEqual(R)
    const prva = ok(aplikujOperaciu(R, { typ: 'miestnost.odstran', kod: 'm1' }))
    expect(ok(aplikujDavku(prva.rozpocet, prva.inverzne)).rozpocet).toEqual(R)
  })
})

describe('konfig.nastav', () => {
  const R = malyRozpocet()
  it('nastaví voľby v kanonickom tvare, inverzia vráti null; rovnaké voľby = ten istý objekt', () => {
    const nekanonicky = konfig({
      dlazdice: {
        malba: { zapnuta: true, vyskyty: [{ id: 'v1', parametre: { farba: 'far', co: 'steny' }, miestnosti: ['m2', 'm1'], vlastne: '5.670', kusy: null, rozmer: { dlzka: '3.0', vyska: '2.60' }, sucasti: { penSp: { zapnuta: false }, penSt: { mnozstvo: '1.50' } } }] },
        dlazba: { zapnuta: false, vyskyty: [] },
      },
      prepisyCien: { 'dlazba.format.f60x60': { predajMj: '50.00', nakupMj: '41.6667' } },
      ceny: { '00000000-0000-4000-8000-000000000001': { nakupMj: '35.0000', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false } },
    })
    const v = ok(aplikujOperaciu(R, { typ: 'konfig.nastav', modul: 'm1', konfig: nekanonicky }))
    const k = v.rozpocet.moduly[0]?.konfig as KonfigModulu
    expect(Object.keys(k.dlazdice)).toEqual(['dlazba', 'malba'])
    expect(k.dlazdice.malba?.vyskyty[0]).toEqual({
      id: 'v1',
      parametre: { co: 'steny', farba: 'far' },
      miestnosti: ['m2', 'm1'],
      vlastne: '5.67',
      kusy: null,
      rozmer: { dlzka: '3', vyska: '2.6' },
      sucasti: { penSp: { zapnuta: false }, penSt: { mnozstvo: '1.5' } },
    })
    expect(k.prepisyCien['dlazba.format.f60x60']).toEqual({ predajMj: '50', nakupMj: '41.6667' })
    expect(v.inverzne).toEqual([{ typ: 'konfig.nastav', modul: 'm1', konfig: null }])
    expect(ok(aplikujDavku(v.rozpocet, v.inverzne)).rozpocet).toEqual(R)
    expect(ok(aplikujOperaciu(v.rozpocet, { typ: 'konfig.nastav', modul: 'm1', konfig: nekanonicky })).rozpocet).toBe(v.rozpocet)
    expect(chyba(aplikujOperaciu(R, { typ: 'konfig.nastav', modul: 'nie', konfig: null })).kod).toBe('neexistuje')
    expect(dotknuteEntity([{ typ: 'konfig.nastav', modul: 'm1', konfig: null }])).toEqual(['modul:m1'])
  })

  it('normalizácia: vlastné voľby všetkých tvarov, vlastné práce, snímka', () => {
    const z = { kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['farebna'] }
    const k = normalizujKonfig(konfig({
      vlastneVolby: {
        'malba.farba': [{ id: 'x-1', nazov: 'A', ...z, katalog: null, rozmer: null }],
        'dlazba.format': [{ id: 'x-2', nazov: '90 × 90', ...z, katalog: null, rozmer: { a: '90.0', b: '90' } }],
        'dlazba.klad': [{ id: 'x-3', nazov: 'Rybia kosť', ...z, percento: '20.0' }],
        'obklad.vyska': [{ id: 'x-4', nazov: '1,50 m', ...z, vyska: '1.50' }, { id: 'x-5', nazov: 'po strop', ...z, vyska: null }],
      },
      vlastneDlazdice: [
        { id: 'x-6', krok: 'zaver', nazov: 'Práca', mj: 'ks', katalog: null, mnozstvo: 'kusy' },
        { id: 'x-7', krok: 'zaver', nazov: 'Tapety', mj: 'm²', katalog: null, mnozstvo: { velicina: 'steny' } },
      ],
      ceny: { a: { nakupMj: null, cennikovaCena: '20.50', rabat: '0.10', platnostOd: null, priklad: true } },
    }))
    expect(Object.keys(k.vlastneVolby)).toEqual(['dlazba.format', 'dlazba.klad', 'malba.farba', 'obklad.vyska'])
    expect(k.vlastneVolby['dlazba.format']?.[0]).toMatchObject({ rozmer: { a: '90', b: '90' } })
    expect(k.vlastneVolby['dlazba.klad']?.[0]).toMatchObject({ percento: '20' })
    expect(k.vlastneVolby['obklad.vyska']?.map((o) => ('vyska' in o ? o.vyska : 'x'))).toEqual(['1.5', null])
    expect(k.vlastneDlazdice[1]?.mnozstvo).toEqual({ velicina: 'steny' })
    expect(k.ceny.a).toEqual({ nakupMj: null, cennikovaCena: '20.5', rabat: '0.1', platnostOd: null, priklad: true })
    expect(normalizujVyskyt({ id: 'v', parametre: {}, miestnosti: [], vlastne: null, kusy: '3.0', rozmer: null, sucasti: { a: {} } })).toMatchObject({ kusy: '3', sucasti: { a: {} } })
    expect(normalizujMiestnost({ kod: 'm', nazov: 'M', poradie: 1, dlzka: '4.0', sirka: null, vyska: '2.60', dvere: 0, okna: 0, znacky: [] })).toMatchObject({ dlzka: '4', vyska: '2.6' })
    expect(normalizujVypocet({ plochaDveri: '1.60', plochaOkna: '1.8', sirkaDveri: '0.80', vyskaDveri: '2.0', vyskaMiestnosti: '2.6' })).toEqual({
      plochaDveri: '1.6',
      plochaOkna: '1.8',
      sirkaDveri: '0.8',
      vyskaDveri: '2',
      vyskaMiestnosti: '2.6',
    })
  })
})

describe('materiál z prác – nové polia volieb sa nestratia (docs/KONFIGURATOR-MATERIAL.md §2.3)', () => {
  const R = malyRozpocet()
  const z = { kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }
  const volby = konfig({
    dlazdice: {
      matObklad: {
        zapnuta: true,
        vyskyty: [{ id: 'g1', parametre: { lepidlo: 'x-m' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: { lepidlo: { ako: { stan: { spotreba: '6.0' }, '-': { balenie: '20.00' }, flex: {} } } } }],
      },
    },
    vlastneVolby: { 'matObklad.lepidlo': [{ id: 'x-m', nazov: 'Lepidlo Mapei', ...z, katalog: null, rozmer: null, spotreba: '5.50', balenie: '25.0' }] },
    vlastneDlazdice: [{ id: 'x-v', krok: 'obklady', nazov: 'Lepidlo Ceresit', mj: 'vrece', katalog: null, mnozstvo: 'kusy', skupina: 'matObklad' }],
    prepisyCien: { 'matObklad.lepidlo.x-m': { predajMj: '12.50', nakupMj: null } },
    ceny: { '00000000-0000-4000-8000-000000000001': { nakupMj: '12.6400', cennikovaCena: null, rabat: null, platnostOd: '2026-11-25', priklad: true, nazov: 'Lepidlo S-line LFLEX20 flex' } },
  })

  it('konfig.nastav → JSON → schéma → späť bez straty (ako, vlastný variant, skupina, názov v snímke)', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'konfig.nastav', modul: 'm1', konfig: volby }))
    const k = v.rozpocet.moduly[0]?.konfig as KonfigModulu
    expect(k.dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo).toEqual({ ako: { '-': { balenie: '20' }, flex: {}, stan: { spotreba: '6' } } })
    expect(k.vlastneVolby['matObklad.lepidlo']?.[0]).toMatchObject({ spotreba: '5.5', balenie: '25' })
    expect(k.vlastneDlazdice[0]).toEqual({ id: 'x-v', krok: 'obklady', nazov: 'Lepidlo Ceresit', mj: 'vrece', katalog: null, mnozstvo: 'kusy', skupina: 'matObklad' })
    expect(Object.values(k.ceny)[0]).toEqual({ nakupMj: '12.64', cennikovaCena: null, rabat: null, platnostOd: '2026-11-25', priklad: true, nazov: 'Lepidlo S-line LFLEX20 flex' })
    const json = JSON.parse(JSON.stringify(k)) as unknown
    const p = konfigModuluSchema.parse(json)
    expect(normalizujKonfig(p)).toEqual(k)
    expect(ok(aplikujOperaciu(v.rozpocet, { typ: 'konfig.nastav', modul: 'm1', konfig: p })).rozpocet).toBe(v.rozpocet)
  })

  it('schémy: kladná spotreba a balenie, kľúč „Ako sa to ráta“, podmienka nad prácou', () => {
    const chyby = (x: unknown) => konfigModuluSchema.safeParse(x).error?.issues.map((i) => i.message) ?? []
    const sAko = (ako: unknown) => konfig({ dlazdice: { g: { zapnuta: true, vyskyty: [{ id: 'g1', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: { s: { ako: ako as never } } }] } } })
    expect(chyby(sAko({ stan: { spotreba: '0' } }))).toEqual(['Číslo musí byť väčšie ako 0.'])
    expect(chyby(sAko({ stan: { balenie: '-1' } })).length).toBeGreaterThan(0)
    expect(chyby(sAko({ 'Zly kluc': {} })).length).toBeGreaterThan(0)
    expect(chyby(sAko({ stan: { iné: '1' } })).length).toBeGreaterThan(0)
    expect(chyby(sAko({ '-': { spotreba: '0.001' } }))).toEqual([])
    expect(kladneMnozstvo('x').safeParse('abc').success).toBe(false)
    expect(kladneMnozstvo('x').safeParse('0.5').success).toBe(true)
    expect(podmienkaPraceSchema.safeParse({ niektora: [{ sucast: 'penSt', zapnuta: true }, { nie: { parameter: 'farba', znacka: 'farebna' } }] }).success).toBe(true)
    expect(podmienkaPraceSchema.safeParse({ vsetky: [{ parameter: 'mat', je: ['mur'] }, { parameter: 'stropy', zapnuty: true }] }).success).toBe(true)
    expect(podmienkaPraceSchema.safeParse({ sucast: 'pen' }).success).toBe(false)
  })
})

describe('veci 03 – nové polia volieb sa nestratia (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.3)', () => {
  const R = malyRozpocet()
  const U = '00000000-0000-4000-8003-000000000012'
  const vec = (rozmiestnenie: unknown) => konfig({ dlazdice: { wc: { zapnuta: true, vyskyty: [{ id: 'w1', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: rozmiestnenie as never }] } } })
  const volby = konfig({
    dlazdice: {
      umyvadlo: { zapnuta: true, vyskyty: [{ id: 'u1', parametre: { bat: 'podom' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: { m6: '1', m5: '02' }, inde: '00' } }] },
      'x-z': { zapnuta: true, vyskyty: [{ id: 'vz', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] },
    },
    vlastneDlazdice: [{ id: 'x-z', krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', katalog: null, mnozstvo: 'kusyVeci', skupina: 'umyvadlo', vyskyt: 'u1' }],
    prepisyCien: { [`k-${U}`]: { predajMj: '6.00', nakupMj: null }, 'radiator.typ.x-k': { predajMj: '210', nakupMj: '190.9091' } },
  })

  it('konfig.nastav → JSON → schéma → späť bez straty (rozmiestnenie, vlastná položka veci, kľúč položky)', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'konfig.nastav', modul: 'm1', konfig: volby }))
    const k = v.rozpocet.moduly[0]?.konfig as KonfigModulu
    expect(k.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m5: '2', m6: '1' }, inde: '0' })
    expect(Object.keys(k.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti ?? {})).toEqual(['m5', 'm6'])
    // výskyt bez rozmiestnenia ho nedostane (01 / 02 bez zmeny)
    expect('rozmiestnenie' in (k.dlazdice['x-z']?.vyskyty[0] ?? {})).toBe(false)
    expect(k.vlastneDlazdice[0]).toEqual({ id: 'x-z', krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', katalog: null, mnozstvo: 'kusyVeci', skupina: 'umyvadlo', vyskyt: 'u1' })
    expect(k.prepisyCien[`k-${U}`]).toEqual({ predajMj: '6', nakupMj: null })
    const p = konfigModuluSchema.parse(JSON.parse(JSON.stringify(k)) as unknown)
    expect(normalizujKonfig(p)).toEqual(k)
    expect(ok(aplikujOperaciu(v.rozpocet, { typ: 'konfig.nastav', modul: 'm1', konfig: p })).rozpocet).toBe(v.rozpocet)
    expect(normalizujVyskyt(p.dlazdice.umyvadlo!.vyskyty[0]!)).toEqual(k.dlazdice.umyvadlo!.vyskyty[0])
  })

  it('schéma: celé kusy (v miestnosti aspoň 1, „Inde“ aj 0, najviac 9 999), najviac 200 miestností, kľúč `k-<uuid>`', () => {
    const chyby = (x: unknown) => konfigModuluSchema.safeParse(x).error?.issues.map((i) => i.message) ?? []
    expect(chyby(vec({ miestnosti: { m1: '1' }, inde: '0' }))).toEqual([])
    expect(chyby(vec({ miestnosti: { m1: '0' }, inde: '0' }))).toEqual(['Počet kusov v miestnosti musí byť aspoň 1.'])
    expect(chyby(vec({ miestnosti: { m1: '1.5' }, inde: '0' }))).toEqual(['Počet kusov musí byť celé číslo 0 – 9 999.'])
    expect(chyby(vec({ miestnosti: {}, inde: '10000' }))).toEqual(['Počet kusov musí byť celé číslo 0 – 9 999.'])
    expect(chyby(vec({ miestnosti: { 'zlý kód': '1' }, inde: '0' })).length).toBeGreaterThan(0)
    expect(chyby(vec({ miestnosti: {}, inde: '0', navyse: 1 })).length).toBeGreaterThan(0)
    const vela = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`m${i}`, '1']))
    expect(chyby(vec({ miestnosti: vela, inde: '0' }))).toEqual(['Výskyt smie mať kusy najviac v 200 miestnostiach.'])
    expect(chyby(konfig({ prepisyCien: { [`k-${U}`]: { predajMj: '1', nakupMj: null } } }))).toEqual([])
    expect(chyby(konfig({ prepisyCien: { [`K-${U}`]: { predajMj: '1', nakupMj: null } } })).length).toBeGreaterThan(0)
    expect(RE_KLUC_POLOZKY.test(`k-${U}`)).toBe(true)
    expect(RE_KLUC_POLOZKY.test('k-zakryvanie')).toBe(false)
    expect(RE_KLUC_PREPISU.test(`k-${U}`) && RE_KLUC_PREPISU.test('wc/rv') && RE_KLUC_PREPISU.test('radiator.typ.x-k')).toBe(true)
    const vl = (x: unknown) => konfig({ vlastneDlazdice: [{ id: 'x-z', krok: 'k', nazov: 'Z', mj: 'ks', katalog: null, mnozstvo: 'kusyVeci', ...(x as object) }] })
    expect(chyby(vl({ vyskyt: 'u-1_A' }))).toEqual([])
    expect(chyby(vl({ vyskyt: 'u 1' })).length).toBeGreaterThan(0)
    expect(chyby(vl({ mnozstvo: 'kusyIne' })).length).toBeGreaterThan(0)
  })
})

describe('konfigurátor 04 – nové polia volieb sa nestratia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.4)', () => {
  const R = malyRozpocet()
  const U = '00000000-0000-4000-8004-000000000012'
  const volby = konfig({
    dlazdice: {
      zasuvky: {
        zapnuta: true,
        vyskyty: [
          { id: 'z1', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: { kabel: { krat: '5.50', zapnuta: true } }, rozmiestnenie: { miestnosti: {}, inde: '0' } },
          { id: 'z2', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: { b16: { delitel: '5' } }, rozmiestnenie: { miestnosti: { m1: '25' }, inde: '0' } },
        ],
      },
    },
    ceny: { [U]: { nakupMj: '0.8777', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false, predaj: '1.21120', nazov: 'Kryt zásuvky s clonkami' } },
  })

  it('konfig.nastav → JSON → schéma → späť bez straty (na kus, deliteľ, prázdne rozmiestnenie, predaj v snímke)', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'konfig.nastav', modul: 'm1', konfig: volby }))
    const k = v.rozpocet.moduly[0]?.konfig as KonfigModulu
    expect(k.dlazdice.zasuvky?.vyskyty.map((x) => [x.sucasti, x.rozmiestnenie])).toEqual([
      [{ kabel: { zapnuta: true, krat: '5.5' } }, { miestnosti: {}, inde: '0' }],
      [{ b16: { delitel: '5' } }, { miestnosti: { m1: '25' }, inde: '0' }],
    ])
    expect(k.ceny[U]).toEqual({ nakupMj: '0.8777', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false, predaj: '1.2112', nazov: 'Kryt zásuvky s clonkami' })
    const p = konfigModuluSchema.parse(JSON.parse(JSON.stringify(k)) as unknown)
    expect(normalizujKonfig(p)).toEqual(k)
    expect(ok(aplikujOperaciu(v.rozpocet, { typ: 'konfig.nastav', modul: 'm1', konfig: p })).rozpocet).toBe(v.rozpocet)
  })

  // k16 (docs/KONFIGURATOR-PODLAHA.md §2.4): deliteľ smie byť desatinný („15 m² v balení“, „lišta 2,5 m“) – kladné číslo
  // do 999 s najviac 3 desatinnými miestami; celé 1 – 999 (04) ostávajú platné
  it('schéma: kladné množstvo na kus, deliteľ kladné číslo do 999, id výskytu nesmie začínať „k-“ (tvar zlúčeného riadku)', () => {
    const chyby = (x: unknown) => konfigModuluSchema.safeParse(x).error?.issues.map((i) => i.message) ?? []
    const st = (sucast: unknown, id = 'z1') => konfig({ dlazdice: { zasuvky: { zapnuta: true, vyskyty: [{ id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: { kabel: sucast as never } }] } } })
    expect(chyby(st({ krat: '4' }))).toEqual([])
    expect(chyby(st({ krat: '0' }))).toEqual(['Číslo musí byť väčšie ako 0.'])
    for (const x of ['999', '1.5', '2.4', '0.001']) expect(chyby(st({ delitel: x }))).toEqual([])
    for (const x of ['0', '0.0', '1000', '05', '1.2345']) expect(chyby(st({ delitel: x }))).toEqual(['Deliteľ musí byť kladné číslo do 999 (najviac 3 desatinné miesta).'])
    expect(chyby(st({}, 'k-00000000-0000-4000-8004-000000000012'))).toEqual(['Id výskytu nesmie začínať „k-“ (tvar zlúčeného riadku).'])
    expect(chyby(st({}, 'kz1'))).toEqual([])
    expect(delitelSchema.safeParse('4').success).toBe(true)
  })
})

describe('konfigurátor 05 – nové polia volieb sa nestratia (docs/KONFIGURATOR-PODLAHA.md §2.4)', () => {
  const R = malyRozpocet()
  const U = '00000000-0000-4000-8005-000000000001'
  const vyskyt = (id: string, x: Record<string, unknown>) => ({ id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })
  const volby = konfig({
    dlazdice: {
      podlaha: { zapnuta: true, vyskyty: [vyskyt('p1', { parametre: { vyrobok: 'laminat', rezerva: '8.50' }, miestnosti: ['m3', 'm1'], hlavnyVypnuty: true }) as never] },
      sokel: { zapnuta: true, vyskyty: [vyskyt('s1', { vynechane: ['m7', 'm2', 'm7'], sucasti: { lista: { rezerva: '10.0', delitel: '2.50' } } }) as never, vyskyt('s2', { vynechane: [] }) as never] },
    },
    ceny: { [U]: { nakupMj: '16.715', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false, predaj: '21.708', nazov: 'Laminát', udaje: { vyrobca: 'EGGER', popis: 'Dub' } } },
  })

  it('konfig.nastav → JSON → schéma → späť bez straty (vypnutý riadok, vynechané zoradené bez duplicít, rezerva a desatinný deliteľ, vlastné percento, údaje v snímke)', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'konfig.nastav', modul: 'm1', konfig: volby }))
    const k = v.rozpocet.moduly[0]?.konfig as KonfigModulu
    expect(k.dlazdice.podlaha?.vyskyty[0]).toMatchObject({ parametre: { rezerva: '8.50', vyrobok: 'laminat' }, hlavnyVypnuty: true })
    expect(k.dlazdice.sokel?.vyskyty.map((x) => [x.vynechane, x.sucasti])).toEqual([
      [['m2', 'm7'], { lista: { delitel: '2.5', rezerva: '10' } }],
      [undefined, {}],
    ])
    expect('vynechane' in (k.dlazdice.sokel?.vyskyty[1] as object)).toBe(false)
    expect(Object.keys(k.ceny[U]?.udaje ?? {})).toEqual(['popis', 'vyrobca'])
    const p = konfigModuluSchema.parse(JSON.parse(JSON.stringify(k)) as unknown)
    expect(normalizujKonfig(p)).toEqual(k)
    expect(ok(aplikujOperaciu(v.rozpocet, { typ: 'konfig.nastav', modul: 'm1', konfig: p })).rozpocet).toBe(v.rozpocet)
  })

  it('schéma: rezerva súčasti 0 – 100, vypnutý riadok iba true, vynechané kódy miestností', () => {
    const chyby = (x: unknown) => konfigModuluSchema.safeParse(x).error?.issues.map((i) => i.message) ?? []
    const st = (x: Record<string, unknown>) => konfig({ dlazdice: { sokel: { zapnuta: true, vyskyty: [vyskyt('s1', x) as never] } } })
    expect(chyby(st({ sucasti: { lista: { rezerva: '100' } } }))).toEqual([])
    expect(chyby(st({ sucasti: { lista: { rezerva: '100.5' } } }))).toEqual(['Percento smie byť najviac 100.'])
    expect(chyby(st({ sucasti: { lista: { rezerva: 'x' } } })).length).toBeGreaterThan(0)
    expect(chyby(st({ hlavnyVypnuty: false })).length).toBeGreaterThan(0)
    expect(chyby(st({ vynechane: ['m 1'] })).length).toBeGreaterThan(0)
  })
})

describe('schémy miestností a volieb', () => {
  it('kľúče entít a operácií', () => {
    expect(klucOperacie({ typ: 'miestnost.pridaj', miestnost: { ...miestnost('m1') } })).toBe('miestnost:m1')
    expect(klucOperacie({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { nazov: 'x' } })).toBe('miestnost:m1')
    expect(klucOperacie({ typ: 'miestnost.odstran', kod: '1.01' })).toBe('miestnost:1.01')
    expect(rozlozKluc('miestnost:1.01')).toEqual({ typ: 'miestnost', id: '1.01' })
  })

  it('neplatné voľby a miestnosti sa odmietnu so slovenskou hláškou', () => {
    const v = (x: unknown) => konfigModuluSchema.safeParse(x).error?.issues.map((i) => i.message) ?? []
    expect(v(konfig())).toEqual([])
    expect(v(konfig({ prepisyCien: { 'zly kluc': { predajMj: '1', nakupMj: null } } }))).toHaveLength(1)
    expect(v(konfig({ prepisyCien: { 'dlazba.format.f60x60': { predajMj: '1', nakupMj: null }, dlazba: { predajMj: '1', nakupMj: null }, 'dlazba/spar': { predajMj: '1', nakupMj: null } } }))).toEqual([])
    expect(v(konfig({ vlastneVolby: { 'malba.farba': [{ id: 'x-1', nazov: '  ', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] } }))).toContain(
      'Názov voľby nesmie byť prázdny.',
    )
    expect(v(konfig({ vlastneDlazdice: [{ id: 'x-1', krok: 'zaver', nazov: ' ', mj: 'ks', katalog: null, mnozstvo: 'kusy' }] }))).toContain('Názov práce nesmie byť prázdny.')
    expect(miestnostSchema.safeParse({ ...miestnost('m 1'), poradie: 1 }).success).toBe(false)
    expect(miestnostSchema.safeParse({ ...miestnost('m1', { znacky: ['Mokrá'] }), poradie: 1 }).success).toBe(false)
    expect(operaciaSchema.safeParse({ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { konfigKluc: 'a:hl' } }).success).toBe(false)
    expect(podmienkaVyskytuSchema.safeParse({ vsetky: [{ parameter: 'farba', znacka: 'farebna' }, { nie: { parameter: 'rozsah', je: ['stena'] } }] }).success).toBe(true)
    expect(podmienkaVyskytuSchema.safeParse({ parameter: 'farba', je: [] }).success).toBe(false)
  })

  it('rozpočet spred miestností (uložený návrh, konflikt) dostane prázdne miestnosti a predvolené konštanty', () => {
    const stary: Partial<ReturnType<typeof malyRozpocet>> = { ...malyRozpocet() }
    delete stary.miestnosti
    delete stary.vypocetMiestnosti
    const r = rozpocetSchema.parse(stary)
    expect(r.miestnosti).toEqual([])
    expect(r.vypocetMiestnosti).toEqual({ plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' })
    expect(r.moduly[0]?.konfig).toBeNull()
    expect(r.moduly[0]?.polozky[0]?.konfigKluc).toBeNull()
  })
})
