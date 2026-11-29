/**
 * Agent bez AI pri konfigurátore 05 Podlaha (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.1): karty ako kandidáti
 * príkazu „pridaj laminát do obývačky a spálne“ (presun z inej podlahy povie veta), „pridaj podlahu do izieb“ / „…
 * v celom byte okrem kúpeľne a WC“ (návrhy „Naraz:“, predvolená karta), „podlaha ako pokládka“ (frázy prepojenia),
 * „pridaj podložku a lišty“ (frázy odporúčania), „pridaj lišty“ = čipy, „pridaj laminát“ bez miestnosti = otázka čipmi
 * (čip prejde pravidlom), príklad pod poľom. Správanie 01 – 04 overujú `prikaz.test.ts`, `veci.test.ts`, `mriezka.test.ts`.
 */
import { describe, expect, it } from 'vitest'

import { prikladPrace } from '@/components/agent/pohlad'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu, kodyNavrhuMiestnosti, pridajKartyZPrikazu, vetaBezPrepojenia } from '@/lib/konfigurator/dynamicky/prace'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia05, ine01, konfig05, miestnosti05, podlaha05, POKLADKA_01, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'
import { otazkaKarty, vetyKariet } from './texty'

const DEF = definicia05()
const M = miestnosti05()
const MIESTNOSTI = M.map((m) => ({ kod: m.kod, nazov: m.nazov }))

/** Kontext panela v Skladaní 05 (dlaždice z obrazovky – `dlazdicePrikazu` nad voľbami a miestnosťami zákazky). */
function sk05(konfig: KonfigModulu = prazdnyKonfig05(), zmena: Partial<KontextPrikazu> = {}): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: [
      { kod: 'stavba-praca', nazov: 'Stavba – práca', zapnuty: true },
      { kod: 'podlaha', nazov: 'Podlaha', zapnuty: true },
    ],
    miestnosti: ['Obývačka', 'Kuchyňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(DEF, konfig, null, M),
    miestnostiZakazky: MIESTNOSTI,
    ...zmena,
  }
}

const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const karty = (karty: unknown[], x: object = {}) => ({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [], karty, ...x })
const bezMedzier = (s: string) => s.replace(/[  ]/g, ' ')

