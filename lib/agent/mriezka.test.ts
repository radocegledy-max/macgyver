/**
 * Agent bez AI pri mriežke miestností konfigurátora 04 Elektroinštalácia (kolo k15 B3,
 * docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1, §10.1 bod 7): „vyplň zvyčajné počty“ (a varianty, „do <miestnosť>“),
 * „pridaj 6 zásuviek do obývačky“ (pridanie aj do prázdneho stĺpca), zhoda „zásuviek“ ~ Zásuvky oproti „TV zásuvka“,
 * „pridaj 4 zásuvky“ bez miestnosti = otázka čipmi miestností + „Inde“ (čip prejde pravidlom), „pridaj rozvádzač“,
 * príklad pod poľom. Správanie 01 – 03 overujú `prikaz.test.ts` a `veci.test.ts` bez zmeny.
 */
import { describe, expect, it } from 'vitest'

import { prikladPrace } from '@/components/agent/pohlad'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu, pridajZPrikazu, vyplnZvycajneZPrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia04, konfig04, miestnostiSablony04, miestnostiStarsie04, prazdnyKonfig04, vec04 } from '@/lib/testy/elektroinstalacia'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'
import { otazkaMiesta, vetyVeci, vetyZvycajnych } from './texty'

const DEF = definicia04()
const M = miestnostiSablony04()
const MIESTNOSTI = M.map((m) => ({ kod: m.kod, nazov: m.nazov }))
const bezMedzier = (s: string) => s.replace(/[  ]/g, ' ')

