import { describe, expect, it } from 'vitest'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { konfig03, rozpocet03, vec } from '@/lib/testy/zdravotechnika'
import { definicia04, konfig04, miestnostiSablony04, miestnostiStarsie04, vec04 } from '@/lib/testy/elektroinstalacia'
import type { Rozpocet } from '../typy'
import {
  BEZ_KUSOV,
  kodyVoVolbach,
  kusyVMiestnosti,
  kusyVyskytu,
  miestoKusu,
  obsadeneKusmi,
  prazdneMiestnosti,
  rozdelenieNavrhu,
  rozdelenieZvycajne,
  splnaMiesto,
  sucetKusov,
  veciKroku,
  zlucZaniknute,
  zvycajnyPocet,
  zvysokNavrhu,
} from './kusy'
import type { Dlazdica, Vyskyt, ZvycajnePocty } from './typy'
import { najdiDlazdicu } from './volby'

const M = miestnostiVzoru()
const otocene = [...M].reverse()

describe('miesto kusu', () => {
  it('prvé kritérium, ktoré spĺňa aspoň jedna miestnosť; prvá miestnosť v poradí miestností (nie v poradí poľa)', () => {
    expect(miestoKusu([{ znacka: 'wc' }, { znacka: 'kupelna' }], otocene)).toBe('m6')
    expect(miestoKusu([{ znacka: 'neexistuje' }, { znacka: 'kupelna' }], M)).toBe('m5')
    expect(miestoKusu([{ okno: true }, { kazda: true }], otocene)).toBe('m1')
    expect(miestoKusu([{ kazda: true }], M)).toBe('m1')
    expect(miestoKusu([{ znacka: 'kuchyna' }], [])).toBeNull()
    expect(miestoKusu([], M)).toBeNull()
  })

  it('ďalší výskyt: prvá miestnosť v poradí kritérií, kde kus ešte nie je; inak „Inde“', () => {
    expect(miestoKusu([{ znacka: 'kupelna' }, { znacka: 'wc' }], M, new Set(['m5']))).toBe('m6')
    expect(miestoKusu([{ okno: true }, { kazda: true }], M, new Set(['m1', 'm2', 'm3', 'm4']))).toBe('m5')
    expect(miestoKusu([{ znacka: 'kupelna' }], M, new Set(['m5']))).toBeNull()
  })

  it('kritériá miesta', () => {
    expect(splnaMiesto({ znacka: 'mokra' }, { okna: 0, znacky: ['mokra'] })).toBe(true)
    expect(splnaMiesto({ okno: true }, { okna: 0, znacky: [] })).toBe(false)
    expect(splnaMiesto({ kazda: true }, { okna: 0, znacky: [] })).toBe(true)
  })
})

describe('rozdelenie návrhu po miestnostiach', () => {
  it('miestnosti s oknom, okná, dvere, miestnosti so značkou / bez značky (v poradí miestností)', () => {
    expect(rozdelenieNavrhu({ velicina: 'miestnostiSOknom', znacka: null }, otocene)).toEqual({ m1: '1', m2: '1', m3: '1', m4: '1' })
    const sDvomaOknami = M.map((m) => (m.kod === 'm1' ? { ...m, okna: 2 } : m))
    expect(rozdelenieNavrhu({ velicina: 'okna', znacka: null }, sDvomaOknami)).toEqual({ m1: '2', m2: '1', m3: '1', m4: '1' })
    expect(rozdelenieNavrhu({ velicina: 'dvere', znacka: null }, M)).toEqual({ m1: '2', m2: '1', m3: '1', m4: '1', m5: '1', m6: '1', m7: '5' })
    expect(rozdelenieNavrhu({ velicina: 'miestnostiSoZnackou', znacka: 'mokra' }, M)).toEqual({ m5: '1', m6: '1' })
    expect(Object.keys(rozdelenieNavrhu({ velicina: 'miestnostiSoZnackou', znacka: null }, M))).toHaveLength(7)
    expect(rozdelenieNavrhu({ velicina: 'miestnostiSOknom', znacka: null }, [])).toEqual({})
  })
})