describe('podlaha – rozpoznanie bez AI', () => {
  it('„pridaj laminát do obývačky a spálne“, „pridaj vinyl do kuchyne“: karta s miestnosťami zákazky', () => {
    expect(rozpoznajPrikaz('pridaj laminát do obývačky a spálne', sk05())).toEqual(karty([{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: ['m1', 'm3'], cast: 'laminát' }]))
    expect(rozpoznajPrikaz('pridaj vinyl do kuchyne', sk05())).toEqual(karty([{ id: 'podlaha', volba: 'vinyl', predvolena: false, miestnosti: ['m2'], cast: 'vinyl' }]))
    // tvar názvu karty a slovo dlaždice („vinylovú podlahu“), plný názov karty
    expect(rozpoznajPrikaz('pridaj vinylovú podlahu do kuchyne a chodby', sk05())).toEqual(karty([{ id: 'podlaha', volba: 'vinyl', predvolena: false, miestnosti: ['m2', 'm7'], cast: 'vinylovú podlahu' }]))
    expect(rozpoznajPrikaz('pridaj Laminát HOME Classic do detskej izby', sk05())).toMatchObject(karty([{ volba: 'laminat', miestnosti: ['m4'] }]))
    expect(rozpoznajPrikaz('pridaj drevenú do obývačky', sk05())).toMatchObject(karty([{ volba: 'drevena', miestnosti: ['m1'] }]))
    // „do miestnosti <názov>“ (čip otázky, príklad pod poľom) a „do všetkých miestností“
    expect(rozpoznajPrikaz('pridaj laminát do miestnosti Detská izba', sk05())).toMatchObject(karty([{ volba: 'laminat', miestnosti: ['m4'] }]))
    expect(rozpoznajPrikaz('pridaj laminát do všetkých miestností', sk05())).toMatchObject(karty([{ volba: 'laminat', miestnosti: 'vsetky' }]))
  })

  it('„pridaj podlahu do izieb“ = predvolená karta + návrh „Naraz:“; „v celom byte okrem kúpeľne a WC“; tvar čipu „pre izby“ a „ako pokládka …“', () => {
    expect(rozpoznajPrikaz('pridaj podlahu do izieb', sk05())).toEqual(karty([{ id: 'podlaha', volba: 'laminat', predvolena: true, miestnosti: { naraz: 'izby' }, cast: 'podlahu' }]))
    expect(rozpoznajPrikaz('pridaj podlahu v izbách', sk05())).toMatchObject(karty([{ predvolena: true, miestnosti: { naraz: 'izby' } }]))
    expect(rozpoznajPrikaz('pridaj podlahu v celom byte okrem kúpeľne a WC', sk05())).toMatchObject(karty([{ volba: 'laminat', predvolena: true, miestnosti: { naraz: 'byt' } }]))
    expect(rozpoznajPrikaz('pridaj vinyl do celého bytu okrem kúpeľne a WC', sk05())).toMatchObject(karty([{ volba: 'vinyl', predvolena: false, miestnosti: { naraz: 'byt' } }]))
    expect(rozpoznajPrikaz('pridaj laminát pre izby', sk05())).toMatchObject(karty([{ volba: 'laminat', miestnosti: { naraz: 'izby' } }]))
    expect(rozpoznajPrikaz('pridaj laminát ako pokládka v Stavbe – práca', sk05())).toMatchObject(karty([{ volba: 'laminat', miestnosti: { naraz: 'pokladka' } }]))
  })

  it('„podlaha ako pokládka“ / „podlaha podľa stavby“ = fráza prepojenia; „pridaj podložku a lišty“ = fráza odporúčania', () => {
    for (const t of ['podlaha ako pokládka', 'Podlaha podľa stavby.', 'pridaj podlahu ako pokládku', 'daj podlaha ako pokládka']) {
      const r = rozpoznajPrikaz(t, sk05())
      if (t === 'pridaj podlahu ako pokládku') expect(r.druh, t).not.toBe('prepojenie')
      else expect(r, t).toEqual({ druh: 'prepojenie', dlazdica: 'podlaha' })
    }
    expect(rozpoznajPrikaz('pridaj podložku a lišty', sk05())).toEqual({ druh: 'odporucanie', dlazdica: 'podlozka', krok: 'doplnky' })
    expect(rozpoznajPrikaz('Pridaj podložka a lišty.', sk05())).toEqual({ druh: 'odporucanie', dlazdica: 'podlozka', krok: 'doplnky' })
    // mimo Skladania 05 fráza pravidlo nemá (ide AI / nič)
    expect(rozpoznajPrikaz('podlaha ako pokládka', sk05(prazdnyKonfig05(), { obrazovka: 'vymery', dlazdice: undefined })).druh).toBe('nic')
  })

  it('„pridaj lišty“ = nejasné (čipy Soklové lišty · Prechodové lišty); „pridaj podložku“ = dlaždica; „pridaj laminát“ bez miestnosti', () => {
    expect(rozpoznajPrikaz('pridaj lišty', sk05())).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [{ cast: 'lišty', ids: ['sokel', 'prechod'] }] })
    expect(rozpoznajPrikaz('pridaj podložku', sk05())).toEqual({ druh: 'dlazdice', zapnut: ['podlozka'], uzZapnute: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('pridaj soklové lišty', sk05())).toEqual({ druh: 'dlazdice', zapnut: ['sokel'], uzZapnute: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('pridaj laminát', sk05())).toEqual(karty([{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: null, cast: 'laminát' }]))
    // karta a dlaždica naraz: karta bez miestnosti, podložka sa zapne
    expect(rozpoznajPrikaz('pridaj laminát a podložku', sk05())).toEqual(karty([{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: null, cast: 'laminát' }], { zapnut: ['podlozka'] }))
    // miestnosť, ktorú zákazka nemá – nič sa nehádá (koncovka nesedí, celý text nie je karta)
    expect(rozpoznajPrikaz('pridaj laminát do pracovne', sk05()).druh).not.toBe('dlazdice')
  })

  it('„zapni podlahy“ v Skladaní 05: práca (karta) aj konfigurátor Podlaha – panel sa opýta', () => {
    expect(rozpoznajPrikaz('zapni podlahy', sk05())).toMatchObject({ druh: 'pracaCiKonfigurator', dlazdice: ['podlaha'], konfiguratory: ['podlaha'] })
  })
})

