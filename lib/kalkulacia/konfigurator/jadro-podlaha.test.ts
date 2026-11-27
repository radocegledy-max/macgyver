/**
 * Drobné schopnosti jadra pre 05 (docs/KONFIGURATOR-PODLAHA.md §3.1, §3.6): kódy odvodeného množstva, vlastné percento
 * rezervy, víťazná voľba pre názov riadku, číslo pravidla súčasti, kľúč predpočítaných kusov podľa podmienky, názov
 * položky v súčasti mimo skupiny, moduly na čítanie, vynechané miestnosti v kódoch volieb a výber `okrem` v spotrebe.
 */
import { describe, expect, it } from 'vitest'
import { definicia05, doplnok05, konfig05, miestnosti05, podlaha05, prazdnyKonfig05, rozpocet05, vstup05 } from '@/lib/testy/podlaha'
import { definicia01 } from '@/lib/testy/konfigurator'
import { volbaVyskytu } from './ceny'
import { cisloSucasti, generujModul } from './generuj'
import { kodyVoVolbach } from './kusy'
import { kodyOdvodene, velicinyMiestnosti, VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { hodnotyVyskytu, vlastnaRezerva } from './podmienky'
import { modulyNaCitanie, modulyOdporucani, vypocetSpotreby } from './praca'
import type { Dlazdica, PravidloSpotreby, Sucast } from './typy'

const def = definicia05()
const podlaha = () => def.kroky[0]!.dlazdice[0]!

describe('kódy odvodeného množstva a vlastná rezerva', () => {
  it('kodyOdvodene: zjednotenie v poradí miestností, bez duplicít, bez vynechaných a bez kódov mimo verzie', () => {
    const poradie = new Map([['m1', 0], ['m2', 1], ['m7', 6]])
    expect(kodyOdvodene([{ kody: ['m7', 'm1'] }, { kody: ['m1', 'm2', 'm99'] }], poradie)).toEqual(['m1', 'm2', 'm7'])
    expect(kodyOdvodene([{ kody: ['m7', 'm1'] }, { kody: ['m2'] }], poradie, ['m7'])).toEqual(['m1', 'm2'])
    expect(kodyOdvodene([], poradie)).toEqual([])
  })

  it('vlastnaRezerva: číslo 0 – 100 kanonicky ako voľba („8,5 %“), inak null; parameter bez `vlastna` vlastné percento nemá', () => {
    expect(vlastnaRezerva({ vlastna: { text: 'vlastná' } }, '8.50')).toEqual({ id: '8.5', nazov: '8,5 %', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], percento: '8.5' })
    expect(vlastnaRezerva({ vlastna: { text: 'vlastná' } }, '100')?.percento).toBe('100')
    for (const x of ['100.1', '-1', 'r5', 8, undefined]) expect(vlastnaRezerva({ vlastna: { text: 'v' } }, x)).toBeNull()
    expect(vlastnaRezerva({}, '8')).toBeNull()
    // hodnoty výskytu: vlastné percento je voľba `vlastna`, voľba definície ostáva voľbou definície
    const h = hodnotyVyskytu(prazdnyKonfig05(), podlaha(), { parametre: { rezerva: '8' } })
    expect(h.rezerva).toMatchObject({ typ: 'volba', vlastna: true, volba: { id: '8', percento: '8' } })
    expect(hodnotyVyskytu(prazdnyKonfig05(), podlaha(), { parametre: { rezerva: 'r10' } }).rezerva).toMatchObject({ vlastna: false, volba: { id: 'r10' } })
  })
})

