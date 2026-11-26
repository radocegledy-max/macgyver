/**
 * Čisté pomocníky vecí 03 (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §3.1, §4.2): kľúče cien (`klucPrepisu`, `cenaSucasti`,
 * `cenaPodlaVolby`), texty kusov po miestnostiach, nový výskyt veci, výskyt štartu, rýchly štart, ktorý iba pridáva,
 * a stav iných konfigurátorov pre odporúčania (`zdrojeGenerovania` s kódmi, `modulyOdporucani`).
 */
import { describe, expect, it } from 'vitest'
import { definicia01, DEFINICIA_01_ID, idKatalogu01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia02, konfig01, prazdnyKonfig02, vstup02 } from '@/lib/testy/material'
import { definicia03, idKatalogu03, konfig03, prazdnyKonfig03, rozpocet03, vec } from '@/lib/testy/zdravotechnika'
import { cenaPodlaVolby, cenaSucasti, cenaVyskytu, klucPolozky, klucPrepisu } from './ceny'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { kdeVyskytu, textMiestnosti } from './nazov'
import { hodnotyVyskytu } from './podmienky'
import { modulyOdporucani, zdrojeGenerovania } from './praca'
import type { Dlazdica, KonfigModulu, RychlyStart, Sucast, VolbaCeny } from './typy'
import { jedenKus, konfigZRychlehoStartu, najdiDlazdicu, navrhMnozstva, novyVyskyt, pridajZoStartu, rozmiestnenieStartu, TEXT_MIESTA_VECI } from './volby'

const d3 = definicia03()
const M = miestnostiVzoru()
const dl3 = (id: string) => najdiDlazdicu(d3, id) as Dlazdica
const T = d3.texty