describe('kusy výskytu', () => {
  it('po existujúcich miestnostiach v poradí, „Inde“ so zaniknutými kódmi, súčet', () => {
    expect(kusyVyskytu(vec('a', { m6: 2, m1: 1, m9: 3 }, 1), M)).toEqual({ podla: [['m1', '1'], ['m6', '2']], inde: '4', zOdobratych: '3', spolu: '7' })
    expect(kusyVyskytu({}, M)).toEqual({ podla: [], inde: '0', zOdobratych: '0', spolu: '0' })
    // robustnosť: 0 a záporné kusy (zod ich nepustí) sa nerátajú, desatinné sa zaokrúhlia
    expect(kusyVyskytu({ rozmiestnenie: { miestnosti: { m1: '0', m2: '-2', m3: '1.5' }, inde: '-1' } }, M)).toEqual({ podla: [['m3', '2']], inde: '0', zOdobratych: '0', spolu: '2' })
  })

  it('zlúčenie zaniknutých miestností do „Inde“; bez zmeny ten istý objekt', () => {
    const v = vec('a', { m6: 2, m9: 3, m8: 1 }, 1)
    expect(zlucZaniknute(v, M).rozmiestnenie).toEqual({ miestnosti: { m6: '2' }, inde: '5' })
    const bez = vec('b', { m6: 2 })
    expect(zlucZaniknute(bez, M)).toBe(bez)
    const bezRozmiestnenia: Vyskyt = { ...bez, rozmiestnenie: undefined }
    expect(zlucZaniknute(bezRozmiestnenia, M)).toBe(bezRozmiestnenia)
    expect(BEZ_KUSOV).toEqual({ miestnosti: {}, inde: '0' })
  })
})

describe('obsadené miestnosti a zvyšok návrhu', () => {
  const k = konfig03({ radiator: [vec('r1', { m1: 1, m9: 1 }), vec('r2', { m2: 2, m3: '0' as unknown as number }), { ...vec('r3', {}), rozmiestnenie: undefined }] })

  it('miestnosti s kusom v niektorom výskyte dlaždice (okrem výskytu); neznáma dlaždica = žiadne', () => {
    expect([...obsadeneKusmi(k, 'radiator')].sort()).toEqual(['m1', 'm2', 'm9'])
    expect([...obsadeneKusmi(k, 'radiator', 'r1')]).toEqual(['m2'])
    expect(obsadeneKusmi(k, 'wc').size).toBe(0)
  })

  it('„Do každej miestnosti s oknom“ – miestnosti návrhu bez kusu; dlaždica bez návrhu = prázdne', () => {
    const navrh = { id: 'radiator', navrhMnozstva: { text: 'x', velicina: 'miestnostiSOknom' as const, znacka: null } }
    expect(zvysokNavrhu(navrh, k, M)).toEqual({ m3: '1', m4: '1' })
    expect(zvysokNavrhu({ id: 'radiator', navrhMnozstva: null }, k, M)).toEqual({})
  })
})

describe('kódy miestností vo voľbách a kusy v miestnosti', () => {
  const r = (): Rozpocet => {
    const z = rozpocet03(konfig03({ wc: [vec('w', { m6: 1, m8: 2 })], radiator: [{ ...vec('r', {}), rozmiestnenie: undefined, miestnosti: ['m7'] }] }))
    const m = z.moduly[0]!
    return {
      ...z,
      moduly: [
        m,
        { ...m, kod: 'stavba-praca', konfig: null },
        { ...m, kod: 'elektroinstalacia', zapnuty: false, konfig: konfig03({ wc: [vec('e', { m6: 5 })] }) },
        { ...m, kod: 'iny', konfig: { ...konfig03({}), dlazdice: { wc: { zapnuta: false, vyskyty: [vec('v', { m6: 7 })] } } } },
      ],
    }
  }

  it('kódy z výskytov (miestnosti aj rozmiestnenie, aj vypnuté)', () => {
    expect([...kodyVoVolbach(r())].sort()).toEqual(['m6', 'm7', 'm8'])
    expect(kodyVoVolbach({ moduly: [] }).size).toBe(0)
  })

  it('kusy v miestnosti cez zapnuté moduly a dlaždice', () => {
    expect(kusyVMiestnosti(r(), 'm8')).toBe('2')
    expect(kusyVMiestnosti(r(), 'm6')).toBe('1')
    expect(kusyVMiestnosti(r(), 'm7')).toBe('0')
  })
})

