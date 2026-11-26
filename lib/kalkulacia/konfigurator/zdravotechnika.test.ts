/**
 * Generátor nad definíciou 03 Zdravotechnika (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §3): kontrolné čísla §3.5 (každá vec
 * na kus, radiátor pri všetkých voľbách, vlastný radiátor, Kompletná zdravotechnika 3 008,17 € / 28 položiek),
 * Rozvody paušálom aj podľa pripojení, hraničné prípady §3.4, kľúče cien (s `prepisPodlaPolozky` aj bez), vlastná
 * položka veci a determinizmus. Ceny = nákup cenníka vzoru × 1,1 (prirážka modulu 10 %).
 */
import { describe, expect, it } from 'vitest'
import { definicia02, idKatalogu02, konfig01, konfig02, vstup02, vyskyt as vyskyt02 } from '@/lib/testy/material'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia03, idKatalogu03, konfig03, miestnostiBezWc, prazdnyKonfig03, PRIRAZKA_03, vec, vstup03 } from '@/lib/testy/zdravotechnika'
import type { Miestnost } from '../typy'
import { generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Sucast, VlastnaDlazdica, VolbaCeny, Vyskyt } from './typy'
import { konfigZRychlehoStartu, najdiDlazdicu, pridajZoStartu } from './volby'

const def = definicia03()
const gen = (k: KonfigModulu, m: Miestnost[] = miestnostiVzoru(), d: DefiniciaKonfiguratora = def) => generujModul(vstup03(k, m, d))
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVzoru(), d: DefiniciaKonfiguratora = def) => odhadVolieb({ ...vstup03(k, m, d), prirazka: PRIRAZKA_03, sadzbaDph: '0.23' })
const suma = (k: KonfigModulu, m?: Miestnost[], d?: DefiniciaKonfiguratora) => odhad(k, m, d).predaj.zaokruhlene
const jeden = (dlazdica: string, parametre: Vyskyt['parametre'] = {}, kusy: Record<string, number> = { m5: 1 }) => konfig03({ [dlazdica]: [vec('v1', kusy, 0, { parametre })] })
const kompletna = (m: Miestnost[] = miestnostiVzoru()) => konfigZRychlehoStartu(def, def.rychleStarty[0]!, prazdnyKonfig03(), m, V, idVyskytov())