/** Kontext panela v Skladaní 04 (dlaždice z obrazovky – `dlazdicePrikazu` nad voľbami a miestnosťami zákazky). */
function sk04(konfig: KonfigModulu = prazdnyKonfig04(), zmena: Partial<KontextPrikazu> = {}): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: [{ kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', zapnuty: true }],
    miestnosti: ['Obývačka', 'Kuchyňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'elektroinstalacia' }),
    dlazdice: dlazdicePrikazu(DEF, konfig, null, M),
    miestnostiZakazky: MIESTNOSTI,
    ...zmena,
  }
}

const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const veci = (kusy: unknown[], x: object = {}) => ({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [], kusy, ...x })

describe('„vyplň zvyčajné počty“ – rozpoznanie', () => {
  it('varianty slovies a tvarov, voliteľne „do / v / vo <miestnosť>“ (aj viac miestností a „do miestnosti …“)', () => {
    const vsetky = { druh: 'zvycajne', miestnosti: null, nenajdene: null }
    for (const t of ['vyplň zvyčajné počty', 'Vyplniť zvyčajné počty.', 'navrhni zvyčajné počty', 'daj mi obvyklé počty', 'daj zvyčajné počty', 'vyplňte zvyčajné počty', 'vyplň zvyčajnými počtami', 'vyplň zvyčajné počty do všetkých miestností']) {
      expect(rozpoznajPrikaz(t, sk04()), t).toEqual(vsetky)
    }
    expect(rozpoznajPrikaz('vyplň zvyčajné počty do kuchyne', sk04())).toEqual({ druh: 'zvycajne', miestnosti: ['m2'], nenajdene: null })
    expect(rozpoznajPrikaz('vyplň zvyčajné počty v obývačke a spálni', sk04())).toEqual({ druh: 'zvycajne', miestnosti: ['m1', 'm3'], nenajdene: null })
    expect(rozpoznajPrikaz('vyplň zvyčajné počty vo WC', sk04())).toEqual({ druh: 'zvycajne', miestnosti: ['m6'], nenajdene: null })
    expect(rozpoznajPrikaz('vyplň zvyčajné počty do miestnosti Detská izba', sk04())).toEqual({ druh: 'zvycajne', miestnosti: ['m4'], nenajdene: null })
    // miestnosť, ktorú zákazka nemá: nič sa nehádá – veta, čo zákazka má
    expect(rozpoznajPrikaz('vyplň zvyčajné počty do pracovne', sk04())).toEqual({ druh: 'zvycajne', miestnosti: null, nenajdene: 'pracovne' })
  })

  it('iba v Skladaní definície so zvyčajnými počtami: inde (01, 03, iná obrazovka, mimo zákazky) príkaz pravidlo nemá', () => {
    expect(rozpoznajPrikaz('vyplň zvyčajné počty', sk04(prazdnyKonfig04(), { obrazovka: 'vymery' })).druh).toBe('nic')
    expect(rozpoznajPrikaz('vyplň zvyčajné počty', sk04(prazdnyKonfig04(), { vZakazke: false })).druh).toBe('nic')
    expect(rozpoznajPrikaz('vyplň zvyčajné počty', sk04(prazdnyKonfig04(), { dlazdice: [{ id: 'wc', nazov: 'WC závesné', krok: 'Kúpeľňa a WC', zapnuta: false, vec: { navrh: null } }] })).druh).toBe('nic')
  })
})

describe('„vyplň zvyčajné počty“ – vykonanie a veta', () => {
  it('prázdna mriežka nad šablónou: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky – jedna zmena volieb', () => {
    const r = vyplnZvycajneZPrikazu(k(), prazdnyKonfig04(), null)
    expect(r.pridane.map((p) => [p.dlazdica, p.kusy])).toEqual([
      ['zasuvky', '25'],
      ['vypinace', '12'],
      ['svetla', '16'],
      ['internet', '3'],
    ])
    expect(r.miestnosti).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    expect(r.ukaz).toEqual({ dlazdica: 'zasuvky', vyskyt: expect.any(String) })
    expect(r.konfig.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '6', m2: '7', m3: '4', m4: '4', m5: '2', m7: '2' }, inde: '0' })
    expect(bezMedzier(vetyZvycajnych(r, { miestnosti: null, nenajdene: null }, MIESTNOSTI).hlavna)).toBe('Vyplnené zvyčajné počty: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.')
    // znova: všetko už niečo má – tie isté voľby, veta bez zmeny
    const znova = vyplnZvycajneZPrikazu(k(), r.konfig, null)
    expect(znova.konfig).toBe(r.konfig)
    expect(vetyZvycajnych(znova, { miestnosti: null, nenajdene: null }, MIESTNOSTI).hlavna).toBe('Všetky miestnosti už niečo majú.')
  })

  it('čiastočne vyplnená: iba prázdne miestnosti (do prázdneho stĺpca), ostatné ostali; menovaná plná miestnosť sa nemení', () => {
    // Kuchyňa má 9 zásuviek (ručne), vypínače majú prázdny stĺpec
    const c = konfig04({ zasuvky: [vec04('z', { m2: 9 })], vypinace: [vec04('p', {})] })
    const r = vyplnZvycajneZPrikazu(k(), c, null)
    expect(r.konfig.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '6', m2: '9', m3: '4', m4: '4', m5: '2', m7: '2' }, inde: '0' })
    expect(r.konfig.dlazdice.vypinace?.vyskyty.map((v) => v.id)).toEqual(['p'])
    const v = vetyZvycajnych(r, { miestnosti: null, nenajdene: null }, MIESTNOSTI)
    expect(bezMedzier(v.hlavna)).toBe('Vyplnené zvyčajné počty: 18 zásuviek, 10 vypínačov, 13 svetiel a 3 internetové zásuvky.')
    expect(v.dalsie).toEqual(['Kuchyňa ostala, ako bola.'])
    // menované: Kuchyňa (plná) nie, Spálňa áno
    const m = vyplnZvycajneZPrikazu(k(), c, ['m2', 'm3'])
    expect(m.miestnosti).toEqual(['m3'])
    expect(m.plne).toEqual(['m2'])
    const vm = vetyZvycajnych(m, { miestnosti: ['m2', 'm3'], nenajdene: null }, MIESTNOSTI)
    expect(bezMedzier(vm.hlavna)).toBe('Vyplnené zvyčajné počty – Spálňa: 4 zásuvky, 2 vypínače, 2 svetlá a 1 internetová zásuvka.')
    expect(vm.dalsie).toEqual(['Kuchyňa už niečo má – zvyčajné počty dávam iba do prázdnych miestností, počty zmeníte v mriežke.'])
    // iba plná menovaná: nič sa nezmení, veta povie prečo
    const plna = vyplnZvycajneZPrikazu(k(), c, ['m2'])
    expect(plna.konfig).toBe(c)
    expect(vetyZvycajnych(plna, { miestnosti: ['m2'], nenajdene: null }, MIESTNOSTI).hlavna).toBe('Kuchyňa už niečo má – zvyčajné počty dávam iba do prázdnych miestností, počty zmeníte v mriežke.')
  })

  it('staršia zákazka (Chodba bez „chodba“, WC bez „wc“): Chodba „inak“ 1 / 1 / 1 / 0, WC cez „mokra“ 0 / 1 / 1 / 0', () => {
    const r = vyplnZvycajneZPrikazu(k({ miestnosti: miestnostiStarsie04() }), prazdnyKonfig04(), ['m6', 'm7'])
    expect(r.pridane.map((p) => [p.dlazdica, p.kusy])).toEqual([
      ['zasuvky', '1'],
      ['vypinace', '2'],
      ['svetla', '2'],
    ])
  })

  it('miestnosť, ktorú zákazka nemá, a zákazka bez miestností: veta bez zmeny', () => {
    expect(vetyZvycajnych(null, { miestnosti: null, nenajdene: 'pracovne' }, MIESTNOSTI).hlavna).toBe(
      'Miestnosť „pracovne“ v zákazke nie je. Miestnosti zákazky: Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC a Chodba.',
    )
    expect(vetyZvycajnych(null, { miestnosti: null, nenajdene: null }, []).hlavna).toMatch(/^Zákazka zatiaľ nemá miestnosti/)
    expect(vyplnZvycajneZPrikazu(k({ miestnosti: [] }), prazdnyKonfig04(), null).pridane).toEqual([])
  })
})

