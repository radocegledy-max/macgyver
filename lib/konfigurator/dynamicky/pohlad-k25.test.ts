/**
 * Pohľad kola k25 (docs/KOLO-K25.md R2 – R7, vety z ukážky „Materiál zo spotreby“): výpočet slovami poteru s hrúbkou
 * a „vychádza X € na m²“, raster SDK stropu po miestnostiach a profily v bm, číslo mimo rozsahu (pole, materiál,
 * Kontrola), cena z cenníka dodávateľa po „Zobraziť náklad a zisk“, pole W na m³ a veta radiátora podľa výkonu.
 */
import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '@/lib/kalkulacia'
import { NB } from '@/lib/kalkulacia/format'
import { generujModul, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, PrispevokSpotreby, RozpisRastra, Vyskyt, VypocetSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import {
  DEFINICIA_K25_01_ID,
  DEFINICIA_K25_02_ID,
  DEFINICIA_K25_03_ID,
  definiciaK25Kurenie,
  definiciaK25Material,
  definiciaK25Prace,
  konfigK25,
  obyvackaK25,
  snimkaK25,
  vstupK25Material,
  vyskytK25,
  zdrojK25,
} from '@/lib/testy/jadro-k25'
import { nastavVykonNaM3 } from './akcie'
import { cenaPohladu, skupinaPohladu, textCenyZCennika, textVypoctu, vetaPodlaPlochy, vychadzaSkupiny, vykonKroku, type CastTextu, type ZakladPohladu } from './pohlad'
import { textRozsahu, vetaMimoRozsahu, vetaMimoVMateriali } from './rozsah'
import { suvislostiModulu, suvislostiRozsahu } from './suvislosti'

const s = (x: string) => x.replaceAll(NB, ' ')
const text = (casti: readonly CastTextu[]) => s(casti.map((c) => (c.tucne ? `**${c.text}**` : c.text)).join(''))
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica
const obyv = (id: string, parametre: Record<string, string> = {}, x: Partial<Vyskyt> = {}) => vyskytK25(id, { miestnosti: ['obyv'], parametre, ...x })
const k01 = (x: Partial<Record<'poter' | 'nivelacia' | 'sdk', Vyskyt[]>>) => konfigK25(DEFINICIA_K25_01_ID, x)
const k02 = () => konfigK25(DEFINICIA_K25_02_ID, { 'mat-poter': [vyskytK25('g1')], 'mat-nivelacia': [vyskytK25('g2')], 'mat-sdk': [vyskytK25('g3')] })
const D2 = definiciaK25Material()
const zaklad = (prace: KonfigModulu, def = D2, konfig = k02()): ZakladPohladu => ({
  definicia: def,
  konfig,
  miestnosti: [obyvackaK25()],
  vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
  prirazka: '0.1',
  cenyDefinicie: snimkaK25(),
  zdroje: zdrojK25(prace),
})
const skupina = (prace: KonfigModulu, id: 'g1' | 'g2' | 'g3', dlazdica: string, def = D2) => {
  const konfig = k02()
  const g = generujModul(vstupK25Material(konfig, prace, [obyvackaK25()], def))
  return skupinaPohladu(zaklad(prace, def, konfig), dl(def, dlazdica), konfig.dlazdice[dlazdica]!.vyskyty[0]!, g.vyskyty[id]!)
}

describe('výpočet slovami (R4 – R6)', () => {
  it('poter: „20 m² × 20 kg × 5 cm = 2 000 kg + 10 % rezerva → 88 vriec po 25 kg · vychádza 14,52 € na m²“', () => {
    const sk = skupina(k01({ poter: [obyv('p1', { hrubka: '5' })] }), 'g1', 'mat-poter')
    expect(text(sk.riadky[0]!.vypocet!)).toBe('20 m² × 20 kg × 5 cm = 2 000 kg + 10 % rezerva → **88 vriec** po 25 kg · vychádza 14,52 € na m²')
  })

  it('poter mimo rozsahu: ráta sa a veta povie overiť', () => {
    const sk = skupina(k01({ poter: [obyv('p1', { hrubka: '10' })] }), 'g1', 'mat-poter')
    expect(text(sk.riadky[0]!.vypocet!)).toBe('20 m² × 20 kg × 10 cm = 4 000 kg + 10 % rezerva → **176 vriec** po 25 kg · vychádza 29,04 € na m² · 10 cm je mimo rozsahu práce Poter – overte.')
  })

  it('SDK strop: raster po miestnosti a profily v bm z celých kusov; závesy body; UD z obvodu', () => {
    const sk = skupina(k01({ sdk: [obyv('s1')] }), 'g3', 'mat-sdk')
    const r = (id: string) => text(sk.riadky.find((x) => x.id === id)!.vypocet!)
    // riadky SDK bez rezervy v skupine s rezervou (platne) – „· bez rezervy“ ako doteraz
    expect(r('cd-hlavne')).toBe('Obývačka 5 × 4 m: 9 radov po 0,5 m × 5 m = 45 m → 12 ks po 4 m = **48 bm** · bez rezervy')
    expect(r('cd-priecne')).toBe('Obývačka 5 × 4 m: 7 radov po 0,8 m × 4 m = 28 m → 7 ks po 4 m = **28 bm** · bez rezervy')
    expect(r('zavesy')).toBe('Obývačka 5 × 4 m: 7 radov × 6 ks po 0,8 m = 42 ks · bez rezervy')
    // UD z obvodu (m) – „vychádza … na m²“ iba pri ploche
    expect(r('ud')).toBe('18 m × 1 m = 18 m → 6 ks po 3 m = **18 bm** · bez rezervy')
    expect(r('platne')).toBe('20 m² × 1 m² = 20 m² + 10 % rezerva → **10 platní** po 2,4 m² · vychádza 3,30 € na m²')
  })

  it('raster cez dve miestnosti so spolu, s rezervou, miestnosť bez rozmeru a riadky / ručný počet', () => {
    const v = (x: Partial<VypocetSpotreby>, bezBalenia = false): VypocetSpotreby => {
      const out: VypocetSpotreby = { prispevky: [], spotreba: '1', delit: false, jednotka: 'm', potreba: '73', rezerva: null, sRezervou: '73', balenie: '4', mnozstvo: '76', mj: 'bm', rucne: false, upravene: false, balenia: '19', ...x }
      if (bezBalenia) delete out.balenia
      return out
    }
    const rast = (nazov: string, a: string, b: string, rady: string, dlzka: string, bez = false): RozpisRastra => ({ kod: nazov, nazov, bezRozmeru: bez, pozdlz: a, cez: b, rady, dlzka, naRad: null, body: null, hodnota: dlzka })
    const p: PrispevokSpotreby = { vyskyt: 's1', kde: 'SDK', zaklad: '73', jednotkaZakladu: 'm', nasobky: [], navyse: null, potreba: '73', balenia: null, poznamka: null, raster: [rast('Obývačka', '5', '4', '9', '45'), rast('Spálňa', '4', '3', '7', '28'), rast('Kuchyňa', '0', '0', '0', '0', true)] }
    const z = { druh: 'raster', smer: 'dlhsia', rozostup: '0.5', odSteny: '0.1', meria: 'dlzka' } as const
    const o = { bezRezervy: false, praca: 'SDK strop', zaklad: z }
    expect(text(textVypoctu(v({ prispevky: [p] }), o))).toBe(
      'Obývačka 5 × 4 m: 9 radov po 0,5 m × 5 m = 45 m; Spálňa 4 × 3 m: 7 radov po 0,5 m × 4 m = 28 m · spolu 73 m → 19 ks po 4 m = **76 bm** · Kuchyňa nemá rozmery – v nej sa nič neráta.',
    )
    expect(text(textVypoctu(v({ prispevky: [p], rezerva: '10', sRezervou: '80.3', balenia: '21', mnozstvo: '84' }), o))).toContain('· spolu 73 m + 10 % rezerva → 21 ks po 4 m = **84 bm**')
    // rady bez balenia, dve miestnosti: „· spolu“ s tučným výsledkom
    const rady: PrispevokSpotreby = { ...p, raster: [rast('Obývačka', '5', '4', '9', '9'), rast('Spálňa', '4', '3', '7', '7')], zaklad: '16', jednotkaZakladu: 'ks', potreba: '16' }
    expect(text(textVypoctu(v({ prispevky: [rady], jednotka: 'ks', potreba: '16', balenie: null, mnozstvo: '16', mj: 'ks' }, true), { ...o, zaklad: { ...z, meria: 'rady' } }))).toBe(
      'Obývačka 5 × 4 m: 9 radov po 0,5 m; Spálňa 4 × 3 m: 7 radov po 0,5 m · spolu **16 ks**',
    )
    expect(text(textVypoctu(v({ prispevky: [p], rucne: true, mnozstvo: '80' }), o))).toBe(
      'Upravené ručne na **80 bm** · podľa práce Obývačka 5 × 4 m: 9 radov po 0,5 m × 5 m = 45 m; Spálňa 4 × 3 m: 7 radov po 0,5 m × 4 m = 28 m · spolu 73 m · Kuchyňa nemá rozmery – v nej sa nič neráta.',
    )
    // všetky miestnosti bez rozmeru: číslo základu a poznámka; raster so spotrebou ≠ 1 ako vzorec
    const bez: PrispevokSpotreby = { ...p, zaklad: '0', potreba: '0', poznamka: 'bezRozmeru', raster: [rast('Kuchyňa', '0', '0', '0', '0', true), rast('WC', '0', '0', '0', '0', true)] }
    expect(text(textVypoctu(v({ prispevky: [bez], potreba: '0', sRezervou: '0', balenia: '0', mnozstvo: '0' }), o))).toBe('0 m × 1 m = 0 m → 0 ks po 4 m = **0 bm** · Kuchyňa a WC nemajú rozmery – v nich sa nič neráta.')
    expect(text(textVypoctu(v({ prispevky: [p], spotreba: '1.1', potreba: '80.3' }), o))).toMatch(/^73 m × 1,1 m = 80,3 m → /)
    expect(text(textVypoctu(v({ prispevky: [p] }), { ...o, zaklad: null }))).toMatch(/^73 m × 1 m = 73 m → /)
  })

  it('texty rozsahu', () => {
    expect(textRozsahu({ min: '3', max: '8' }, 'cm')).toBe(`3 – 8${NB}cm`)
    expect(textRozsahu({ min: '3' }, 'cm')).toBe(`najmenej 3${NB}cm`)
    expect(textRozsahu({ max: '8' }, '')).toBe('najviac 8')
    expect(textRozsahu({}, 'cm')).toBeNull()
    const x = { parameter: 'hrubka', nazov: 'Hrúbka', hodnota: '10', jednotka: 'cm' }
    expect(s(vetaMimoRozsahu({ ...x, min: '3', max: '8' }))).toBe('Hrúbka 10 cm je mimo 3 – 8 cm – overte.')
    expect(s(vetaMimoRozsahu({ ...x, hodnota: '2', min: '3', max: null }))).toBe('Hrúbka 2 cm je menej ako 3 cm – overte.')
    expect(s(vetaMimoRozsahu({ ...x, min: null, max: '8' }))).toBe('Hrúbka 10 cm je viac ako 8 cm – overte.')
    expect(s(vetaMimoVMateriali('4.5', '', 'Poter'))).toBe('4,5 je mimo rozsahu práce Poter – overte.')
  })
})

describe('vychádza X € na m² skupiny', () => {
  it('suma skupiny ÷ práca v m²; iná MJ, bez sumy alebo nie skupina – nič', () => {
    const praca = { existuje: true, dlazdica: 'poter', nazov: 'Poter', mnozstvo: '20', mj: 'm²', vyskyty: 1 }
    expect(s(vychadzaSkupiny('290.4', praca) as string)).toBe('vychádza 14,52 € na m²')
    expect(vychadzaSkupiny('290.4', { ...praca, mj: 'm' })).toBeNull()
    expect(vychadzaSkupiny(null, praca)).toBeNull()
    expect(vychadzaSkupiny('290.4', undefined)).toBeNull()
    expect(vychadzaSkupiny('290.4', { ...praca, mnozstvo: '0' })).toBeNull()
  })
})

describe('cena z cenníka dodávateľa po „Zobraziť náklad a zisk“ (R3)', () => {
  it('„cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)“; bez poľa definície nič', () => {
    const sk = skupina(k01({ poter: [obyv('p1', { hrubka: '5' })] }), 'g1', 'mat-poter')
    expect(s(sk.riadky[0]!.cena.zCennika as string)).toBe('cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)')
    const bez = definiciaK25Material()
    delete bez.cennikAkoNakup
    expect('zCennika' in skupina(k01({ poter: [obyv('p1')] }), 'g1', 'mat-poter', bez).riadky[0]!.cena).toBe(false)
    expect(s(textCenyZCennika({ cennik: '4.1', rabat: '0.1', nasa: '3.69' }, '4.059', '0.1'))).toBe('cenník 4,10 € · rabat 10 % → naša 3,69 € · predaj 4,0590 € (+ 10 %)')
    expect(s(textCenyZCennika({ cennik: '4.1', rabat: '0', nasa: '4.1' }, null, '0.1'))).toBe('cenník 4,10 € · rabat 0 % → naša 4,10 €')
    // prepis ceny – zobrazenie cenníka nie
    const z = zaklad(k01({}))
    const c = cenaPohladu(z, { kluc: 'x', zdroj: 'upravene', popis: '', katalog: Object.keys(snimkaK25())[0]!, prepis: { predajMj: '5', nakupMj: null }, priplatky: [], koeficient: '1' }, 'vrece')
    expect('zCennika' in c).toBe(false)
  })
})

describe('W na m³ a radiátor podľa výkonu (R7)', () => {
  const D3 = definiciaK25Kurenie()
  const z3 = (konfig: KonfigModulu, def = D3): ZakladPohladu => ({ definicia: def, konfig, miestnosti: [obyvackaK25()], vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, prirazka: '0.1', cenyDefinicie: snimkaK25() })
  const rad = (typ: string) => vyskytK25('r1', { parametre: { typ }, rozmiestnenie: { miestnosti: { obyv: '1' }, inde: '0' } })

  it('pole pri kroku s pásmami výkonu: predvolené z definície, upravené zo zákazky, čipy návrhov', () => {
    const krok = D3.kroky[0]!
    expect(vykonKroku(z3(konfigK25(DEFINICIA_K25_03_ID)), krok)).toEqual({ hodnota: '40', predvolene: '40', upravene: false, navrhy: D3.vykonNaM3!.navrhy })
    expect(vykonKroku(z3(nastavVykonNaM3(konfigK25(DEFINICIA_K25_03_ID), '25')), krok)).toMatchObject({ hodnota: '25', upravene: true })
    const bezNavrhov = definiciaK25Kurenie({ vykonNaM3: { predvolene: '40' } })
    expect(vykonKroku(z3(konfigK25(DEFINICIA_K25_03_ID), bezNavrhov), krok)?.navrhy).toEqual([])
    const bez = definiciaK25Kurenie()
    delete bez.vykonNaM3
    expect(vykonKroku(z3(konfigK25(DEFINICIA_K25_03_ID), bez), krok)).toBeNull()
    expect(vykonKroku(z3(konfigK25(DEFINICIA_K25_03_ID)), { dlazdice: [], detaily: null })).toBeNull()
    // späť na predvolené: pole vo voľbách zanikne
    expect('vykonNaM3' in nastavVykonNaM3(nastavVykonNaM3(konfigK25(DEFINICIA_K25_03_ID), '25'), null)).toBe(false)
  })

  it('veta pri radiátore: „Obývačka 52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400.“; nesúlad s čipom; bez rozmeru', () => {
    const k = konfigK25(DEFINICIA_K25_03_ID, { radiator: [rad('r1400')] })
    expect(s(vetaPodlaPlochy(z3(k), dl(D3, 'radiator'), rad('r1400'))!.text)).toBe('Obývačka 52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400.')
    const n = vetaPodlaPlochy(z3(nastavVykonNaM3(k, '25')), dl(D3, 'radiator'), rad('r1400'))!
    expect(s(n.text)).toBe('Obývačka 52 m³ × 25 W = 1 300 W – zvyčajne sa tam dáva doskový 22 600 × 1000.')
    expect(n.zmenit).toEqual({ text: 'Zmeniť na doskový 22 600 × 1000', nazovPristupny: 'Typ: zmeniť na doskový 22 600 × 1000 podľa výkonu' })
    // objem: „Obývačka 52 m³ → …“
    const objem = definiciaK25Kurenie()
    ;(objem.kroky[0]!.dlazdice[0]!.parametre[0] as { podlaPlochy: { velicina: string } }).podlaPlochy.velicina = 'objem'
    expect(s(vetaPodlaPlochy(z3(k, objem), dl(objem, 'radiator'), rad('r700'))!.text)).toBe('Obývačka 52 m³ → Doskový 22 600 × 700.')
    // miestnosť bez rozmeru; jedna s rozmerom a jedna bez
    const bez = { ...z3(k), miestnosti: [obyvackaK25({ dlzka: null })] }
    expect(s(vetaPodlaPlochy(bez, dl(D3, 'radiator'), rad('r1000'))!.text)).toBe('Obývačka nemá rozmery – typ sa podľa výkonu nedá navrhnúť.')
    const dve = { ...z3(k), miestnosti: [obyvackaK25(), obyvackaK25({ kod: 'wc', nazov: 'WC', poradie: 2, dlzka: null })] }
    const v2 = vyskytK25('r1', { parametre: { typ: 'r1400' }, rozmiestnenie: { miestnosti: { obyv: '1', wc: '1' }, inde: '0' } })
    expect(s(vetaPodlaPlochy(dve, dl(D3, 'radiator'), v2)!.text)).toBe('Obývačka 52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400. WC nemá rozmery – typ sa podľa výkonu nedá navrhnúť.')
    // nesúlad pri miestnosti bez rozmeru; bez definície v pohľade (Správa) výkon nepozná
    expect(s(vetaPodlaPlochy(dve, dl(D3, 'radiator'), { ...v2, parametre: { typ: 'r700' } })!.text)).toContain('– zvyčajne sa tam dáva doskový 22 600 × 1400. WC nemá rozmery')
    const bezDef: Partial<ZakladPohladu> & Omit<ZakladPohladu, 'definicia'> = { ...z3(k) }
    delete bezDef.definicia
    expect(s(vetaPodlaPlochy(bezDef, dl(D3, 'radiator'), rad('r1000'))!.text)).toBe('Obývačka nemá rozmery – typ sa podľa výkonu nedá navrhnúť.')
    // predvolená voľba výskytu bez parametra (nič nezvolené) sa v prípade „→“ ukáže ako zvolená
    expect(s(vetaPodlaPlochy(z3(k), dl(D3, 'radiator'), vyskytK25('r1', { rozmiestnenie: { miestnosti: { obyv: '1' }, inde: '0' } }))!.text)).toContain('zvyčajne sa tam dáva doskový 22 600 × 1400')
  })
})

describe('Kontrola pred odoslaním: číslo mimo rozsahu (R5)', () => {
  const rozpocet = (k: KonfigModulu, zapnuty = true): Rozpocet =>
    ({
      sadzbaDph: '0.23',
      prenesenieDanovejPovinnosti: false,
      vymery: [],
      miestnosti: [obyvackaK25()],
      vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
      moduly: [{ kod: 'stavba-praca', nazov: 'Stavba – práca', poradie: 1, zapnuty, prirazka: '0.1', polozky: [], sekcie: [], poznamky: [], termin: null, platby: [], konfig: k }],
    }) as unknown as Rozpocet
  const definicie = { [DEFINICIA_K25_01_ID]: definiciaK25Prace() }

  it('bod s miestnosťou, dlaždicou a skokom na krok; v rozsahu, vypnutý konfigurátor alebo vypnutá dlaždica nič', () => {
    const k = k01({ poter: [obyv('p1', { hrubka: '10' })], nivelacia: [obyv('n1', { hrubka: '0.5' })] })
    const b = suvislostiRozsahu(rozpocet(k), definicie, 'stavba-praca')
    expect(b.map((x) => [x.kod, s(x.text), x.cin])).toEqual([
      ['stavba-praca:p1:hrubka:mimoRozsahu', 'Poter (Obývačka): Hrúbka 10 cm je mimo 3 – 8 cm – overte.', { druh: 'odkaz', href: expect.stringContaining('/stavba-praca') as unknown as string, text: 'Otvoriť Stavbu – práca' }],
      ['stavba-praca:n1:hrubka:mimoRozsahu', 'Nivelizácia (Obývačka): Hrúbka 0,5 mm je mimo 1 – 10 mm – overte.', expect.objectContaining({ druh: 'odkaz' })],
    ])
    expect(suvislostiModulu(rozpocet(k), definicie, 'stavba-praca').filter((x) => x.kod.endsWith(':mimoRozsahu'))).toHaveLength(2)
    expect(suvislostiRozsahu(rozpocet(k01({ poter: [obyv('p1', { hrubka: '6' })] })), definicie, 'stavba-praca')).toEqual([])
    expect(suvislostiRozsahu(rozpocet(k, false), definicie, 'stavba-praca')).toEqual([])
    expect(suvislostiRozsahu(rozpocet(k), {}, 'stavba-praca')).toEqual([])
    expect(suvislostiRozsahu(rozpocet(k), definicie, 'iny')).toEqual([])
    const vyp = { ...k, dlazdice: { ...k.dlazdice, poter: { zapnuta: false, vyskyty: k.dlazdice.poter!.vyskyty } } }
    expect(suvislostiRozsahu(rozpocet(vyp), definicie, 'stavba-praca').map((x) => x.kod)).toEqual(['stavba-praca:n1:hrubka:mimoRozsahu'])
    // výskyt bez miestnosti – bez zátvorky
    const bezM = k01({ poter: [obyv('p1', { hrubka: '10' }, { miestnosti: [], vlastne: '12' })] })
    expect(s(suvislostiRozsahu(rozpocet(bezM), definicie, 'stavba-praca')[0]!.text)).toBe('Poter: Hrúbka 10 cm je mimo 3 – 8 cm – overte.')
  })
})
