/**
 * Generátor nad definíciou 13 Vstavaný nábytok (docs/KONFIGURATOR-VYROBKY.md §3.c, §3.d): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` + Chodba so značkou `chodba` (kontrolné sumy `K17/n5/sumy.mjs`) – rýchle štarty, klik na linku,
 * typické zostavenie, kontrola Excelu (13 výrobkov voľbou z cenníka firmy + montáž = 25 866,05 € ako vzorová zákazka),
 * odporúčanie montáže, prepnutie odhad ↔ výrobok, suma podľa výkresu, text výskytu do „Materiál / popis“, horné skrinky
 * (vypnuté, ručné množstvo), dĺžka 0, výrobok bez ceny, miesto prvého kusu a zákazka bez kuchyne / bez miestností.
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaVyrobkov, idKatalogu, konfigVyrobkov, miestnostiVyrobkov, prazdnyKonfigVyrobkov, PRIRAZKY_VYROBKOV, vecV, vstupVyrobkov, vyskytV } from '@/lib/testy/vyrobky'
import { POLOZKY_13, PRIKLADY_13 } from '@/lib/data/jadro/definicie/vstavany-nabytok'
import { prepniDlazdicu, pridajVlastnuVolbu, vlastnaVolba } from '@/lib/konfigurator/dynamicky/akcie'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, ParameterCeny } from './typy'
import { novyVyskyt, pridajZoStartu, startZOdporucania } from './volby'

const KOD = 'vstavany-nabytok'
const def = definiciaVyrobkov(KOD)
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVyrobkov()) => odhadVolieb({ ...vstupVyrobkov(KOD, k, m, def), prirazka: PRIRAZKY_VYROBKOV[KOD], sadzbaDph: '0.23' })
const start = (id: string, k: KonfigModulu = prazdnyKonfigVyrobkov(KOD), m: Miestnost[] = miestnostiVyrobkov()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, m, V, idVyskytov('s'))
const riadky = (k: KonfigModulu, m?: Miestnost[]) => odhad(k, m).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim])
const kontext = (m: Miestnost[] = miestnostiVyrobkov()) => ({ definicia: def, miestnosti: m, vypocet: V, noveId: idVyskytov('a') })

describe('zlatá sada 13 – rýchle štarty nad miestnosťami vzoru (§3.d)', () => {
  it('A „Kuchynská linka podľa dĺžky kuchyne“: dĺžka 3,4 m (dlhšia strana kuchyne) · 3 riadky = 3 672,00 € / 3', () => {
    const p = start('linka')
    expect(p.preskocene).toEqual([])
    expect(p.konfig.dlazdice.linka?.vyskyty.map((v) => [v.parametre.dlzka, v.rozmiestnenie])).toEqual([['3.4', { miestnosti: { m2: '1' }, inde: '0' }]])
    const o = odhad(p.konfig)
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([3, 0, '3672.00', '3060.00'])
    expect(riadky(p.konfig)).toEqual([
      ['Kuchynská linka na mieru – dolné skrinky – Kuchyňa', '3.4', 'bm', 'inherit'],
      ['Kuchynská linka na mieru – pracovná doska laminovaná – Kuchyňa', '3.4', 'bm', 'inherit'],
      ['Kuchynská linka na mieru – horné skrinky – Kuchyňa', '3.4', 'bm', 'inherit'],
    ])
    expect(o.kroky.kuchyna?.zaokruhlene).toBe('3672.00')
  })

  it('B „Vstavané skrine do spální a chodby“: Spálňa + Detská izba 4,8 bm · Chodba 2 bm × 780 = 5 304,00 € / 2', () => {
    const p = start('skrine')
    expect(p.preskocene).toEqual([])
    expect(riadky(p.konfig)).toEqual([
      ['Vstavaná skriňa na mieru – do stropu – Spálňa, Detská izba', '4.8', 'bm', 'inherit'],
      ['Vstavaná skriňa na mieru – do stropu – Chodba', '2', 'bm', 'inherit'],
    ])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([2, '5304.00', '4420.00'])
  })

  it('C „Kuchyňa, skrine a montáž“: linka 3,4 m + skrine + TV skrinka 2,4 bm + montáž 2 350 € = 12 622,00 € / 7', () => {
    const p = start('vsetko')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([7, 0, '12622.00', '10910.00'])
    expect(riadky(p.konfig).slice(5)).toEqual([
      ['Nízka skrinka na mieru – TV skrinka, komoda – Obývačka', '2.4', 'bm', 'inherit'],
      ['Montáž, vynáška a doprava', '1', 'set', 'own'],
    ])
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ kuchyna: '3672.00', skrine: '6600.00', montaz: '2350.00' })
  })

  it('odhady na tlačidlách: štarty 3 672 · 5 304 · 12 622 €, odporúčanie montáže „Pridať · 2 350 €“', () => {
    expect(def.rychleStarty.map((s) => odhad(start(s.id).konfig).predaj.zaokruhlene)).toEqual(['3672.00', '5304.00', '12622.00'])
    const o = def.kroky[2]!.odporucania[0]!
    const k = start('linka').konfig
    expect(platiStav(def, k, o.podmienka)).toBe(true)
    expect(platiStav(def, prazdnyKonfigVyrobkov(KOD), o.podmienka)).toBe(false)
    const s = pridajZoStartu(def, startZOdporucania(o), k, miestnostiVyrobkov(), V, idVyskytov('o'))
    expect(odhad(s.konfig).dlazdice.montaz?.zaokruhlene).toBe('2350.00')
    expect(platiStav(def, s.konfig, o.podmienka)).toBe(false)
  })
})

describe('zlatá sada 13 – stavy (§3.d)', () => {
  it('A0 klik na Kuchynskú linku: kus do Kuchyne, predvolená dĺžka 3 m = 3 240,00 € / 3', () => {
    const p = prepniDlazdicu(kontext(), prazdnyKonfigVyrobkov(KOD), 'linka')
    expect(p.konfig.dlazdice.linka?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m2: '1' }, inde: '0' })
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([3, '3240.00'])
    expect(o.generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['3', '3', '3'])
  })

  it('T1 linka 3,4 m, šatník do Spálne 2,8 m, komoda do Detskej izby 1,2 m a montáž = 8 854,00 € / 6', () => {
    const k = konfigVyrobkov(KOD, {
      linka: [vecV('l1', { m2: 1 }, { dlzka: '3.4' })],
      satnik: [vecV('s1', { m3: 1 }, { dlzka: '2.8' })],
      komoda: [vecV('k1', { m4: 1 }, { dlzka: '1.2' })],
      montaz: [vyskytV('mo')],
    })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([6, '8854.00', '7770.00'])
    expect(riadky(k).slice(3)).toEqual([
      ['Vstavaná skriňa na mieru – do stropu – Spálňa', '2.8', 'bm', 'inherit'],
      ['Nízka skrinka na mieru – TV skrinka, komoda – Detská izba', '1.2', 'bm', 'inherit'],
      ['Montáž, vynáška a doprava', '1', 'set', 'own'],
    ])
  })

  it('E kontrola Excelu: 13 výrobkov voľbou „z cenníka“ + montáž = 25 866,05 € / 14 (presne 25 866,052; náklad 21 946,71 = Excel)', () => {
    const k = konfigVyrobkov(KOD, {
      linka: [vecV('l1', { m2: 1 }, { ako: 'k02' }), vecV('l2', {}, { ako: 'k11' }, 1)],
      satnik: [vecV('s1', { m3: 1 }, { ako: 'k06' }), vecV('s2', { m4: 1 }, { ako: 'k15' })],
      chodbova: [vecV('c1', { m7: 1 }, { ako: 'k01' }), vecV('c2', {}, { ako: 'k09' }, 1)],
      tv: [vecV('t1', { m1: 1 }, { ako: 'k04' }), vecV('t2', {}, { ako: 'k14' }, 1)],
      komoda: [vecV('k1', { m3: 1 }, { ako: 'k19' })],
      toaletny: [vecV('to', { m3: 1 }, { ako: 'k07' })],
      zastena: [vecV('z1', { m3: 1 }, { ako: 'k16' }), vecV('z2', { m1: 1 }, { ako: 'k17' }), vecV('z3', { m4: 1 }, { ako: 'k18' })],
      montaz: [vyskytV('mo')],
    })
    const o = odhad(k)
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([14, 0, '25866.05', '21946.71'])
    expect(o.predaj.presne).toMatch(/^25866\.052/)
    expect(riadky(k).slice(0, 3)).toEqual([
      ['02_KUCHYNSKÁ LINKA – Kuchyňa', '1', 'ks', 'inherit'],
      ['11_KUCHYNSKÁ LINKA – Inde', '1', 'ks', 'inherit'],
      ['06_ŠATNÍKOVÁ SKRIŇA – Spálňa', '1', 'ks', 'inherit'],
    ])
    // 6 položiek Blanco (bez ceny, Excel ich nerátal) patria do 12 – definícia ich nepoužije
    expect(o.generovanie.riadky.every((r) => r.katalogPolozkaId !== null)).toBe(true)
  })
})

describe('13 – odhad ↔ výrobok, suma podľa výkresu, text do ponuky (§3.c)', () => {
  it('prepnutie odhad → 02_KUCHYNSKÁ LINKA: jeden riadok 1 ks × 4 799,448; návrat vráti odhad aj zadanú dĺžku', () => {
    const odhadL = konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { dlzka: '3.4' })] })
    const vyrobok = konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { dlzka: '3.4', ako: 'k02' })] })
    expect(riadky(vyrobok)).toEqual([['02_KUCHYNSKÁ LINKA – Kuchyňa', '1', 'ks', 'inherit']])
    expect(odhad(vyrobok).predaj.zaokruhlene).toBe('4799.45')
    expect(odhad(konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { dlzka: '3.4', ako: 'odhad' })] })).predaj.zaokruhlene).toBe(odhad(odhadL).predaj.zaokruhlene)
    // katalóg riadku = výrobok firmy; súčasti odhadu sú neuplatnené (ostanú v zozname)
    const g = generujModul(vstupVyrobkov(KOD, vyrobok))
    expect(g.riadky[0]?.katalogPolozkaId).toBe(idKatalogu(KOD, POLOZKY_13.k02))
    expect(g.vyskyty.l1?.sucasti.map((s) => [s.id, s.uplatnena])).toEqual([
      ['kus', true],
      ['dolne', false],
      ['doska', false],
      ['horne', false],
    ])
  })

  it('„+ suma podľa výkresu“: vlastná voľba „Linka podľa výkresu 02“ za 3 900 € – riadok so sumou pod kľúčom voľby, druhá linka s inou sumou', () => {
    const ako = def.kroky[0]!.dlazdice[0]!.parametre.find((p) => p.id === 'ako') as ParameterCeny
    const v1 = vlastnaVolba(ako, { nazov: 'Linka podľa výkresu 02', a: null, b: null, cena: '3900', percento: null, vyska: null }, 'v1')
    const v2 = vlastnaVolba(ako, { nazov: 'Linka podľa výkresu 11', a: null, b: null, cena: '3100', percento: null, vyska: null }, 'v2')
    if (!v1.ok || !v2.ok) throw new Error('vlastná voľba')
    expect(v1.volba.znacky).toEqual(['kus'])
    const zaklad = { snimka: undefined, prirazka: PRIRAZKY_VYROBKOV[KOD] }
    let k = konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }), vecV('l2', {}, {}, 1)] })
    k = pridajVlastnuVolbu(k, 'linka', 'ako', 'l1', v1.volba, v1.cena, zaklad)
    k = pridajVlastnuVolbu(k, 'linka', 'ako', 'l2', v2.volba, v2.cena, zaklad)
    const o = odhad(k)
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim, r.pevnaCena])).toEqual([
      ['Linka podľa výkresu 02 – Kuchyňa', '1', 'fixed', '3900'],
      ['Linka podľa výkresu 11 – Inde', '1', 'fixed', '3100'],
    ])
    expect(o.predaj.zaokruhlene).toBe('7000.00')
    expect(o.generovanie.vyskyty.l1?.sucasti[0]).toMatchObject({ klucCeny: 'linka.ako.x-v1', zdrojCeny: 'vlastna' })
  })

  it('„Materiál a dekor“ ide do „Materiál / popis“ riadkov výskytu a má prednosť pred popisom z cenníka; prázdny text = cenník', () => {
    const dekor = 'dolné skrinky Egger H3156, pracovná doska F041'
    const g = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { popis: dekor })] })))
    expect(g.riadky.map((r) => r.udaje?.popis)).toEqual([dekor, dekor, dekor])
    expect(g.vyskyty.l1?.kratko).toBe('Kuchyňa')
    const z = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { ako: 'k02', popis: '  ' })] })))
    expect(z.riadky[0]?.udaje?.popis).toMatch(/^ZÁSTENA EGGER F041/)
    const p = generujModul(vstupVyrobkov(KOD, konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { ako: 'k02', popis: 'dekor zákazky' })] })))
    expect(p.riadky[0]?.udaje?.popis).toBe('dekor zákazky')
  })
})

describe('13 – hraničné prípady (§2.6, §3.c)', () => {
  it('horné skrinky vypnuté = 2 riadky (+ 1 080,00 €); ručné množstvo horných ostáva pri zmene dĺžky', () => {
    const vypnute = konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, {}, 0, { sucasti: { horne: { zapnuta: false } } })] })
    const o = odhad(vypnute)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([2, '2160.00'])
    expect(o.generovanie.vyskyty.l1?.sucasti.find((s) => s.id === 'horne')).toMatchObject({ zapnuta: false, mnozstvo: '3' })
    const rucne = (dlzka: string) => konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { dlzka }, 0, { sucasti: { horne: { mnozstvo: '2' } } })] })
    expect(riadky(rucne('3.4')).map((r) => r[1])).toEqual(['3.4', '3.4', '2'])
    expect(riadky(rucne('4')).map((r) => r[1])).toEqual(['4', '4', '2'])
  })

  it('dĺžka 0 → výskyt bez riadku (dlaždica ostáva); dve linky = dva výskyty', () => {
    const k = konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }, { dlzka: '0' })] })
    const g = generujModul(vstupVyrobkov(KOD, k))
    expect([g.riadky, g.vyskyty.l1?.riadky]).toEqual([[], []])
    const dve = konfigVyrobkov(KOD, { linka: [vecV('l1', { m2: 1 }), vecV('l2', { m2: 1 }, { ako: 'k11' })] })
    expect(riadky(dve).map((r) => r[0])).toEqual([
      'Kuchynská linka na mieru – dolné skrinky – Kuchyňa',
      'Kuchynská linka na mieru – pracovná doska laminovaná – Kuchyňa',
      'Kuchynská linka na mieru – horné skrinky – Kuchyňa',
      '11_KUCHYNSKÁ LINKA – Kuchyňa',
    ])
  })

  it('toaletný stolík a zástena bez voľby: riadok „bez ceny“ (výrobok nie je predvolený); po výbere cena firmy', () => {
    const k = konfigVyrobkov(KOD, { toaletny: [vecV('t', { m3: 1 })], zastena: [vecV('z', { m3: 1 })] })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([2, 2, '0.00'])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.katalogPolozkaId, r.nakupMj])).toEqual([
      ['Toaletný stolík – Spálňa', null, null],
      ['Obkladová zástena – Spálňa', null, null],
    ])
    expect(odhad(konfigVyrobkov(KOD, { zastena: [vecV('z', { m3: 1 }, { ako: 'k18' })] })).predaj.zaokruhlene).toBe('901.07')
  })

  it('miesto prvého kusu: šatník, komoda, stolík → Spálňa (izba okrem obývačky a kuchyne); chodbová skriňa bez značky chodba → „Inde“', () => {
    const miesto = (id: string, m: Miestnost[] = miestnostiVyrobkov()) => {
      const dl = def.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === id)!
      return novyVyskyt(def, dl, prazdnyKonfigVyrobkov(KOD), m, V, { id: 'n', prvy: true }).rozmiestnenie
    }
    expect(['satnik', 'komoda', 'toaletny', 'zastena'].map((id) => miesto(id))).toEqual(Array(4).fill({ miestnosti: { m3: '1' }, inde: '0' }))
    expect(miesto('chodbova')).toEqual({ miestnosti: { m7: '1' }, inde: '0' })
    expect(miesto('chodbova', miestnostiVyrobkov(true))).toEqual({ miestnosti: {}, inde: '1' })
    expect(miesto('tv')).toEqual({ miestnosti: { m1: '1' }, inde: '0' })
  })

  it('zákazka bez kuchyne: štart A sa nepridá (veta „Zákazka nemá kuchyňu.“), linka klikom ide „Inde“; bez miestností všetko „Inde“', () => {
    const bezKuchyne = miestnostiVyrobkov().filter((m) => !m.znacky.includes('kuchyna'))
    const p = start('linka', prazdnyKonfigVyrobkov(KOD), bezKuchyne)
    expect([p.pridane, p.preskocene.map((x) => [x.dlazdica.id, x.dovod])]).toEqual([[], [['linka', 'bezMiesta']]])
    expect(def.rychleStarty[0]?.bezMiesta).toBe('Zákazka nemá kuchyňu.')
    const klik = prepniDlazdicu(kontext(bezKuchyne), prazdnyKonfigVyrobkov(KOD), 'linka').konfig
    expect(riadky(klik, bezKuchyne).map((r) => r[0])).toEqual([
      'Kuchynská linka na mieru – dolné skrinky – Inde',
      'Kuchynská linka na mieru – pracovná doska laminovaná – Inde',
      'Kuchynská linka na mieru – horné skrinky – Inde',
    ])
    // bez miestností: štarty s výberom nemajú kam, „všetko“ pridá iba montáž (podmienka kroku nesplnená → nič)
    expect(['linka', 'skrine', 'vsetko'].map((s) => start(s, prazdnyKonfigVyrobkov(KOD), []).pridane)).toEqual([[], [], []])
  })

  it('zaniknutá miestnosť: kus zo zaniknutej Spálne sa ráta pod „Inde“', () => {
    const k = konfigVyrobkov(KOD, { satnik: [vecV('s1', { m3: 1 })] })
    const g = generujModul(vstupVyrobkov(KOD, k, miestnostiVyrobkov().filter((m) => m.kod !== 'm3')))
    expect(g.riadky.map((r) => r.predmet)).toEqual([`${PRIKLADY_13.skrina} – Inde`])
    expect(g.vyskyty.s1?.inde).toEqual({ kusy: '1', zOdobratych: '1' })
  })
})