describe('„pridaj <vec>“ v mriežke (mechanizmus k14)', () => {
  it('„pridaj 6 zásuviek do obývačky“, „pridaj 3 svetlá do kuchyne“: počet a miestnosť zákazky', () => {
    expect(rozpoznajPrikaz('pridaj 6 zásuviek do obývačky', sk04())).toEqual(veci([{ id: 'zasuvky', pocet: 6, miestnosti: ['m1'] }]))
    expect(rozpoznajPrikaz('pridaj 3 svetlá do kuchyne', sk04())).toEqual(veci([{ id: 'svetla', pocet: 3, miestnosti: ['m2'] }]))
    expect(rozpoznajPrikaz('pridaj 2 vypínače do spálne a detskej izby', sk04())).toEqual(veci([{ id: 'vypinace', pocet: 2, miestnosti: ['m3', 'm4'] }]))
    // tvar veci z definície: „internetové zásuvky“ = Internet
    expect(rozpoznajPrikaz('pridaj 2 internetové zásuvky do obývačky', sk04())).toEqual(veci([{ id: 'internet', pocet: 2, miestnosti: ['m1'] }]))
  })

  it('zhoda „zásuviek“ ~ Zásuvky oproti „TV zásuvka“: silnejšia zhoda (prvé slovo, tvar) – nič sa nehádá, pri rovnosti čipy', () => {
    for (const t of ['pridaj 6 zásuviek do obývačky', 'pridaj zásuvku do kuchyne', 'pridaj zásuvky do kuchyne']) expect(rozpoznajPrikaz(t, sk04()), t).toMatchObject({ kusy: [{ id: 'zasuvky' }] })
    // TV zásuvka má predvolené miesto (obývačka) – ide ako dnes
    expect(rozpoznajPrikaz('pridaj tv zásuvku', sk04())).toEqual(veci([{ id: 'tv', pocet: null, miestnosti: null }]))
    // rovnako silná zhoda na dve veci = čipy (nič sa nehádá)
    const dve = [
      { id: 'a', nazov: 'Zásuvka kuchynská', krok: 'Miestnosti', zapnuta: false, vec: { navrh: null } },
      { id: 'b', nazov: 'Zásuvka kúpeľňová', krok: 'Miestnosti', zapnuta: false, vec: { navrh: null } },
    ]
    expect(rozpoznajPrikaz('pridaj zásuvku', sk04(prazdnyKonfig04(), { dlazdice: dve }))).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [{ cast: 'zásuvku', ids: ['a', 'b'] }] })
  })

  it('kusy do prázdneho stĺpca mriežky (výskyt bez kusov) a do existujúceho stĺpca; veta ako k14', () => {
    const prazdny = konfig04({ zasuvky: [vec04('z', {})] })
    const r = pridajZPrikazu(k(), prazdny, { zapnut: [], kusy: [{ id: 'zasuvky', pocet: 6, miestnosti: ['m1'] }] })
    expect(r.konfig.dlazdice.zasuvky?.vyskyty).toEqual([expect.objectContaining({ id: 'z', rozmiestnenie: { miestnosti: { m1: '6' }, inde: '0' } })])
    expect(bezMedzier(vetyVeci(r, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, prazdny, null, M), MIESTNOSTI, 'Inde').hlavna)).toBe('Pridané: Zásuvky – Obývačka 6× (spolu 6 ks).')
    // stĺpec so 6 v obývačke: „pridaj“ pripočíta (pravidlo bez AI pridáva – cieľový počet má iba AI)
    const znova = pridajZPrikazu(k(), r.konfig, { zapnut: [], kusy: [{ id: 'zasuvky', pocet: 2, miestnosti: ['m1'] }] })
    expect(znova.konfig.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '8' }, inde: '0' })
    // vec ešte nie je: nový stĺpec s predvolenými voľbami (veta ich povie)
    const novy = pridajZPrikazu(k(), prazdnyKonfig04(), { zapnut: [], kusy: [{ id: 'svetla', pocet: 3, miestnosti: ['m2'] }] })
    expect(novy.konfig.dlazdice.svetla?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m2: '3' }, inde: '0' })
    expect(novy.ponechane).toEqual(['Svietidlo – stropné'])
  })

  it('„pridaj rozvádzač“ zapne dlaždicu ako klik; „pridaj dosku“ ide na predvolené miesto (kuchyňa)', () => {
    expect(rozpoznajPrikaz('pridaj rozvádzač', sk04())).toEqual({ druh: 'dlazdice', zapnut: ['rozvadzac'], uzZapnute: [], nenajdene: [], nejasne: [] })
    expect(rozpoznajPrikaz('pridaj indukčnú varnú dosku', sk04())).toEqual(veci([{ id: 'doska', pocet: null, miestnosti: null }]))
    const r = pridajZPrikazu(k(), prazdnyKonfig04(), { zapnut: [], kusy: [{ id: 'doska', pocet: null, miestnosti: null }] })
    expect(r.konfig.dlazdice.doska?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m2: '1' }, inde: '0' })
  })
})