describe('zvyčajné počty a mriežka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.1, §3.7 bod 6)', () => {
  const zasuvky = () => najdiDlazdicu(definicia04(), 'zasuvky') as Dlazdica
  const z = () => zasuvky().zvycajne as ZvycajnePocty

  it('prvé pravidlo, ktorého značku miestnosť má, inak „inak“; bez značiek „inak“', () => {
    expect(zvycajnyPocet(z(), { znacky: ['izba', 'obyvacka'] })).toBe(6)
    expect(zvycajnyPocet(z(), { znacky: ['kuchyna', 'izba'] })).toBe(7)
    expect(zvycajnyPocet(z(), { znacky: ['mokra', 'kupelna', 'izba'] })).toBe(2)
    expect(zvycajnyPocet(z(), { znacky: ['mokra', 'izba', 'wc'] })).toBe(0)
    // staršia zákazka: WC bez `wc` cez `mokra`, Chodba bez `chodba` = inak
    expect(zvycajnyPocet(z(), { znacky: ['mokra', 'izba'] })).toBe(0)
    expect(zvycajnyPocet(z(), { znacky: [] })).toBe(1)
    expect(zvycajnyPocet(z(), { znacky: ['vonkajsia'] })).toBe(1)
  })

  it('zvyčajné počty nad šablónou: zásuvky 25, vypínače 12, svetlá 16, internet 3; staršia zákazka WC 0 / 1 / 1 / 0, Chodba 1 / 1 / 1 / 0', () => {
    const def = definicia04()
    const spolu = (id: string, m = miestnostiSablony04()) => Object.values(rozdelenieZvycajne(najdiDlazdicu(def, id) as Dlazdica, m)).reduce((s, n) => s + Number(n), 0)
    expect(['zasuvky', 'vypinace', 'svetla', 'internet'].map((id) => spolu(id))).toEqual([25, 12, 16, 3])
    const stare = miestnostiStarsie04()
    const v = (id: string, kod: string) => rozdelenieZvycajne(najdiDlazdicu(def, id) as Dlazdica, stare)[kod] ?? '0'
    expect(['zasuvky', 'vypinace', 'svetla', 'internet'].map((id) => v(id, 'm6'))).toEqual(['0', '1', '1', '0'])
    expect(['zasuvky', 'vypinace', 'svetla', 'internet'].map((id) => v(id, 'm7'))).toEqual(['1', '1', '1', '0'])
    // výber miestností, vec bez zvyčajných počtov nič
    expect(rozdelenieZvycajne(zasuvky(), miestnostiSablony04(), ['m2', 'm6', 'm9'])).toEqual({ m2: '7' })
    expect(rozdelenieZvycajne(najdiDlazdicu(def, 'doska') as Dlazdica, miestnostiSablony04())).toEqual({})
  })

  it('súčet kusov výskytu (aj „Inde“ a zaniknuté kódy), veci kroku, prázdne riadky mriežky', () => {
    expect(sucetKusov({ rozmiestnenie: { miestnosti: { m1: '2', m99: '3' }, inde: '1' } })).toBe('6')
    expect(sucetKusov({})).toBe('0')
    const def = definicia04()
    expect(veciKroku(def.kroky[0]!).map((x) => x.id)).toEqual(['zasuvky', 'vypinace', 'svetla', 'internet'])
    expect(veciKroku(def.kroky[2]!)).toEqual([])
    const m = miestnostiSablony04()
    const k = konfig04({ zasuvky: [vec04('z', { m1: 1 })], svetla: [vec04('s', { m3: 1 }, 2)] })
    expect(prazdneMiestnosti(def, k, 'miestnosti', m)).toEqual(['m2', 'm4', 'm5', 'm6', 'm7'])
    // vypnutá vec (zapamätané kusy) sa neráta, neznámy krok nič
    expect(prazdneMiestnosti(def, { dlazdice: { ...k.dlazdice, svetla: { zapnuta: false, vyskyty: k.dlazdice.svetla!.vyskyty } } }, 'miestnosti', m)).toEqual(['m2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    expect(prazdneMiestnosti(def, k, 'nie', m)).toEqual([])
  })
})