describe('názov riadku z položky a číslo pravidla', () => {
  it('volbaVyskytu: víťazná voľba ceny, inak zvolená voľba bez ceny, bez cenového parametra null', () => {
    const k = prazdnyKonfig05()
    expect(volbaVyskytu(podlaha(), hodnotyVyskytu(k, podlaha(), { parametre: { vyrobok: 'vinyl' } }), k)?.id).toBe('vinyl')
    const bezCeny = { ...podlaha(), parametre: podlaha().parametre.map((p) => (p.typ === 'cena' ? { ...p, volby: p.volby.map((o) => ({ ...o, katalog: null })) } : p)) } as Dlazdica
    expect(volbaVyskytu(bezCeny, hodnotyVyskytu(k, bezCeny, { parametre: {} }), k)?.id).toBe('laminat')
    const nic = { ...podlaha(), parametre: [] }
    expect(volbaVyskytu(nic, {}, k)).toBeNull()
    // neznáma voľba (chyba výskytu) sa preskočí
    expect(volbaVyskytu(podlaha(), hodnotyVyskytu(k, podlaha(), { parametre: { vyrobok: 'nie' } }), k)).toBeNull()
  })

  it('cisloSucasti: krat / rezerva / deliteľ pravidla hlavné a deliteľ kusov dlaždíc – zo zákazky iba pri upraviteľnej, inak definícia; bez čísla null', () => {
    const hl = (x: Partial<Sucast>): Pick<Sucast, 'mnozstvo' | 'upravitelna'> => ({ mnozstvo: { druh: 'hlavne', krat: '2', rezerva: '5', delitel: '2.4' }, upravitelna: true, ...x })
    expect(['krat', 'rezerva', 'delitel'].map((p) => cisloSucasti(hl({}), { rezerva: '10' }, p as 'krat'))).toEqual(['2', '10', '2.4'])
    expect(cisloSucasti(hl({ upravitelna: false }), { rezerva: '10' }, 'rezerva')).toBe('5')
    expect(cisloSucasti(hl({ mnozstvo: { druh: 'hlavne' } }), undefined, 'krat')).toBeNull()
    const kusy: Pick<Sucast, 'mnozstvo' | 'upravitelna'> = { mnozstvo: { druh: 'kusyDlazdic', znacka: 'z', tvary: ['a', 'b', 'c'], delitel: '15' }, upravitelna: true }
    expect([cisloSucasti(kusy, { delitel: '12' }, 'delitel'), cisloSucasti(kusy, undefined, 'krat'), cisloSucasti({ mnozstvo: { druh: 'pevne', mnozstvo: '1' }, upravitelna: true }, undefined, 'delitel')]).toEqual(['12', null, null])
  })

  it('súčasť s názvom položky mimo skupiny: snímka → voľba parametra ceny → názov súčasti; dve pravidlá s rôznou podmienkou sa neprepíšu; pravidlo hlavné iba s rezervou; počet miestností bez `menej`', () => {
    const d = definicia05()
    const podlozka = d.kroky[1]!.dlazdice[0]!
    const zaklad = podlozka.sucasti[0]!
    podlozka.parametre = [{ typ: 'cena', id: 'druh', nazov: 'Druh', podmienka: null, predvolena: 'a', pravidlo: null, ukazCenu: false, vlastna: null, volby: [{ id: 'a', nazov: 'Podložka A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] }]
    const bezHlavnej = (x: Sucast): Sucast => {
      const y = { ...x }
      delete y.hlavna
      return y
    }
    // druhé pravidlo s tou istou značkou a opačnou podmienkou (napr. fólia pod vinyl) – vlastný súčet
    const folia: Sucast = bezHlavnej({
      ...zaklad,
      id: 'folia',
      nazov: 'Fólia',
      cena: { druh: 'podlaParametra', parameter: 'druh', volby: {}, pravidlo: null, inak: null },
      mnozstvo: { druh: 'kusyDlazdic', znacka: 'podlaha', tvary: ['m²', 'm²', 'm²'], delitel: '10', ak: { nie: { parameter: 'vyrobok', znacka: 'podlozka' } } },
    })
    const paska: Sucast = bezHlavnej({ ...zaklad, id: 'bez', nazov: 'Páska', cena: { druh: 'ziadna' }, mnozstvo: { druh: 'hlavne', rezerva: '10' } })
    podlozka.sucasti = [zaklad, folia, paska]
    const prechod = d.kroky[1]!.dlazdice[2]!
    delete (prechod.mnozstvo as { menej?: string }).menej
    const g = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m2', 'm7'])], podlozka: [doplnok05('d1')], prechod: [doplnok05('d3')] }), miestnosti05(), d))
    expect(g.riadky.filter((r) => r.dlazdica === 'podlozka').map((r) => [r.predmet, r.mnozstvo])).toEqual([
      ['Podložka Silenzio Duo', '2'],
      ['Podložka A', '2'],
      // iba rezerva bez deliteľa: r2(1 × 1,1) – bez zaokrúhlenia nahor
      ['Páska', '1.1'],
    ])
    expect(g.vyskyty.d1?.sucasti.map((s) => s.zDlazdic?.pocet ?? s.zHlavneho)).toEqual(['22.93', '17.35', { zaklad: '1', sRezervou: '1.1', rezerva: { hodnota: '10', povodne: '10', upravene: false } }])
    expect(g.vyskyty.d3).toMatchObject({ mnozstvo: '3', navrh: '3' })
  })
})

describe('moduly na čítanie, kódy vo voľbách, výber v spotrebe', () => {
  it('modulyNaCitanie: odporúčania z iného konfigurátora a prepojenia dlaždíc bez duplicít; staré meno je to isté', () => {
    expect(modulyNaCitanie(def)).toEqual(['stavba-praca'])
    expect(modulyNaCitanie(definicia01())).toEqual([])
    const dve = definicia05()
    dve.kroky[1]!.odporucania[0]!.zKonfiguratora = { modul: 'stavba-praca', podmienka: { dlazdica: 'plavajuca' } }
    dve.kroky[1]!.dlazdice[0]!.prepojenie = { ...podlaha().prepojenie!, modul: 'zdravotechnika' }
    expect(modulyNaCitanie(dve)).toEqual(['stavba-praca', 'zdravotechnika'])
    expect(modulyOdporucani).toBe(modulyNaCitanie)
  })

  it('kodyVoVolbach: aj vynechané miestnosti líšt (nová miestnosť by vynechanie zdedila)', () => {
    const r = rozpocet05(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])], sokel: [doplnok05('d2', { vynechane: ['m9'] })] }))
    expect([...kodyVoVolbach(r)].sort()).toEqual(['m1', 'm9'])
  })

  it('spotreba so základom z miestností `soZnackou.okrem` (izby bez kuchyne)', () => {
    const m = miestnosti05()
    const veliciny = new Map(m.map((x) => [x.kod, velicinyMiestnosti(x, V)]))
    const pravidlo: PravidloSpotreby = {
      druh: 'spotreba',
      zaklad: { druh: 'miestnosti', velicina: 'podlaha', vyber: { druh: 'soZnackou', znacky: ['izba'], okrem: ['kuchyna', 'mokra'] } },
      spotreba: '1',
      delit: false,
      jednotka: 'm²',
      variant: null,
      nasobky: [],
      navyse: null,
      zaVyskyt: false,
      rezerva: false,
      balenie: null,
      odporucane: [],
    }
    const praca = { vyskyt: 'v', mnozstvo: '0', mj: 'm²', kratko: '', dlzka: null, miestnosti: ['m1', 'm2', 'm3', 'm5'], vlastne: false, hodnoty: {}, sucasti: new Set<string>() }
    expect(vypocetSpotreby(pravidlo, [praca], { veliciny, vypocet: V, rezerva: '0', variant: null, prepis: null, mj: 'm²' }).mnozstvo).toBe('35.44')
  })
})