describe('„pridaj 4 zásuvky“ bez miestnosti – otázka čipmi (§10.1 bod 7)', () => {
  it('vec bez predvoleného miesta: nič sa nehádá – rozpoznanie vráti bezMiesta (nie kusy)', () => {
    expect(rozpoznajPrikaz('pridaj 4 zásuvky', sk04())).toEqual({ druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [], bezMiesta: [{ id: 'zasuvky', pocet: 4, cast: '4 zásuvky' }] })
    expect(rozpoznajPrikaz('pridaj zásuvku', sk04())).toMatchObject({ bezMiesta: [{ id: 'zasuvky', pocet: null, cast: 'zásuvku' }] })
    // s ďalšou časťou: tá sa vykoná, pri zásuvkách veta
    expect(rozpoznajPrikaz('pridaj 4 zásuvky a dosku', sk04())).toMatchObject({ kusy: [{ id: 'doska', pocet: null, miestnosti: null }], bezMiesta: [{ id: 'zasuvky', pocet: 4, cast: '4 zásuvky' }] })
    // zákazka bez miestností: nie je sa čo pýtať – kusy pod „Inde“ ako k14
    expect(rozpoznajPrikaz('pridaj 4 zásuvky', sk04(prazdnyKonfig04(), { miestnostiZakazky: [] }))).toEqual(veci([{ id: 'zasuvky', pocet: 4, miestnosti: null }]))
  })

  it('čipy miestností zákazky + „Inde“: každý zopakuje príkaz s miestnosťou a pravidlom prejde do tej miestnosti', () => {
    const q = otazkaMiesta('4 zásuvky', '4 zásuvky', MIESTNOSTI, 'Inde')
    expect(q.text).toBe('Kam mám pridať 4 zásuvky?')
    expect(q.volby.map((v) => v.nazov)).toEqual(['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba', 'Inde'])
    expect(q.volby[1]?.prikaz).toBe('pridaj 4 zásuvky do miestnosti Kuchyňa')
    for (const v of q.volby) {
      expect(rozpoznajPrikaz(v.prikaz, sk04()), v.prikaz).toEqual(veci([{ id: 'zasuvky', pocet: 4, miestnosti: v.kluc === 'inde' ? 'inde' : [v.kluc] }]))
    }
    // „Inde“: kusy pod „Inde“ prvého stĺpca (vec bez výskytu dostane nový)
    const c = konfig04({ zasuvky: [vec04('z', { m1: 6 }, 1)] })
    expect(pridajZPrikazu(k(), c, { zapnut: [], kusy: [{ id: 'zasuvky', pocet: 4, miestnosti: 'inde' }] }).konfig.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '6' }, inde: '5' })
    const novy = pridajZPrikazu(k(), prazdnyKonfig04(), { zapnut: [], kusy: [{ id: 'zasuvky', pocet: 4, miestnosti: 'inde' }] })
    expect(novy.konfig.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: {}, inde: '4' })
    expect(bezMedzier(vetyVeci(novy, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, prazdnyKonfig04(), null, M), MIESTNOSTI, 'Inde').hlavna)).toBe('Pridané: Zásuvky – Inde 4×.')
  })

  it('veta pri veci bez miesta medzi inými časťami', () => {
    const v = vetyVeci({ zapnute: [], kusy: [], veci: [], nerozdelene: [], chyby: [], ponechane: [] }, { uzZapnute: [], nenajdene: [], nejasne: [], bezMiesta: [{ cast: '4 zásuvky' }] }, [], MIESTNOSTI, 'Inde')
    expect(v.hlavna).toBe('Pri „4 zásuvky“ napíšte, kam ich dať – napríklad „pridaj 4 zásuvky do miestnosti Obývačka“.')
    expect(rozpoznajPrikaz('pridaj 4 zásuvky do miestnosti Obývačka', sk04())).toEqual(veci([{ id: 'zasuvky', pocet: 4, miestnosti: ['m1'] }]))
  })
})