describe('kontrolné čísla na kus (§3.5)', () => {
  it('každá vec: súčet jedného kusu z tabuliek zadania', () => {
    expect(suma(jeden('wc', {}, { m6: 1 }))).toBe('141.57')
    expect(suma(jeden('umyvadlo'))).toBe('103.84')
    expect(suma(jeden('umyvadlo', { bat: 'podom' }))).toBe('111.10')
    expect(suma(jeden('umyvadlo', { bat: 'bez' }))).toBe('61.60')
    expect(suma(jeden('sprcha'))).toBe('154.00')
    expect(suma(jeden('vana'))).toBe('133.50')
    expect(suma(jeden('pracka'))).toBe('55.00')
    // „Ešte sa hodí“: rohový ventil s montážou (dve súčasti s rovnakým čipom) + 12,87 €
    expect(suma(konfig03({ pracka: [vec('v1', { m5: 1 }, 0, { sucasti: { rvMont: { zapnuta: true }, rv: { zapnuta: true } } })] }))).toBe('67.87')
    expect(suma(jeden('drez', {}, { m2: 1 }))).toBe('69.74')
    expect(suma(jeden('umyvacka', {}, { m2: 1 }))).toBe('55.00')
    expect(suma(jeden('rebrik'))).toBe('55.00')
    expect(suma(konfig03({ pomocny: [vec('p', {}, 0, { rozmiestnenie: undefined })] }))).toBe('82.50')
    expect(suma(konfig03({ merace: [{ ...vec('p', {}), rozmiestnenie: undefined }] }))).toBe('55.00')
    expect(suma(konfig03({ doprava: [{ ...vec('p', {}), rozmiestnenie: undefined, vlastne: '80' }] }))).toBe('35.20')
    // Doprava bez kilometrov (predvolené 0) – riadok s 0 nevznikne (§10.1 bod 15)
    expect(gen(konfig03({ doprava: [{ ...vec('p', {}), rozmiestnenie: undefined }] })).riadky).toEqual([])
  })

  it('radiátor pri všetkých voľbách: výmena 352,88 · dodá klient 176,99 · zložiť a vrátiť 93,50 · iba nový 314,38', () => {
    expect(suma(jeden('radiator', {}, { m1: 1 }))).toBe('352.88')
    expect(suma(jeden('radiator', { typ: 'klient' }, { m1: 1 }))).toBe('176.99')
    expect(suma(jeden('radiator', { co: 'zlozit' }, { m1: 1 }))).toBe('93.50')
    expect(suma(jeden('radiator', { co: 'novy' }, { m1: 1 }))).toBe('314.38')
    expect(suma(jeden('radiator', { co: 'novy', typ: 'klient' }, { m1: 1 }))).toBe('138.49')
    // „Prerobenie prípojky“ je v „Ešte sa hodí“ (vypnutá súčasť) – zapnutá + 27,50 €
    expect(suma(konfig03({ radiator: [vec('v1', { m1: 1 }, 0, { sucasti: { pripojka: { zapnuta: true } } })] }))).toBe('380.38')
    const g = gen(jeden('radiator', { co: 'zlozit' }, { m1: 1 }))
    expect(g.riadky.map((r) => r.konfigKluc)).toEqual(['v1:dem', 'v1:mont'])
    // neuplatnené súčasti ostanú v zozname (rozhranie ich nekreslí), súčasti bez podmienky nemajú pole `uplatnena`
    expect(g.vyskyty.v1!.sucasti.map((s) => [s.id, s.uplatnena])).toEqual([
      ['dem', true],
      ['mont', undefined],
      ['teleso', false],
      ['tvMont', false],
      ['tv', false],
      ['spiat', false],
      ['hlavMont', false],
      ['hlav', false],
      ['pripojka', undefined],
    ])
    expect(g.vyskyty.v1!.kratko).toBe('zložiť a vrátiť späť · Obývačka')
  })

  it('vlastný radiátor: cena z prepisu pod kľúčom voľby („vaša cena“), bez ceny riadok bez ceny; názov riadku s názvom voľby', () => {
    const vlastny: VolbaCeny = { id: 'x-kor', nazov: 'Korado 22 600 × 1000', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const zaklad = { vlastneVolby: { 'radiator.typ': [vlastny] } }
    const s = konfig03({ radiator: [vec('v1', { m1: 1 }, 0, { parametre: { typ: 'x-kor' } })] }, { ...zaklad, prepisyCien: { 'radiator.typ.x-kor': { predajMj: '210', nakupMj: '190.9091' } } })
    const g = gen(s)
    const teleso = g.riadky.find((r) => r.konfigKluc === 'v1:teleso')!
    expect(teleso).toMatchObject({ predmet: 'Radiátor Korado 22 600 × 1000 – Obývačka', rezim: 'fixed', pevnaCena: '210', katalogPolozkaId: null })
    expect(g.vyskyty.v1!.sucasti.find((x) => x.id === 'teleso')).toMatchObject({ klucCeny: 'radiator.typ.x-kor', zdrojCeny: 'vlastna', katalog: null })
    expect(suma(s)).toBe('386.99')
    const bez = gen(konfig03({ radiator: [vec('v1', { m1: 1 }, 0, { parametre: { typ: 'x-kor' } })] }, zaklad))
    expect(bez.vyskyty.v1!.sucasti.find((x) => x.id === 'teleso')).toMatchObject({ zdrojCeny: 'chyba' })
    expect(bez.riadky.find((r) => r.konfigKluc === 'v1:teleso')).toMatchObject({ nakupMj: null, rezim: 'inherit' })
    expect(odhad(konfig03({ radiator: [vec('v1', { m1: 1 }, 0, { parametre: { typ: 'x-kor' } })] }, zaklad)).bezCeny).toBe(1)
  })
})

describe('Kompletná zdravotechnika bytu (rýchly štart nad 7 miestnosťami vzoru)', () => {
  it('3 008,17 €, 28 položiek; WC do WC (značka wc), radiátory do 4 miestností s oknom', () => {
    const k = kompletna()
    const o = odhad(k)
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([28, 0, '3008.17'])
    const rozm = (id: string) => k.dlazdice[id]!.vyskyty.map((v) => v.rozmiestnenie)
    expect(rozm('wc')).toEqual([{ miestnosti: { m6: '1' }, inde: '0' }])
    expect(rozm('umyvadlo')).toEqual([{ miestnosti: { m5: '1' }, inde: '0' }])
    expect(rozm('drez')).toEqual([{ miestnosti: { m2: '1' }, inde: '0' }])
    expect(rozm('radiator')).toEqual([{ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' }])
    expect(rozm('rozvody')).toEqual([undefined])
    expect(o.kroky).toMatchObject({
      rozvody: { zaokruhlene: '880.00' },
      kupelna: { zaokruhlene: '454.41' },
      kuchyna: { zaokruhlene: '124.74' },
      kurenie: { zaokruhlene: '1466.52' },
      zaver: { zaokruhlene: '82.50' },
    })
    const r = o.generovanie.riadky
    expect(r.filter((x) => x.dlazdica === 'radiator').map((x) => [x.predmet, x.mnozstvo, x.sekcia])).toEqual([
      ['Demontáž vykurovacích telies – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - vykurovacie telesá'],
      ['Montáž vykurovacieho telesa – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - vykurovacie telesá'],
      ['Teleso vykurovacie doskové typ 21 600x1600 – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - vykurovacie telesá'],
      ['Montáž ventilu závitového termostatického rohového jednoregulačného G 1/2 – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - armatúry'],
      ['Ventil termostatický jednoregulačný rohový 1/2” – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - armatúry'],
      ['Montáž spiatočkovej armatúry – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - armatúry'],
      ['Montáž termostatickej hlavice kvapalinovej jednoduchej – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - armatúry'],
      ['Termostatická hlavica kvapalinová, M30x1,5, biela – Obývačka, Kuchyňa a 2 ďalšie', '4', 'Ústredné kúrenie - armatúry'],
    ])
    expect(r.filter((x) => x.dlazdica === 'wc').map((x) => [x.konfigKluc.split(':')[1], x.predmet, x.mj, x.sekcia])[1]).toEqual([
      'predstena',
      'Montáž predstenového systému záchodov do ľahkých stien s kovovou konštrukciou – WC',
      'ks',
      'Zdravotechnika - zariaďovacie predmety',
    ])
    expect(r[0]).toMatchObject({ predmet: 'Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu', mj: 'set', mnozstvo: '1', sekcia: 'Izolácie tepelné, zdravotechnika - vnútorná kanalizácia, zdravotechnika - vnútorný vodovod' })
    expect(r.find((x) => x.dlazdica === 'umyvacka')).toMatchObject({ sekcia: 'Hodinové zúčtovacie sadzby', predmet: 'Zapojenie do prevádzky vstavanej umývačky riadu – Kuchyňa' })
    expect(r.find((x) => x.dlazdica === 'pomocny')).toMatchObject({ konfigKluc: expect.stringMatching(/:hl$/), predmet: 'Pomocný materiál', sekcia: 'Ústredné kúrenie - vykurovacie telesá' })
    // rovnaký výsledok cez rýchly štart, ktorý iba pridáva
    const p = pridajZoStartu(def, def.rychleStarty[0]!, prazdnyKonfig03(), miestnostiVzoru(), V, idVyskytov())
    expect(p.konfig).toEqual(k)
    expect(p.pridane.map((x) => x.dlazdica)).toEqual(['rozvody', 'wc', 'umyvadlo', 'sprcha', 'pracka', 'drez', 'umyvacka', 'radiator', 'rebrik', 'pomocny'])
  })

  it('vzor a staré zákazky bez značky wc: WC ide do Kúpeľne, suma rovnaká; zákazka bez miestností – všetko „Inde“, bez radiátorov', () => {
    const bezWc = kompletna(miestnostiBezWc())
    expect(bezWc.dlazdice.wc!.vyskyty[0]!.rozmiestnenie).toEqual({ miestnosti: { m5: '1' }, inde: '0' })
    expect(suma(bezWc, miestnostiBezWc())).toBe('3008.17')
    const prazdna = kompletna([])
    expect(prazdna.dlazdice.radiator).toBeUndefined()
    expect(prazdna.dlazdice.wc!.vyskyty[0]!.rozmiestnenie).toEqual({ miestnosti: {}, inde: '1' })
    const g = gen(prazdna, [])
    expect(g.riadky.find((r) => r.konfigKluc.endsWith(':misa'))?.predmet).toBe('Montáž záchodovej misy keramickej zavesenej s rovným odpadom – Inde')
    expect(odhad(prazdna, []).predaj.zaokruhlene).toBe('1596.65')
  })

  it('odporúčanie v Kúrení (výskyt štartu): Zložiť a vrátiť do každej miestnosti s oknom = 4 × 93,50 = 374,00 €', () => {
    const o = def.kroky[3]!.odporucania[0]!
    const p = pridajZoStartu(def, { id: 'odporucanie', nazov: o.text, ikona: 'radiator', vyskyty: [o.vyskyt!] }, prazdnyKonfig03(), miestnostiVzoru(), V, idVyskytov())
    expect(p.konfig.dlazdice.radiator!.vyskyty[0]).toMatchObject({ parametre: { co: 'zlozit' }, rozmiestnenie: { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' } })
    expect(suma(p.konfig)).toBe('374.00')
  })

  it('ostatné štarty: Iba kúpeľňa a WC, Iba výmena radiátorov', () => {
    const kup = konfigZRychlehoStartu(def, def.rychleStarty[1]!, prazdnyKonfig03(), miestnostiVzoru(), V, idVyskytov())
    expect(Object.keys(kup.dlazdice)).toEqual(['wc', 'umyvadlo', 'sprcha', 'pracka'])
    expect(suma(kup)).toBe('454.41')
    const rad = konfigZRychlehoStartu(def, def.rychleStarty[2]!, prazdnyKonfig03(), miestnostiVzoru(), V, idVyskytov())
    expect(suma(rad)).toBe('1411.52')
  })
})

describe('Rozvody: paušálom a podľa počtu pripojení', () => {
  const rozvody = (ako: string) => vec('r', {}, 0, { parametre: { ako }, rozmiestnenie: undefined })

  it('paušál 1 × 880,00 €; riadok „k pripojeniu“ sa neuplatní', () => {
    const g = gen(konfig03({ rozvody: [rozvody('pausal')], wc: [vec('w', { m6: 2 })] }))
    expect(g.riadky.filter((r) => r.dlazdica === 'rozvody').map((r) => [r.konfigKluc, r.mnozstvo])).toEqual([['r:byt', '1']])
    expect(suma(konfig03({ rozvody: [rozvody('pausal')] }))).toBe('880.00')
  })

  it('pripojenia: N = súčet kusov vecí so značkou (WC 2 + drez 1 = 3 → 435,00 €), rozpis po dlaždiciach, radiátor sa neráta', () => {
    const k = konfig03({ rozvody: [rozvody('pripojenia')], wc: [vec('w', { m6: 2 })], drez: [vec('d', { m2: 1 })], radiator: [vec('x', { m1: 3 })] })
    const g = gen(k)
    expect(g.riadky.filter((r) => r.dlazdica === 'rozvody').map((r) => [r.konfigKluc, r.predmet, r.mnozstvo])).toEqual([['r:pripojenia', 'Rozvod vody a odpadu k jednému pripojeniu', '3']])
    const s = g.vyskyty.r!.sucasti.find((x) => x.id === 'pripojenia')!
    expect(s.zDlazdic).toEqual({
      pocet: '3',
      tvary: ['pripojenie', 'pripojenia', 'pripojení'],
      dlazdice: [
        { id: 'wc', nazov: 'WC závesné', pocet: '2' },
        { id: 'umyvadlo', nazov: 'Umývadlo', pocet: '0' },
        { id: 'sprcha', nazov: 'Sprchový kút', pocet: '0' },
        { id: 'vana', nazov: 'Vaňa', pocet: '0' },
        { id: 'pracka', nazov: 'Práčka', pocet: '0' },
        { id: 'drez', nazov: 'Drez', pocet: '1' },
        { id: 'umyvacka', nazov: 'Umývačka riadu', pocet: '0' },
      ],
    })
    expect(s).toMatchObject({ uplatnena: true, mnozstvo: '3', katalog: idKatalogu03('Rozvod vody a odpadu k jednému pripojeniu'), zdrojCeny: 'priklad' })
    // pri paušále riadok nevznikne, ale súčasť a rozpis ostanú (veta v editore)
    expect(gen({ ...k, dlazdice: { ...k.dlazdice, rozvody: { zapnuta: true, vyskyty: [rozvody('pausal')] } } }).vyskyty.r!.sucasti.find((x) => x.id === 'pripojenia')).toMatchObject({ uplatnena: false, mnozstvo: '3' })
    const riadokPripojeni = odhad(konfig03({ rozvody: [rozvody('pripojenia')], wc: [vec('w', { m6: 2 })], drez: [vec('d', { m2: 1 })] })).dlazdice.rozvody
    expect(riadokPripojeni?.zaokruhlene).toBe('435.00')
  })

  it('N = 0 bez riadku; vypnutá vec sa nepočíta; poradie krokov nerozhoduje; skrytá dlaždica v rozpise iba s kusmi', () => {
    const nic = gen(konfig03({ rozvody: [rozvody('pripojenia')] }))
    expect(nic.riadky).toEqual([])
    expect(nic.vyskyty.r!.sucasti.find((x) => x.id === 'pripojenia')!.zDlazdic!.pocet).toBe('0')
    const k = konfig03({ rozvody: [rozvody('pripojenia')], umyvadlo: [vec('u', { m5: 1 })] }, {})
    const vypnute = { ...k, dlazdice: { ...k.dlazdice, wc: { zapnuta: false, vyskyty: [vec('w', { m6: 4 })] } } }
    expect(gen(vypnute).riadky.find((r) => r.konfigKluc === 'r:pripojenia')?.mnozstvo).toBe('1')
    const otocene: DefiniciaKonfiguratora = { ...def, kroky: [...def.kroky].reverse() }
    expect(gen(vypnute, miestnostiVzoru(), otocene).riadky.find((r) => r.konfigKluc === 'r:pripojenia')?.mnozstvo).toBe('1')
    const skryte: DefiniciaKonfiguratora = structuredClone(def)
    ;(najdiDlazdicu(skryte, 'vana') as Dlazdica).skryta = true
    ;(najdiDlazdicu(skryte, 'sprcha') as Dlazdica).skryta = true
    const sk = gen(konfig03({ rozvody: [rozvody('pripojenia')], sprcha: [vec('s', { m5: 2 })] }), miestnostiVzoru(), skryte)
    expect(sk.vyskyty.r!.sucasti.find((x) => x.id === 'pripojenia')!.zDlazdic!.dlazdice.map((x) => x.id)).toEqual(['wc', 'umyvadlo', 'sprcha', 'pracka', 'drez', 'umyvacka'])
  })
})

describe('hraničné prípady (§3.4)', () => {
  it('zaniknutá miestnosť: kusy pod „Inde“, suma sa nezmení; vrátenie miestnosti ich vráti', () => {
    const k = konfig03({ wc: [vec('w', { m6: 1, m9: 2 })] })
    const g = gen(k)
    expect(g.vyskyty.w).toMatchObject({ mnozstvo: '3', inde: { kusy: '2', zOdobratych: '2' }, kratko: 'WC, Inde 2×' })
    expect(g.vyskyty.w!.miestnosti).toEqual([{ kod: 'm6', nazov: 'WC', hodnota: '1', hruba: '1', odpocty: [], chybaRozmer: false }])
    expect(g.riadky[0]?.predmet).toBe('Montáž záchodovej misy keramickej zavesenej s rovným odpadom – WC, Inde 2×')
    expect(suma(k)).toBe('424.71')
    const sKupelnou2 = [...miestnostiVzoru(), { ...miestnostiVzoru()[4]!, kod: 'm9', nazov: 'Kúpeľňa 2', poradie: 8 }]
    expect(gen(k, sKupelnou2).vyskyty.w).toMatchObject({ inde: { kusy: '0', zOdobratych: '0' }, kratko: 'WC, Kúpeľňa 2 2×' })
  })

  it('celý byt iba pri všetkých miestnostiach po jednom kuse; 2×; viac ako 3 mená; „Inde“ s vlastným textom', () => {
    const vsade = Object.fromEntries(miestnostiVzoru().map((m) => [m.kod, 1]))
    expect(gen(konfig03({ radiator: [vec('x', vsade)] })).riadky[0]?.predmet).toBe('Demontáž vykurovacích telies – celý byt')
    expect(gen(konfig03({ radiator: [vec('x', vsade, 1)] })).riadky[0]?.predmet).toBe('Demontáž vykurovacích telies – Obývačka, Kuchyňa a 5 ďalších, Inde')
    expect(gen(konfig03({ radiator: [vec('x', { ...vsade, m1: 2 })] })).riadky[0]?.predmet).toBe('Demontáž vykurovacích telies – Obývačka 2×, Kuchyňa a 5 ďalších')
    expect(gen(konfig03({ wc: [vec('w', { m5: 2, m6: 1 })] })).riadky[0]?.predmet).toBe('Montáž záchodovej misy keramickej zavesenej s rovným odpadom – Kúpeľňa 2×, WC')
    const bezInde: DefiniciaKonfiguratora = { ...def, texty: { ...def.texty, inde: 'Mimo miestností' } }
    expect(gen(konfig03({ wc: [vec('w', {}, 1)] }), miestnostiVzoru(), bezInde).riadky[0]?.predmet).toBe('Montáž záchodovej misy keramickej zavesenej s rovným odpadom – Mimo miestností')
    // 0 kusov (skript, AI): žiadny riadok
    const nula = gen(konfig03({ wc: [vec('w', {})] }))
    expect([nula.riadky, nula.vyskyty.w?.mnozstvo, nula.vyskyty.w?.kratko]).toEqual([[], '0', 'bez miestnosti'])
    // výskyt veci bez rozmiestnenia = žiadny kus
    expect(gen(konfig03({ wc: [{ ...vec('w', {}), rozmiestnenie: undefined }] })).vyskyty.w?.mnozstvo).toBe('0')
  })

  it('dva výskyty s rôznymi voľbami = dve sady riadkov s vlastným konfigKluc a miestnosťami v názve', () => {
    const g = gen(konfig03({ umyvadlo: [vec('u1', { m5: 1 }), vec('u2', { m6: 1 }, 0, { parametre: { bat: 'podom' } })] }))
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet])).toEqual([
      ['u1:osadenie', 'Montáž nábytkového umývadla – Kúpeľňa'],
      ['u1:batMont', 'Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej – Kúpeľňa'],
      ['u1:rvMont', 'Montáž ventilu rohového s pripojovacou rúrkou G 1/2 – Kúpeľňa'],
      ['u1:rv', 'Ventil rohový – Kúpeľňa'],
      ['u2:osadenie', 'Montáž nábytkového umývadla – WC'],
      ['u2:batMont', 'Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej – WC'],
      ['u2:modul', 'Montáž podomietkového modulu pre umývadlo – WC'],
    ])
    expect(g.riadky.find((r) => r.konfigKluc === 'u1:rv')?.mnozstvo).toBe('2')
    expect([g.vyskyty.u1?.kratko, g.vyskyty.u2?.kratko]).toEqual(['stojanková batéria · Kúpeľňa', 'podomietková batéria · WC'])
  })
})

describe('kľúče cien (§3.2 krok 7, §4.6)', () => {
  const bezPolozky = definicia03({ prepisPodlaPolozky: undefined })
  const k = konfig03({ wc: [vec('w', { m6: 1 })], umyvadlo: [vec('u', { m5: 1 })], drez: [vec('d', { m2: 1 })], radiator: [vec('x', { m1: 1 })] })
  const kluc = (g: ReturnType<typeof gen>, v: string, s: string) => g.vyskyty[v]!.sucasti.find((x) => x.id === s)!.klucCeny

  it('bez prepisPodlaPolozky: súčasť `<dlaždica>/<súčasť>`, radiátor podľa voľby `radiator.typ.d21`', () => {
    const g = gen(k, miestnostiVzoru(), bezPolozky)
    expect([kluc(g, 'w', 'rv'), kluc(g, 'u', 'rv'), kluc(g, 'x', 'teleso'), kluc(g, 'x', 'mont')]).toEqual(['wc/rv', 'umyvadlo/rv', 'radiator.typ.d21', 'radiator/mont'])
    expect(g.vyskyty.x!.cena.kluc).toBe('radiator')
    const klient = gen(konfig03({ radiator: [vec('x', { m1: 1 }, 0, { parametre: { typ: 'klient' } })] }), miestnostiVzoru(), bezPolozky)
    expect(kluc(klient, 'x', 'teleso')).toBe('radiator.typ.klient')
    // skrytý parameter s neznámou voľbou (zložiť a vrátiť) – kľúč súčasti
    const skryty = gen(konfig03({ radiator: [vec('x', { m1: 1 }, 0, { parametre: { co: 'zlozit', typ: 'zly' } })] }), miestnostiVzoru(), bezPolozky)
    expect(skryty.chyby).toEqual([])
    expect(kluc(skryty, 'x', 'teleso')).toBe('radiator/teleso')
  })

  it('s prepisPodlaPolozky: kľúč `k-<uuid položky>` pri každom riadku s položkou – jeden prepis, tri riadky; vlastný radiátor pri voľbe', () => {
    const rv = idKatalogu03('Ventil rohový')
    const g = gen(k)
    expect([kluc(g, 'w', 'rv'), kluc(g, 'u', 'rv'), kluc(g, 'd', 'rv')]).toEqual([`k-${rv}`, `k-${rv}`, `k-${rv}`])
    expect(kluc(g, 'x', 'teleso')).toBe(`k-${idKatalogu03('Teleso vykurovacie doskové typ 21 600x1600')}`)
    const s = gen({ ...k, prepisyCien: { [`k-${rv}`]: { predajMj: '6', nakupMj: null } } })
    expect(s.riadky.filter((r) => r.katalogPolozkaId === rv).map((r) => [r.konfigKluc, r.mnozstvo, r.rezim, r.pevnaCena, r.nakupMj])).toEqual([
      ['w:rv', '1', 'fixed', '6', '5.4'],
      ['u:rv', '2', 'fixed', '6', '5.4'],
      ['d:rv', '2', 'fixed', '6', '5.4'],
    ])
    expect(s.vyskyty.u!.sucasti.find((x) => x.id === 'rv')!.zdrojCeny).toBe('upravene')
    const vlastny: VolbaCeny = { id: 'x-k', nazov: 'Korado', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const v = gen(konfig03({ radiator: [vec('x', { m1: 1 }, 0, { parametre: { typ: 'x-k' } })] }, { vlastneVolby: { 'radiator.typ': [vlastny] } }))
    expect(kluc(v, 'x', 'teleso')).toBe('radiator.typ.x-k')
    // hlavný riadok s položkou (Pomocný materiál) – tiež kľúč položky; vlastná práca ostáva pri svojom id
    const p = gen(konfig03({ pomocny: [{ ...vec('p', {}), rozmiestnenie: undefined }] }))
    expect(p.vyskyty.p!.cena.kluc).toBe(`k-${idKatalogu03('Pomocný materiál')}`)
  })

  it('materiál z prác (02) s prepisPodlaPolozky: kľúč položky, vlastný variant pri voľbe; skupina s počtom na jednotku a podmienkou nad variantom', () => {
    const d2 = { ...definicia02(), prepisPodlaPolozky: true }
    // silikón = obvod Kúpeľne s obkladom 8,4 bm
    const k01 = konfig01({ obklad: [vyskyt02('o1', { miestnosti: ['m5'] })], silikon: [vyskyt02('s1')] })
    const sil = (parametre: Record<string, string>) => konfig02({ matSilikon: [vyskyt02('g1', { parametre })] })
    const g = generujModul({ ...vstup02(sil({}), k01), definicia: d2 })
    expect(g.vyskyty.g1!.sucasti[0]).toMatchObject({ klucCeny: `k-${idKatalogu02('Silikón sanitárny biely')}`, zdrojCeny: 'priklad' })
    const vl: VolbaCeny = { id: 'x-s', nazov: 'Môj silikón', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const gv = generujModul({ ...vstup02({ ...sil({ sil: 'x-s' }), vlastneVolby: { 'matSilikon.sil': [vl] } }, k01), definicia: d2 })
    expect(gv.vyskyty.g1!.sucasti[0]).toMatchObject({ klucCeny: 'matSilikon.sil.x-s', zdrojCeny: 'chyba' })
    // súčasť skupiny „2 na každý bm“ iba pri transparentnom silikóne
    const d2b = structuredClone(definicia02())
    const skupina = najdiDlazdicu(d2b, 'matSilikon') as Dlazdica
    const navyse: Sucast = { id: 'navyse', nazov: 'Navyše', nazovRiadku: ['Navyše'], mj: 'ks', sekcia: null, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'hlavne', krat: '2' }, zapnuta: true, upravitelna: false, podmienka: { parameter: 'sil', je: ['transp'] } }
    skupina.sucasti.push(navyse)
    const transp = generujModul({ ...vstup02(sil({ sil: 'transp' }), k01), definicia: d2b })
    expect(transp.riadky.find((r) => r.konfigKluc === 'g1:navyse')?.mnozstvo).toBe('16.8')
    const biely = generujModul({ ...vstup02(sil({}), k01), definicia: d2b })
    expect(biely.riadky.find((r) => r.konfigKluc === 'g1:navyse')).toBeUndefined()
    expect(biely.vyskyty.g1!.sucasti.find((s) => s.id === 'navyse')).toMatchObject({ uplatnena: false, mnozstvo: '16.8' })
  })
})

describe('vlastná položka veci (× kusy výskytu)', () => {
  const polozka = (x: Partial<VlastnaDlazdica> = {}): VlastnaDlazdica => ({ id: 'x-z', krok: 'kupelna', nazov: 'Montáž zrkadla', mj: 'ks', katalog: null, mnozstvo: 'kusyVeci', skupina: 'umyvadlo', vyskyt: 'u1', ...x })
  const sPolozkou = (p: VlastnaDlazdica, u: Vyskyt[] = [vec('u1', { m5: 2 }, 1)], zapnute = true) => {
    const k = konfig03({ umyvadlo: u, sprcha: [vec('s', { m5: 1 })], [p.id]: [vec('vx', {}, 1)] }, { vlastneDlazdice: [p], prepisyCien: { [p.id]: { predajMj: '20', nakupMj: '18.1818' } } })
    return zapnute ? k : { ...k, dlazdice: { ...k.dlazdice, umyvadlo: { zapnuta: false, vyskyty: u } } }
  }

  it('množstvo = kusy výskytu, miestnosti výskytu v názve, riadok hneď za vecou', () => {
    const g = gen(sPolozkou(polozka()))
    expect(g.riadky.map((r) => r.konfigKluc)).toEqual(['u1:osadenie', 'u1:batMont', 'u1:rvMont', 'u1:rv', 'vx:hl', 's:bat', 's:zastena'])
    expect(g.riadky.find((r) => r.konfigKluc === 'vx:hl')).toMatchObject({ predmet: 'Montáž zrkadla – Kúpeľňa 2×, Inde', mnozstvo: '3', pevnaCena: '20', sekcia: 'Zdravotechnika - zariaďovacie predmety' })
  })

  it('vypnutá vec, neznámy výskyt, výskyt bez kusov = nič; iný zdroj pri výskyte iba podmieňuje; vlastná dlaždica vo veci bez výskytu', () => {
    expect(gen(sPolozkou(polozka(), undefined, false)).riadky.some((r) => r.konfigKluc === 'vx:hl')).toBe(false)
    expect(gen(sPolozkou(polozka({ vyskyt: 'iny' }))).riadky.some((r) => r.konfigKluc === 'vx:hl')).toBe(false)
    expect(gen(sPolozkou(polozka(), [{ ...vec('u1', {}), rozmiestnenie: undefined }])).riadky.some((r) => r.konfigKluc === 'vx:hl')).toBe(false)
    // výskyt veci v neskoršom kroku (vlastná dlaždica bez skupiny ide na koniec svojho kroku)
    const neskor = gen(sPolozkou(polozka({ krok: 'rozvody', skupina: undefined })))
    expect(neskor.riadky[0]).toMatchObject({ konfigKluc: 'vx:hl', mnozstvo: '3' })
    const kusy = gen(sPolozkou(polozka({ mnozstvo: 'kusy' })))
    expect(kusy.riadky.find((r) => r.konfigKluc === 'vx:hl')).toMatchObject({ mnozstvo: '1', predmet: 'Montáž zrkadla' })
    // „+ Vlastný materiál“ so skupinou = aktívna dlaždica (nie skupina materiálu) – riadok ide za ňu
    const zaVecou = gen(sPolozkou(polozka({ mnozstvo: 'kusy', vyskyt: undefined })))
    expect(zaVecou.riadky.map((r) => r.konfigKluc).indexOf('vx:hl')).toBe(4)
    // duplicitný výskyt aj pri vlastnej položke veci
    const k = sPolozkou(polozka())
    const dup = gen({ ...k, dlazdice: { ...k.dlazdice, 'x-z': { zapnuta: true, vyskyty: [vec('u1', {}, 1)] } } })
    expect(dup.chyby.map((c) => c.kod)).toEqual(['duplicitnyVyskyt'])
  })
})

describe('determinizmus a náhodné voľby s rozmiestnením a zaniknutými kódmi', () => {
  it('ten istý vstup dá zhodný JSON; poradie kľúčov rozmiestnenia nič nemení; množstvá celé a ≥ 0', () => {
    const k = kompletna()
    const a = JSON.stringify(gen(k))
    expect(JSON.stringify(gen(structuredClone(k)))).toBe(a)
    let seed = 20261126
    const nahodne = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const kody = [...miestnostiVzoru().map((m) => m.kod), 'm8', 'm9']
    for (let beh = 0; beh < 40; beh++) {
      const dlazdice: KonfigModulu['dlazdice'] = {}
      let n = 0
      for (const krok of def.kroky) {
        for (const dl of krok.dlazdice) {
          if (nahodne() < 0.3) continue
          const vyskyty: Vyskyt[] = []
          for (let i = 0; i < 1 + Math.floor(nahodne() * 2); i++) {
            const kusy = Object.fromEntries(kody.filter(() => nahodne() < 0.3).map((kod) => [kod, 1 + Math.floor(nahodne() * 3)]))
            const parametre: Vyskyt['parametre'] = {}
            for (const p of dl.parametre) if ('volby' in p) parametre[p.id] = p.volby[Math.floor(nahodne() * p.volby.length)]!.id
            const sucasti = Object.fromEntries(dl.sucasti.filter(() => nahodne() < 0.3).map((s) => [s.id, { zapnuta: nahodne() < 0.5 }]))
            vyskyty.push(vec(`n${++n}`, kusy, Math.floor(nahodne() * 2), { parametre, sucasti, vlastne: dl.mnozstvo.druh === 'rucne' ? String(Math.floor(nahodne() * 50)) : null }))
          }
          dlazdice[dl.id] = { zapnuta: nahodne() < 0.9, vyskyty }
        }
      }
      const vstup = prazdnyKonfig03({ dlazdice })
      const g = gen(vstup)
      expect(g.chyby).toEqual([])
      const prehodene = { ...vstup, dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, s]) => [id, { ...s, vyskyty: s.vyskyty.map((v) => ({ ...v, rozmiestnenie: v.rozmiestnenie && { ...v.rozmiestnenie, miestnosti: Object.fromEntries(Object.entries(v.rozmiestnenie.miestnosti).reverse()) } })) }])) }
      expect(JSON.stringify(gen(prehodene))).toBe(JSON.stringify(g))
      for (const r of g.riadky) {
        expect(Number(r.mnozstvo)).toBeGreaterThan(0)
        if (r.dlazdica !== 'doprava') expect(Number.isInteger(Number(r.mnozstvo))).toBe(true)
      }
      const kluce = g.riadky.map((r) => r.konfigKluc)
      expect(new Set(kluce).size).toBe(kluce.length)
    }
  })
})