describe('kľúč prepisu ceny', () => {
  const U = '00000000-0000-4000-8000-0000000000aa'

  it('klucPrepisu: položka pri prepisPodlaPolozky, inak doterajší kľúč; vlastná voľba / dlaždica vždy svoj kľúč', () => {
    expect(klucPolozky(U)).toBe(`k-${U}`)
    expect(klucPrepisu({ prepisPodlaPolozky: true }, 'wc/rv', U)).toBe(`k-${U}`)
    expect(klucPrepisu({ prepisPodlaPolozky: true }, 'wc/rv', null)).toBe('wc/rv')
    expect(klucPrepisu({ prepisPodlaPolozky: true }, 'dlazba.format.x-1', U, true)).toBe('dlazba.format.x-1')
    expect(klucPrepisu({}, 'wc/rv', U)).toBe('wc/rv')
    expect(klucPrepisu({ prepisPodlaPolozky: false }, 'wc', U)).toBe('wc')
  })

  it('cenaPodlaVolby: dlaždica bez hlavného riadku a cena súčasti podľa cenového parametra', () => {
    const r = dl3('radiator')
    const teleso = r.sucasti.find((s) => s.id === 'teleso') as Sucast
    expect(cenaPodlaVolby(r, teleso)).toBe(true)
    expect(cenaPodlaVolby({ ...r, bezHlavnehoRiadku: false }, teleso)).toBe(false)
    expect(cenaPodlaVolby(r, r.sucasti[0]!)).toBe(false)
    // parameter typu info (nie cena) ani neznámy parameter nestačí
    expect(cenaPodlaVolby(r, { cena: { druh: 'podlaParametra', parameter: 'co', volby: {}, pravidlo: null, inak: null } })).toBe(false)
    expect(cenaPodlaVolby(r, { cena: { druh: 'podlaParametra', parameter: 'nie', volby: {}, pravidlo: null, inak: null } })).toBe(false)
  })

  it('cenaSucasti: položka, voľba (vlastná aj definície), súčasť – s prepisPodlaPolozky aj bez; 01 bez zmeny', () => {
    const r = dl3('radiator')
    const teleso = r.sucasti.find((s) => s.id === 'teleso') as Sucast
    const vlastny: VolbaCeny = { id: 'x-k', nazov: 'K', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const k = prazdnyKonfig03({ vlastneVolby: { 'radiator.typ': [vlastny] } })
    const h = (p: Record<string, string>) => hodnotyVyskytu(k, r, { parametre: p })
    const T21 = idKatalogu03('Teleso vykurovacie doskové typ 21 600x1600')
    expect(cenaSucasti(d3, r, teleso, h({}))).toEqual({ katalog: T21, kluc: `k-${T21}`, vlastna: false })
    expect(cenaSucasti({}, r, teleso, h({}))).toEqual({ katalog: T21, kluc: 'radiator.typ.d21', vlastna: false })
    expect(cenaSucasti(d3, r, teleso, h({ typ: 'x-k' }))).toEqual({ katalog: null, kluc: 'radiator.typ.x-k', vlastna: true })
    expect(cenaSucasti(d3, r, r.sucasti[1]!, h({}))).toEqual({ katalog: idKatalogu03('Montáž vykurovacieho telesa'), kluc: `k-${idKatalogu03('Montáž vykurovacieho telesa')}`, vlastna: false })
    expect(cenaSucasti({}, r, r.sucasti[1]!, h({}))).toMatchObject({ kluc: 'radiator/mont' })
    const d1 = definicia01()
    const obklad = najdiDlazdicu(d1, 'obklad') as Dlazdica
    const spar = obklad.sucasti.find((s) => s.id === 'spar') as Sucast
    expect(cenaSucasti(d1, obklad, spar, hodnotyVyskytu(prazdnyKonfig(), obklad, { parametre: {} })).kluc).toBe('obklad/spar')
  })

  it('cenaVyskytu s prepisPodlaPolozky: položka voľby a dlaždice pod `k-`, vlastná voľba a vlastná práca pod svojím kľúčom', () => {
    const d1 = definicia01()
    const dlazba = najdiDlazdicu(d1, 'dlazba') as Dlazdica
    const k = prazdnyKonfig()
    const h = hodnotyVyskytu(k, dlazba, { parametre: {} })
    expect(cenaVyskytu(dlazba, h, k).kluc).toBe('dlazba.format.f60x60')
    expect(cenaVyskytu(dlazba, h, k, false, true).kluc).toBe(`k-${idKatalogu01('Pokládka dlažby 60 x 60cm')}`)
    const zakryvanie = najdiDlazdicu(d1, 'zakryvanie') as Dlazdica
    expect(cenaVyskytu(zakryvanie, {}, k, false, true).kluc).toBe(`k-${idKatalogu01('Zakrývanie')}`)
    expect(cenaVyskytu(zakryvanie, {}, k, true, true).kluc).toBe('zakryvanie')
    const f90: VolbaCeny = { id: 'x-90', nazov: '90 × 90', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: { a: '90', b: '90' } }
    const kv: KonfigModulu = { ...k, vlastneVolby: { 'dlazba.format': [f90] } }
    expect(cenaVyskytu(dlazba, hodnotyVyskytu(kv, dlazba, { parametre: { format: 'x-90' } }), kv, false, true)).toMatchObject({ kluc: 'dlazba.format.x-90', katalog: idKatalogu01('Pokládka dlažby – formát do 90 cm') })
  })
})

describe('text kusov po miestnostiach', () => {
  it('„Kúpeľňa 2×, WC“, „Inde“, celý byt, viac ako 3 mená, bez kusov', () => {
    const t = (nazvy: string[], pocty: number[], inde = 0, pocetVsetkych = 7) => kdeVyskytu({ nazvy, pocetVsetkych, vlastne: false, pocty, inde }, T)
    expect(t(['Kúpeľňa', 'WC'], [2, 1])).toBe('Kúpeľňa 2×, WC')
    expect(t([], [], 1)).toBe('Inde')
    expect(t([], [], 3)).toBe('Inde 3×')
    expect(t(['WC'], [1], 2)).toBe('WC, Inde 2×')
    expect(t(['A', 'B'], [1, 1], 0, 2)).toBe('celý byt')
    expect(t(['A', 'B'], [1, 2], 0, 2)).toBe('A, B 2×')
    expect(t(['A', 'B'], [1, 1], 1, 2)).toBe('A, B, Inde')
    expect(t(['A'], [1], 0, 1)).toBe('A')
    expect(t(['A', 'B', 'C', 'D', 'E'], [1, 1, 1, 1, 1])).toBe('A, B a 3 ďalšie')
    expect(t([], [])).toBe('bez miestnosti')
    // bez `inde` v kontexte a bez textu „Inde“ v definícii
    expect(kdeVyskytu({ nazvy: ['A'], pocetVsetkych: 3, vlastne: false, pocty: [1] }, T)).toBe('A')
    expect(kdeVyskytu({ nazvy: [], pocetVsetkych: 3, vlastne: false, pocty: [], inde: 1 }, { ...T, inde: undefined })).toBe('Inde')
    // dnešný text miestností bez zmeny
    expect(textMiestnosti(['A', 'B', 'C', 'D'], 7, T)).toBe('A, B a 2 ďalšie')
  })
})

describe('nový výskyt veci a výskyt štartu', () => {
  it('prvý kus do miestnosti podľa značiek, ďalší výskyt do neobsadenej, bez miestnosti „Inde“', () => {
    const k = konfig03({ umyvadlo: [vec('u1', { m5: 1 })] })
    expect(novyVyskyt(d3, dl3('umyvadlo'), prazdnyKonfig03(), M, V, { id: 'a', prvy: true })).toEqual({
      id: 'a',
      parametre: { bat: 'stoj' },
      miestnosti: [],
      vlastne: null,
      kusy: null,
      rozmer: null,
      sucasti: {},
      rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' },
    })
    expect(novyVyskyt(d3, dl3('umyvadlo'), k, M, V, { id: 'b', prvy: false }).rozmiestnenie).toEqual({ miestnosti: { m6: '1' }, inde: '0' })
    expect(novyVyskyt(d3, dl3('umyvadlo'), k, [], V, { id: 'c', prvy: true }).rozmiestnenie).toEqual({ miestnosti: {}, inde: '1' })
    // vec, ktorá sa nikam nehodí (drez v byte bez kuchyne)
    expect(novyVyskyt(d3, dl3('drez'), prazdnyKonfig03(), M.filter((m) => m.kod !== 'm2'), V, { id: 'd', prvy: true }).rozmiestnenie).toEqual({ miestnosti: {}, inde: '1' })
    // iné zdroje rozmiestnenie nedostanú
    expect('rozmiestnenie' in novyVyskyt(d3, dl3('merace'), prazdnyKonfig03(), M, V, { id: 'e', prvy: true })).toBe(false)
    expect(jedenKus('m1')).toEqual({ miestnosti: { m1: '1' }, inde: '0' })
    expect(navrhMnozstva({ text: '', velicina: 'miestnostiSOknom', znacka: null }, M)).toBe(4)
  })

  it('rozmiestnenie štartu: predvolené miesto, n kusov, návrh, výber miestností (aj prázdny), návrh vo výbere', () => {
    const r = dl3('radiator')
    const pred = jedenKus('m1')
    const vs = (x: Partial<Parameters<typeof rozmiestnenieStartu>[1]>) => ({ miestnosti: null, mnozstvo: null, ...x })
    expect(rozmiestnenieStartu(r, vs({}), M, pred)).toEqual({ miestnosti: { m1: '1' }, inde: '0' })
    expect(rozmiestnenieStartu(r, vs({ mnozstvo: { druh: 'pevne', hodnota: '3' } }), M, pred)).toEqual({ miestnosti: { m1: '3' }, inde: '0' })
    expect(rozmiestnenieStartu(r, vs({ mnozstvo: { druh: 'pevne', hodnota: '0' } }), M, jedenKus(null))).toEqual({ miestnosti: {}, inde: '1' })
    expect(rozmiestnenieStartu(r, vs({ mnozstvo: { druh: 'pevne', hodnota: '2' } }), M, jedenKus(null))).toEqual({ miestnosti: {}, inde: '2' })
    expect(rozmiestnenieStartu(r, vs({ mnozstvo: { druh: 'navrh' } }), M, pred)).toEqual({ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' })
    expect(rozmiestnenieStartu(r, vs({ mnozstvo: { druh: 'navrh' } }), M.map((m) => ({ ...m, okna: 0 })), pred)).toBeNull()
    expect(rozmiestnenieStartu({ navrhMnozstva: null }, vs({ mnozstvo: { druh: 'navrh' } }), M, pred)).toBeNull()
    expect(rozmiestnenieStartu(r, vs({ miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, mnozstvo: { druh: 'pevne', hodnota: '2' } }), M, pred)).toEqual({ miestnosti: { m5: '2', m6: '2' }, inde: '0' })
    expect(rozmiestnenieStartu(r, vs({ miestnosti: { druh: 'soZnackou', znacky: ['mokra'] } }), M, pred)).toEqual({ miestnosti: { m5: '1', m6: '1' }, inde: '0' })
    expect(rozmiestnenieStartu(r, vs({ miestnosti: { druh: 'soZnackou', znacky: ['garaz'] } }), M, pred)).toBeNull()
    expect(rozmiestnenieStartu(r, vs({ miestnosti: { druh: 'soZnackou', znacky: ['kuchyna', 'mokra'] }, mnozstvo: { druh: 'navrh' } }), M, pred)).toEqual({ miestnosti: { m2: '1' }, inde: '0' })
  })

  it('rýchly štart s vecami: výskyt so značkami miestností, bez miestnosti s oknom sa radiátor nevloží; dva výskyty jednej veci', () => {
    const start: RychlyStart = {
      id: 's',
      nazov: 'S',
      ikona: 'x',
      vyskyty: [
        { dlazdica: 'umyvadlo', miestnosti: null, parametre: {}, mnozstvo: null },
        { dlazdica: 'umyvadlo', miestnosti: null, parametre: { bat: 'podom' }, mnozstvo: null },
        { dlazdica: 'radiator', miestnosti: null, parametre: { co: 'zlozit' }, mnozstvo: { druh: 'navrh' } },
        { dlazdica: 'wc', miestnosti: { druh: 'prvaSoZnackou', znacka: 'mokra' }, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '2' } },
      ],
    }
    const k = konfigZRychlehoStartu(d3, start, prazdnyKonfig03(), M, V, idVyskytov())
    expect(k.dlazdice.umyvadlo!.vyskyty.map((v) => [v.parametre.bat, v.rozmiestnenie])).toEqual([
      ['stoj', { miestnosti: { m5: '1' }, inde: '0' }],
      ['podom', { miestnosti: { m6: '1' }, inde: '0' }],
    ])
    expect(k.dlazdice.radiator!.vyskyty[0]).toMatchObject({ parametre: { co: 'zlozit' }, miestnosti: [], kusy: null, rozmiestnenie: { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' } })
    expect(k.dlazdice.wc!.vyskyty[0]).toMatchObject({ miestnosti: [], kusy: null, rozmiestnenie: { miestnosti: { m5: '2' }, inde: '0' } })
    const bezOkien = konfigZRychlehoStartu(d3, start, prazdnyKonfig03(), M.map((m) => ({ ...m, okna: 0 })), V, idVyskytov())
    expect(Object.keys(bezOkien.dlazdice)).toEqual(['umyvadlo', 'wc'])
  })
})

describe('rýchly štart, ktorý iba pridáva (pridajZoStartu)', () => {
  const start = (vyskyty: RychlyStart['vyskyty'], x: Partial<RychlyStart> = {}): RychlyStart => ({ id: 's', nazov: 'S', ikona: 'x', vyskyty, ...x })
  const vs = (dlazdica: string) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null })

  it('zapnuté dlaždice ostávajú (preskočené), vypnutá so zapamätaným výskytom dostane výskyt štartu, neznáma sa vynechá', () => {
    const wc = vec('w0', { m6: 3 })
    const k = konfig03({ wc: [wc] }, {})
    const sVypnutou: KonfigModulu = { ...k, dlazdice: { ...k.dlazdice, sprcha: { zapnuta: false, vyskyty: [vec('s0', { m5: 9 })] }, umyvacka: { zapnuta: false, vyskyty: [vec('u0', { m2: 1 })] } } }
    const v = pridajZoStartu(d3, start([vs('wc'), vs('sprcha'), vs('nie'), vs('drez')]), sVypnutou, M, V, idVyskytov('n'))
    expect(v.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['wc', 'zapnuta']])
    expect(v.pridane).toEqual([
      { dlazdica: 'sprcha', vyskyty: 1 },
      { dlazdica: 'drez', vyskyty: 1 },
    ])
    expect(v.konfig.dlazdice.wc!.vyskyty).toEqual([wc])
    expect(v.konfig.dlazdice.sprcha!.vyskyty.map((x) => x.rozmiestnenie)).toEqual([{ miestnosti: { m5: '1' }, inde: '0' }])
    // vypnutá dlaždica mimo štartu si pamätá výskyty
    expect(v.konfig.dlazdice.umyvacka).toEqual(sVypnutou.dlazdice.umyvacka)
  })

  it('vec bez miesta: dôvod `bezMiesta` s miestom (okno, dvere, vhodná) raz za vec; skrytá a umiestnená vec nie', () => {
    const miesta = (p: ReturnType<typeof pridajZoStartu>) => p.preskocene.map((x) => [x.dlazdica.id, x.dovod, x.dovod === 'bezMiesta' ? x.miesto : null])
    // Kompletná v zákazke bez miestností: radiátor podľa návrhu sa nevloží, ostatné veci idú pod „Inde“
    const bez = pridajZoStartu(d3, d3.rychleStarty[0]!, prazdnyKonfig03(), [], V, idVyskytov())
    expect(miesta(bez)).toEqual([['radiator', 'bezMiesta', 'sOknom']])
    expect(bez.pridane.map((x) => x.dlazdica)).not.toContain('radiator')
    // iba radiátory: nič nepridá, voľby sú tie isté
    const k = prazdnyKonfig03()
    const iba = pridajZoStartu(d3, d3.rychleStarty[2]!, k, [], V, idVyskytov())
    expect(iba.konfig).toBe(k)
    expect([iba.pridane, miesta(iba)]).toEqual([[], [['radiator', 'bezMiesta', 'sOknom']]])
    expect(TEXT_MIESTA_VECI.sOknom).toBe('miestnosť s oknom')
    // návrh podľa dverí, podľa značky, bez návrhu; vybrané miestnosti, ktoré zákazka nemá; dva výskyty jednej veci = raz
    const sRadiatorom = (zmena: Partial<Dlazdica>) => ({ ...d3, kroky: d3.kroky.map((kr) => ({ ...kr, dlazdice: kr.dlazdice.map((x) => (x.id === 'radiator' ? { ...x, ...zmena } : x)) })) })
    const navrh = { ...vs('radiator'), mnozstvo: { druh: 'navrh' as const } }
    const bezDveri = M.map((m) => ({ ...m, dvere: 0 }))
    expect(miesta(pridajZoStartu(sRadiatorom({ navrhMnozstva: { text: 'Pri dverách', velicina: 'dvere', znacka: null } }), start([navrh, navrh]), k, bezDveri, V, idVyskytov()))).toEqual([['radiator', 'bezMiesta', 'sDverami']])
    expect(miesta(pridajZoStartu(sRadiatorom({ navrhMnozstva: { text: 'Do garáže', velicina: 'miestnostiSoZnackou', znacka: 'garaz' } }), start([navrh]), k, M, V, idVyskytov()))).toEqual([['radiator', 'bezMiesta', 'vhodna']])
    expect(miesta(pridajZoStartu(sRadiatorom({ navrhMnozstva: null }), start([navrh]), k, M, V, idVyskytov()))).toEqual([['radiator', 'bezMiesta', 'vhodna']])
    expect(miesta(pridajZoStartu(d3, start([{ ...vs('wc'), miestnosti: { druh: 'soZnackou', znacky: ['garaz'] } }]), k, M, V, idVyskytov()))).toEqual([['wc', 'bezMiesta', 'vhodna']])
    // okná (počet okien) = miestnosť s oknom; skrytá vec sa nehlási (štart ju neponúka)
    expect(miesta(pridajZoStartu(sRadiatorom({ navrhMnozstva: { text: 'Pod okná', velicina: 'okna', znacka: null } }), start([navrh]), k, [], V, idVyskytov()))).toEqual([['radiator', 'bezMiesta', 'sOknom']])
    expect(miesta(pridajZoStartu(sRadiatorom({ skryta: true }), start([navrh, vs('wc')]), k, [], V, idVyskytov()))).toEqual([])
  })

  it('nič nové = tie isté voľby; materiál: bez práce sa nepridá, „ku všetkým prácam“ nepridá skupinu, ktorú zákazka má', () => {
    const k = konfig03({ wc: [vec('w0', { m6: 1 })] })
    expect(pridajZoStartu(d3, start([vs('wc')]), k, M, V, idVyskytov()).konfig).toBe(k)
    expect(pridajZoStartu(d3, start([]), k, M, V, idVyskytov())).toEqual({ konfig: k, pridane: [], preskocene: [] })
    const d2 = definicia02()
    const k01 = konfig01({ omietka: [{ ...vec('o1', {}), rozmiestnenie: undefined, miestnosti: ['m1'] }] })
    const zdroje = vstup02(prazdnyKonfig02(), k01).zdroje
    const p = pridajZoStartu(d2, start([vs('matPriecky'), vs('matOmietka')]), prazdnyKonfig02(), M, V, idVyskytov('m'), zdroje)
    expect(p.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['matPriecky', 'bezPrace']])
    expect(p.pridane.map((x) => x.dlazdica)).toEqual(['matOmietka'])
    const vsetky = start([], { vsetkyZPrace: { znacka: null } })
    const uzMa = pridajZoStartu(d2, vsetky, p.konfig, M, V, idVyskytov('n'), zdroje)
    expect(uzMa.konfig).toBe(p.konfig)
    expect(uzMa.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['matOmietka', 'zapnuta']])
    // bez zdrojov sa „ku všetkým prácam“ nerozvinie
    expect(pridajZoStartu(d2, vsetky, prazdnyKonfig02(), M, V, idVyskytov()).pridane).toEqual([])
  })
})

describe('stav iných konfigurátorov pre odporúčania', () => {
  it('modulyOdporucani: kódy z `zKonfiguratora` bez duplicít; zdrojeGenerovania s kódmi', () => {
    expect(modulyOdporucani(d3)).toEqual(['stavba-praca'])
    expect(modulyOdporucani(definicia01())).toEqual([])
    const dvakrat = { ...d3, kroky: [...d3.kroky, d3.kroky[3]!] }
    expect(modulyOdporucani(dvakrat)).toEqual(['stavba-praca'])
    const r = rozpocet03(konfig03({}))
    const k01 = prazdnyKonfig()
    const s01 = { ...r, moduly: [...r.moduly, { ...r.moduly[0]!, kod: 'stavba-praca', konfig: k01 }] }
    expect(zdrojeGenerovania(s01, { [DEFINICIA_01_ID]: definicia01() }, d3, modulyOdporucani(d3))).toEqual({ 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: k01 } })
    expect(zdrojeGenerovania(s01, {}, d3)).toEqual({})
  })
})