describe('príklad pod poľom pri mriežke', () => {
  it('prázdne miestnosti → „vyplň zvyčajné počty“; všetko vyplnené → „pridaj 2 zásuvky do miestnosti Obývačka“; bez miestností → „pridaj zásuvky“', () => {
    const prazdna = sk04()
    expect(prikladPrace(prazdna.dlazdice ?? [], prazdna)).toBe('vyplň zvyčajné počty')
    const plny = vyplnZvycajneZPrikazu(k(), prazdnyKonfig04(), null).konfig
    const vyplnena = sk04(plny)
    expect(prikladPrace(vyplnena.dlazdice ?? [], vyplnena)).toBe('pridaj 2 zásuvky do miestnosti Obývačka')
    expect(rozpoznajPrikaz('pridaj 2 zásuvky do miestnosti Obývačka', vyplnena)).toEqual(veci([{ id: 'zasuvky', pocet: 2, miestnosti: ['m1'] }]))
    // iba WC je prázdne (zvyčajne 0 zásuviek, ale 1 vypínač a 1 svetlo) – „vyplň“ ešte niečo pridá
    const bezWc = vyplnZvycajneZPrikazu(k(), prazdnyKonfig04(), ['m1', 'm2', 'm3', 'm4', 'm5', 'm7']).konfig
    expect(prikladPrace(sk04(bezWc).dlazdice ?? [], sk04(bezWc))).toBe('vyplň zvyčajné počty')
    // zákazka bez miestností: zvyčajné počty nemajú kam – vec bez počtu (kus pod „Inde“)
    const bez = sk04(prazdnyKonfig04(), { miestnostiZakazky: [], dlazdice: dlazdicePrikazu(DEF, prazdnyKonfig04(), null, []) })
    expect(prikladPrace(bez.dlazdice ?? [], bez)).toBe('pridaj zásuvky')
    expect(rozpoznajPrikaz('pridaj zásuvky', bez)).toEqual(veci([{ id: 'zasuvky', pocet: null, miestnosti: null }]))
  })

  it('dlaždice príkazu pri 04: vec bez miesta, tvary a zvyčajné počty (koľko by vyplnenie pridalo); 03 bez zmeny', () => {
    const d = dlazdicePrikazu(DEF, konfig04({ zasuvky: [vec04('z', { m2: 9 })] }), null, M)
    expect(d.find((x) => x.id === 'zasuvky')).toEqual({ id: 'zasuvky', nazov: 'Zásuvky', krok: 'Miestnosti', zapnuta: true, vec: { navrh: null, bezMiesta: true, tvary: ['zásuvka', 'zásuvky', 'zásuviek'], zvycajne: { vyplni: 18 } } })
    expect(d.find((x) => x.id === 'doska')).toEqual({ id: 'doska', nazov: 'Indukčná varná doska (400 V)', krok: 'Spotrebiče', zapnuta: false, vec: { navrh: null } })
    expect(d.find((x) => x.id === 'rozvadzac')).toEqual({ id: 'rozvadzac', nazov: 'Nový rozvádzač', krok: 'Rozvádzač a prívod', zapnuta: false })
  })
})