describe('podlaha – vykonanie pravidla a vety', () => {
  it('laminát do Obývačky a Spálne: nová karta s miestnosťami, jedna zmena volieb; veta slovami', () => {
    const r = pridajKartyZPrikazu(k(), prazdnyKonfig05(), [{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: ['m1', 'm3'], cast: 'laminát' }])
    expect(r.konfig.dlazdice.podlaha?.vyskyty.map((v) => [v.parametre.vyrobok, v.miestnosti])).toEqual([['laminat', ['m1', 'm3']]])
    expect(r.ukaz).toEqual({ dlazdica: 'podlaha', vyskyt: expect.any(String) })
    const v = vetyKariet(r, MIESTNOSTI, null)
    expect(v.hlavna).toBe('Pridané: Laminát HOME Classic – Obývačka, Spálňa.')
    expect(bezMedzier(v.dalsie.join(' '))).toBe('Predvolené voľby ostali: Rezerva na prerez – 5 % · rovné kladenie. Zmeníte ich v konfigurátore.')
  })

  it('karta, ktorá už je, dostane miestnosti (nie druhý laminát); miestnosť inej podlahy sa presunie a veta to povie', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m2', 'm7'])] })
    const r = pridajKartyZPrikazu(k(), c, [{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: ['m1', 'm2', 'm3'], cast: 'laminát' }])
    expect(r.konfig.dlazdice.podlaha?.vyskyty.map((v) => [v.id, v.miestnosti])).toEqual([
      ['p1', ['m1', 'm2', 'm3']],
      ['p2', ['m7']],
    ])
    expect(r.karty[0]).toMatchObject({ novy: false, pridane: ['m2', 'm3'], uz: ['m1'], presunute: [{ kod: 'm2', z: 'Vinyl SPC, klik' }] })
    const v = vetyKariet(r, MIESTNOSTI, null)
    expect(v.hlavna).toBe('Pridané: Laminát HOME Classic – Kuchyňa, Spálňa.')
    expect(v.dalsie).toEqual(['Kuchyňa: Vinyl SPC, klik\u00a0→ Laminát HOME Classic.'])
    // znova: nič nové – tie isté voľby, veta povie, čo karta už má
    const znova = pridajKartyZPrikazu(k(), r.konfig, [{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: ['m1', 'm3'], cast: 'laminát' }])
    expect(znova.konfig).toBe(r.konfig)
    expect(vetyKariet(znova, MIESTNOSTI, null).hlavna).toBe('Obývačka a Spálňa už majú Laminát HOME Classic.')
  })

  it('„do izieb“ (izba okrem mokrej a kuchyne), „celý byt okrem kúpeľne a WC“, „ako pokládka“ z 01; predvolená karta; návrh bez miestnosti', () => {
    const izby = pridajKartyZPrikazu(k(), prazdnyKonfig05(), [{ id: 'podlaha', volba: 'laminat', predvolena: true, miestnosti: { naraz: 'izby' }, cast: 'podlahu' }])
    expect(izby.konfig.dlazdice.podlaha?.vyskyty[0]?.miestnosti).toEqual(['m1', 'm3', 'm4'])
    const v = vetyKariet(izby, MIESTNOSTI, null)
    expect(v.hlavna).toBe('Pridané: Laminát HOME Classic – Obývačka, Spálňa, Detská izba.')
    expect(v.dalsie[0]).toBe('Laminát HOME Classic je predvolená voľba – inú vyberiete v konfigurátore.')
    const byt = pridajKartyZPrikazu(k(), prazdnyKonfig05(), [{ id: 'podlaha', volba: 'vinyl', predvolena: false, miestnosti: { naraz: 'byt' }, cast: 'vinyl' }])
    expect(byt.konfig.dlazdice.podlaha?.vyskyty[0]?.miestnosti).toEqual(['m1', 'm2', 'm3', 'm4', 'm7'])
    const pokladka = pridajKartyZPrikazu(k({ ine: ine01() }), prazdnyKonfig05(), [{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: { naraz: 'pokladka' }, cast: 'laminát' }])
    expect(pokladka.konfig.dlazdice.podlaha?.vyskyty[0]?.miestnosti).toEqual(POKLADKA_01)
    // bez 01: nič sa nepridá, veta návrhu z prepojenia
    const bez = pridajKartyZPrikazu(k(), prazdnyKonfig05(), [{ id: 'podlaha', volba: 'laminat', predvolena: false, miestnosti: { naraz: 'pokladka' }, cast: 'laminát' }])
    expect(bez.konfig.dlazdice).toEqual({})
    expect(vetyKariet(bez, MIESTNOSTI, vetaBezPrepojenia(DEF, 'podlaha')).hlavna).toBe('V Stavbe – práca sa podlaha nekladie.')
    // zákazka bez izieb: veta, nič sa nepridá
    const bezIzieb = pridajKartyZPrikazu(k({ miestnosti: M.filter((m) => m.znacky.includes('mokra')) }), prazdnyKonfig05(), [{ id: 'podlaha', volba: 'laminat', predvolena: true, miestnosti: { naraz: 'izby' }, cast: 'podlahu' }])
    expect(vetyKariet(bezIzieb, MIESTNOSTI, null).hlavna).toBe('Pri „Izby“ zákazka nemá žiadnu miestnosť.')
    expect(kodyNavrhuMiestnosti({ miestnosti: M, ine: ine01() }, DEF.kroky[0]!.dlazdice[0]!, { vyber: { druh: 'podlaPrepojenia' } })).toEqual(POKLADKA_01)
  })

  it('otázka bez miestnosti: čipy miestností (s inou podlahou „· vinyl“, bez tých, ktoré karta má) a návrhov „Naraz:“ – čip prejde pravidlom', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m2'])] })
    const kx = sk05(c)
    const volby = kx.dlazdice!.find((d) => d.id === 'podlaha')!.karty!.volby
    expect(volby.map((v) => [v.id, v.kody])).toEqual([
      ['laminat', ['m1']],
      ['vinyl', ['m2']],
      ['drevena', []],
    ])
    const q = otazkaKarty(
      'laminát',
      M.map((m) => ({ kod: m.kod, nazov: m.nazov, ina: m.kod === 'm2' ? 'vinyl' : null, uz: m.kod === 'm1' })),
      [
        { id: 'izby', text: 'Izby', pocet: 3 },
        { id: 'byt', text: 'Celý byt okrem kúpeľne a WC', pocet: 5 },
        { id: 'pokladka', text: 'Ako pokládka v Stavbe – práca', pocet: 0 },
      ],
    )
    expect(q.text).toBe('Kam mám pridať laminát?')
    expect(q.volby.map((x) => x.nazov)).toEqual(['Kuchyňa · vinyl', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba', 'Izby · 3', 'Celý byt okrem kúpeľne a WC · 5'])
    // každý čip zopakuje príkaz, ktorý pravidlom prejde ako tá istá karta
    for (const x of q.volby) {
      const ok = x.prikazy.map((p) => rozpoznajPrikaz(p, kx)).find((r) => r.druh === 'dlazdice' && r.karty?.length === 1 && r.karty[0]!.volba === 'laminat')
      expect(ok, x.nazov).toBeDefined()
    }
    expect(rozpoznajPrikaz('pridaj laminát pre celý byt okrem kúpeľne a WC', kx)).toMatchObject(karty([{ miestnosti: { naraz: 'byt' } }]))
  })

  it('príklad pod poľom „pridaj laminát do miestnosti <prvá bez podlahy>“ prejde pravidlom', () => {
    expect(prikladPrace(sk05().dlazdice!, sk05())).toBe('pridaj laminát do miestnosti Obývačka')
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm2'])] })
    expect(prikladPrace(sk05(c).dlazdice!, sk05(c))).toBe('pridaj laminát do miestnosti Spálňa')
    // bez miestností zákazky príklad s kartou nie je
    expect(prikladPrace(sk05(prazdnyKonfig05(), { miestnostiZakazky: [] }).dlazdice!, sk05(prazdnyKonfig05(), { miestnostiZakazky: [] }))).not.toMatch(/do miestnosti/)
  })
})
