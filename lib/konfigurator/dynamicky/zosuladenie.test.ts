import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, novaPolozka, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idKatalogu01, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { ChybaZosuladenia, operacieKonfiguratora, pouziteKatalogy, snimkaVolieb, zosuladModul } from './zosuladenie'

const DEF = { [DEFINICIA_01_ID]: definicia01() }
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function vyskyt(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}
const konfig = (dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}) =>
  prazdnyKonfig({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])), ...x })

let n = 0
const noveId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

function aplikuj(r: Rozpocet, ops: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

const s01 = (r: Rozpocet) => r.moduly[0]!

describe('operacieKonfiguratora', () => {
  it('prvý klik: voľby + chýbajúce sekcie + nové riadky s UUID; hneď po zosúladení 0 operácií; jedno Vrátiť', () => {
    const r0 = rozpocet01()
    const k = konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m5', 'm6'] })], kontajner: [vyskyt('k1')] })
    const ops = operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: k }, noveId)
    expect(ops.map((o) => o.typ)).toEqual(['konfig.nastav', 'sekcia.pridaj', 'sekcia.pridaj', 'polozka.pridaj', 'polozka.pridaj', 'polozka.pridaj'])
    expect(ops.filter((o) => o.typ === 'sekcia.pridaj').map((o) => (o as Extract<Operacia, { typ: 'sekcia.pridaj' }>).sekcia.nazov)).toEqual(['Montáž podláh', 'Iné náklady'])
    const v = aplikujDavku(r0, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    const m = s01(v.rozpocet)
    expect(m.polozky.map((p) => [p.konfigKluc, p.predmet])).toEqual([
      ['d1:hl', 'Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC'],
      ['d1:spar', 'Špárovanie dlažby 60 × 60 cm – Kúpeľňa, WC'],
      ['k1:hl', 'Prenájom a odvoz kontajnera na odpad'],
    ])
    expect(m.polozky.every((p) => RE_UUID.test(p.id))).toBe(true)
    // snímka cien iba používaných položiek
    expect(Object.keys(m.konfig!.ceny).sort()).toEqual(
      [idKatalogu01('Pokládka dlažby 60 x 60cm'), idKatalogu01('Špárovanie dlažby s rozmerom 60 x 60 cm'), idKatalogu01('Sokel z dlažby'), idKatalogu01('Prenájom a odvoz kontajnera na odpad')].sort(),
    )
    expect(zosuladModul(v.rozpocet, DEF, 'stavba-praca', noveId)).toEqual([])
    expect(operacieKonfiguratora(v.rozpocet, DEF, { modul: 'stavba-praca', konfig: m.konfig }, noveId)).toEqual([
      { typ: 'konfig.nastav', modul: 'stavba-praca', konfig: m.konfig },
    ])
    expect(aplikuj(v.rozpocet, v.inverzne)).toEqual(r0)
  })

  it('zmena voľby: riadok s tým istým kľúčom si nechá id, poznámky, výkres, sekciu a poradie; zmiznutý sa odstráni; pôvodné položky sa nemenia', () => {
    const r0 = rozpocet01()
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m5'] })] }) }, noveId))
    const hl = s01(r1).polozky[0]!
    const sekciaPodlah = hl.sekciaId
    // ručná položka, poznámky na generovanom riadku, druhá sekcia s rovnakým názvom inak písaným
    const r2 = aplikuj(r1, [
      { typ: 'sekcia.pridaj', modul: 'stavba-praca', sekcia: { id: 'sx', nazov: 'práce maliarske ' } },
      { typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: sekciaPodlah, za: null, polozka: novaPolozka('rucna', { predmet: 'Ručná', mnozstvo: '1' }) },
      { typ: 'polozka.uprav', modul: 'stavba-praca', id: hl.id, zmeny: { poznamka: 'Pre klienta', internaPoznamka: 'interná', vykres: 'V-1' } },
    ] as Operacia[])
    const k2 = konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m5', 'm6'], parametre: { klad: 'diag' }, sucasti: { spar: { zapnuta: false } } })], malba: [vyskyt('b1', { miestnosti: ['m5'] })] })
    const ops = operacieKonfiguratora(r2, DEF, { modul: 'stavba-praca', konfig: k2 }, noveId)
    expect(ops.filter((o) => o.typ === 'sekcia.pridaj')).toEqual([])
    const r3 = aplikuj(r2, ops)
    const m = s01(r3)
    const novyHl = m.polozky.find((p) => p.konfigKluc === 'd1:hl')!
    expect(novyHl).toMatchObject({ id: hl.id, poznamka: 'Pre klienta', internaPoznamka: 'interná', vykres: 'V-1', sekciaId: sekciaPodlah, poradie: hl.poradie })
    expect(novyHl.predmet).toBe('Pokládka dlažby 60 × 60 cm, diagonálne – Kúpeľňa, WC')
    expect(m.polozky.find((p) => p.konfigKluc === 'd1:spar')).toBeUndefined()
    expect(m.polozky.find((p) => p.id === 'rucna')).toEqual(s01(r2).polozky.find((p) => p.id === 'rucna'))
    expect(m.polozky.filter((p) => p.konfigKluc?.startsWith('b1:')).every((p) => p.sekciaId === 'sx')).toBe(true)
    const uprav = ops.find((o) => o.typ === 'polozka.uprav') as Extract<Operacia, { typ: 'polozka.uprav' }>
    expect(Object.keys(uprav.zmeny).sort()).toEqual(['mnozstvo', 'nakupMj', 'predmet'])
    expect(zosuladModul(r3, DEF, 'stavba-praca', noveId)).toEqual([])
  })

  it('nový riadok ide za predchádzajúci generovaný riadok sekcie, inak na začiatok sekcie (pred ručné)', () => {
    const r0 = rozpocet01()
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig({ zakryvanie: [vyskyt('z')], vynaska: [vyskyt('v')] }) }, noveId))
    const sek = s01(r1).polozky[0]!.sekciaId
    const r2 = aplikuj(r1, [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: sek, za: null, polozka: novaPolozka('rucna', { predmet: 'Ručná' }) }])
    const r3 = aplikuj(r2, operacieKonfiguratora(r2, DEF, { modul: 'stavba-praca', konfig: konfig({ zakryvanie: [vyskyt('z')], cistenie: [vyskyt('c')], vynaska: [vyskyt('v')] }) }, noveId))
    const poradie = [...s01(r3).polozky].sort((a, b) => a.poradie - b.poradie).map((p) => p.konfigKluc ?? p.id)
    expect(poradie).toEqual(['rucna', 'z:hl', 'c:hl', 'v:hl'])
    const r4 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig({ vynaska: [vyskyt('v')] }) }, noveId))
    const r5 = aplikuj(r4, operacieKonfiguratora(r4, DEF, { modul: 'stavba-praca', konfig: konfig({ zakryvanie: [vyskyt('z')], vynaska: [vyskyt('v')] }) }, noveId))
    expect([...s01(r5).polozky].sort((a, b) => a.poradie - b.poradie).map((p) => p.konfigKluc)).toEqual(['z:hl', 'v:hl'])
  })

  it('zmena miestností prepočíta všetky moduly s voľbami; Vrátiť jedným krokom', () => {
    const r0 = rozpocet01()
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig({ dlazba: [vyskyt('d1', { miestnosti: ['m5', 'm6'] })] }) }, noveId))
    const ops = operacieKonfiguratora(r1, DEF, { miestnosti: [{ typ: 'miestnost.uprav', kod: 'm6', zmeny: { dlzka: '2' } }] }, noveId)
    expect(ops.map((o) => o.typ)).toEqual(['miestnost.uprav', 'polozka.uprav', 'polozka.uprav'])
    const v = aplikujDavku(r1, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    expect(s01(v.rozpocet).polozky[0]?.mnozstvo).toBe('6.12')
    expect(aplikuj(v.rozpocet, v.inverzne)).toEqual(r1)
    // odstránenie miestnosti: voľby si kód nechajú, generátor ho ignoruje
    const bez = aplikuj(r1, operacieKonfiguratora(r1, DEF, { miestnosti: [{ typ: 'miestnost.odstran', kod: 'm5' }] }, noveId))
    expect(s01(bez).konfig?.dlazdice.dlazba?.vyskyty[0]?.miestnosti).toEqual(['m5', 'm6'])
    expect(s01(bez).polozky[0]?.predmet).toBe('Pokládka dlažby 60 × 60 cm – WC')
  })

  it('voľby null (Vrátiť prvého kliku cez zosúladenie) odstránia generované riadky', () => {
    const r0 = rozpocet01()
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig({ zakryvanie: [vyskyt('z')] }) }, noveId))
    const r2 = aplikuj(r1, operacieKonfiguratora(r1, DEF, { modul: 'stavba-praca', konfig: null }, noveId))
    expect(s01(r2).polozky).toEqual([])
    expect(s01(r2).konfig).toBeNull()
  })

  it('snímka cien: používané položky, doplnenie z cenníka definície, chýbajúca ostane chýbať', () => {
    const def = definicia01()
    const k = konfig({ dlazba: [vyskyt('d', { parametre: { format: 'f30x30' } })], vzt: [vyskyt('v')] }, { ceny: {} })
    expect([...pouziteKatalogy(def, k)].sort()).toEqual(
      [idKatalogu01('Pokládka dlažby – formát do 30 cm'), idKatalogu01('Špárovanie dlažby s rozmerom 60 x 60 cm'), idKatalogu01('Sokel z dlažby'), idKatalogu01('Montáž rozvodov - vzduchotechnika')].sort(),
    )
    const vsetky = snimka01()
    expect(Object.keys(snimkaVolieb(def, k, vsetky))).toHaveLength(4)
    expect(snimkaVolieb(def, k, null)).toEqual({})
    const vypnuta = prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: false, vyskyty: [vyskyt('d')] } } })
    expect(snimkaVolieb(def, vypnuta, vsetky)).toEqual({})
    const vlastna = prazdnyKonfig({
      dlazdice: { 'x-1': { zapnuta: true, vyskyty: [vyskyt('x')] } },
      vlastneDlazdice: [{ id: 'x-1', krok: 'zaver', nazov: 'Moja', mj: 'ks', katalog: null, mnozstvo: 'kusy' }],
    })
    expect(pouziteKatalogy(def, vlastna).size).toBe(0)
  })

  it('chyby volajúceho: chýbajúca definícia, neznámy modul, neplatná zmena miestností', () => {
    const r0 = rozpocet01()
    expect(() => operacieKonfiguratora(r0, {}, { modul: 'stavba-praca', konfig: konfig({}) }, noveId)).toThrow(ChybaZosuladenia)
    expect(() => zosuladModul(r0, DEF, 'nie-je', noveId)).toThrow('Modul „nie-je“ neexistuje.')
    expect(() => operacieKonfiguratora(r0, DEF, { miestnosti: [{ typ: 'miestnost.odstran', kod: 'm9' }] }, noveId)).toThrow('Miestnosť „m9“ neexistuje.')
    expect(() => operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: { ...konfig({}), definiciaId: '22222222-2222-4222-8222-222222222222' } }, noveId)).toThrow(
      'Definícia konfigurátora 22222222-2222-4222-8222-222222222222 nie je načítaná.',
    )
  })
})
