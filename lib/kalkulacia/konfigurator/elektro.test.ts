/**
 * Generátor nad definíciou 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.6, §3.7 bod 2): zlatá sada
 * ukážky na cent – každý súčet na kus, rozvádzač, prívod, pomocný materiál, tri rýchle štarty (Kompletná 2 969,40 € /
 * 34 položiek so sumami sekcií a krokov, Iba výmena 451,69 € / 8, Kuchyňa 717,73 € / 21) nad miestnosťami šablóny
 * po seede. Ceny = snímka cenníka vzoru (prirážka modulu 10 %, 8 položiek s vlastnou cenou a 5 „príkladov“ × 1,38 ako
 * riadky `own`).
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia04, konfig04, miestnostiSablony04, prazdnyKonfig04, PRIRAZKA_04, vec04, vstup04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import { vypocitajModul } from '../modul'
import type { Miestnost } from '../typy'
import { delitelSucasti, generujModul, jePridana, jeVecVMriezke, kratSucasti, nicNiePridane, platiStav, pridaneVyskyty } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { modulZGenerovania, odhadVolieb } from './odhad'
import type { KonfigModulu, Sucast, Vyskyt } from './typy'
import { pridajZoStartu } from './volby'
import { castiRiadkov } from './zlucenie'

const def = definicia04()
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiSablony04()) => odhadVolieb({ ...vstup04(k, m, def), prirazka: PRIRAZKA_04, sadzbaDph: '0.23' })
const suma = (k: KonfigModulu, m?: Miestnost[]) => odhad(k, m).predaj.zaokruhlene
/** Jeden kus veci v miestnosti m1 s voľbami. */
const kus = (dlazdica: string, parametre: Vyskyt['parametre'] = {}, kod = 'm1') => konfig04({ [dlazdica]: [vec04('v1', { [kod]: 1 }, 0, { parametre })] })
const start = (id: string, m: Miestnost[] = miestnostiSablony04()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfig04(), m, V, idVyskytov('s'))

describe('zlatá sada 04 – súčty na kus (§3.6)', () => {
  it('zásuvka 29,74 / 23,14 / 10,71', () => {
    expect(suma(kus('zasuvky'))).toBe('29.74')
    expect(suma(kus('zasuvky', { stena: 'sdk' }))).toBe('23.14')
    expect(suma(kus('zasuvky', { co: 'vymena' }))).toBe('10.71')
  })

  it('vypínač 26,60 / 27,98 / 27,22 / 28,93; výmena 10,92 / 12,30 / 11,54 / 13,25; sadrokartón o 6,60 menej', () => {
    expect(['c1', 'c5', 'c6', 'c66'].map((t) => suma(kus('vypinace', { typ: t })))).toEqual(['26.60', '27.98', '27.22', '28.93'])
    expect(['c1', 'c5', 'c6', 'c66'].map((t) => suma(kus('vypinace', { typ: t, co: 'vymena' })))).toEqual(['10.92', '12.30', '11.54', '13.25'])
    expect(suma(kus('vypinace', { stena: 'sdk' }))).toBe('20.00')
  })

  it('svetlo 22,83 / 19,20 / 4,68; internet 67,87 (sdk 61,27)', () => {
    expect(['strop', 'zaves', 'nast', 'pris', 'bez'].map((t) => suma(kus('svetla', { svietidlo: t })))).toEqual(['22.83', '22.83', '19.20', '19.20', '4.68'])
    expect(suma(kus('internet'))).toBe('67.87')
    expect(suma(kus('internet', { stena: 'sdk' }))).toBe('61.27')
  })

  it('spotrebiče: doska 77,11 · ventilátor 21,62 · LED 24,20 · TV 14,98 + krytka bez ceny', () => {
    expect(suma(kus('doska', {}, 'm2'))).toBe('77.11')
    expect(suma(kus('ventilator', {}, 'm5'))).toBe('21.62')
    expect(suma(kus('led', {}, 'm2'))).toBe('24.20')
    const tv = odhad(kus('tv'))
    expect([tv.predaj.zaokruhlene, tv.bezCeny, tv.pocetRiadkov]).toEqual(['14.98', 1, 5])
  })

  it('rozvádzač 25 / 16 = 443,08, 0 / 0 = 405,68, 7 / 3 = 416,90; prívod 310,75; pospojovanie 16,50; pomocný 40 krabíc 44,46, bez krabíc 29,37', () => {
    const rozv = (zas: number, sv: number) => konfig04({ zasuvky: [vec04('z', zas ? { m1: zas } : {}, 0, { parametre: { co: 'vymena' } })], svetla: [vec04('s', sv ? { m1: sv } : {}, 0, { parametre: { svietidlo: 'bez' } })], rozvadzac: [vypinac04('r')] })
    const sumaDlazdice = (k: KonfigModulu, id: string) => odhad(k).dlazdice[id]?.zaokruhlene
    expect(sumaDlazdice(rozv(25, 16), 'rozvadzac')).toBe('443.08')
    expect(sumaDlazdice(rozv(0, 0), 'rozvadzac')).toBe('405.68')
    expect(sumaDlazdice(rozv(7, 3), 'rozvadzac')).toBe('416.90')
    expect(suma(konfig04({ privod: [vypinac04('p')] }))).toBe('310.75')
    expect(suma(konfig04({ pospojovanie: [vypinac04('p')] }))).toBe('16.50')
    // 40 krabíc = 25 zásuviek + 12 vypínačov + 3 internet (nový vývod) → 14 sadier
    const krabice = konfig04({ zasuvky: [vec04('z', { m1: 25 })], vypinace: [vec04('v', { m1: 12 })], internet: [vec04('i', { m1: 3 })], pomocny: [vypinac04('p')] })
    expect(sumaDlazdice(krabice, 'pomocny')).toBe('44.46')
    expect(suma(konfig04({ pomocny: [vypinac04('p')] }))).toBe('29.37')
  })
})

describe('zlatá sada 04 – rýchle štarty nad miestnosťami šablóny (§3.6)', () => {
  it('Kompletná: 2 969,40 € / 34 položiek; sekcie a kroky; presne 2 969,4041', () => {
    const p = start('kompletna')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([34, 0, '2969.40'])
    // presne 2 969,4041 (ukážka v desaťtisícinách); prirážky na 10 miest odchýlia až o 2e-9
    expect(o.predaj.presne).toMatch(/^2969\.404100/)
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({
      miestnosti: '1631.56',
      rozvadzac: '462.88',
      sekanie: '764.50',
      zaver: '110.46',
    })
    expect(o.dlazdice).toMatchObject({ zasuvky: { zaokruhlene: '743.57' }, vypinace: { zaokruhlene: '319.18' }, svetla: { zaokruhlene: '365.20' }, internet: { zaokruhlene: '203.62' } })
    // sekcie zo zlúčených riadkov (engine nad riadkami zákazky)
    const m = vypocitajModul(modulZGenerovania(o.generovanie, PRIRAZKA_04), { vymery: null, sadzbaDph: '0' })
    const poSekciach = new Map<string, number>()
    for (const r of o.generovanie.riadky) poSekciach.set(r.sekcia, (poSekciach.get(r.sekcia) ?? 0) + Number(m.polozky[r.konfigKluc]!.predaj))
    expect(Object.fromEntries([...poSekciach].map(([s, x]) => [s, x.toFixed(2)]))).toEqual({
      'Elektroinštalačný materiál': '369.62',
      'Rozvádzač': '185.68',
      'Zásuvky a vypínače': '271.41',
      'Elektromontážne práce': '1852.29',
      'Montáž svietidiel a pripojenie iných spotrebičov': '290.40',
    })
    // 34 zlúčených riadkov – časti spolu = zlúčené riadky
    expect(castiRiadkov(o.generovanie).length).toBeGreaterThan(34)
  })

  it('Iba výmena: 451,69 € / 8 (rámček zlúčený zo zásuviek a vypínačov 37 ks)', () => {
    const o = odhad(start('vymena').konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([8, 0, '451.69'])
    const ramcek = o.generovanie.riadky.find((r) => r.predmet === 'Rámček 1-násobný')
    expect(ramcek?.mnozstvo).toBe('37')
  })

  it('Kuchyňa: 717,73 € / 21', () => {
    const o = odhad(start('kuchyna').konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([21, 0, '717.73'])
  })
})

const gen = (k: KonfigModulu, m: Miestnost[] = miestnostiSablony04(), d = def) => generujModul(vstup04(k, m, d))
const riadokPolozky = (g: ReturnType<typeof gen>, nazov: string) => g.riadky.find((r) => r.predmet === nazov)

describe('deliteľ a riadky so značkou (§3.2, §3.7 bod 3)', () => {
  const rozv = (zasuvky: number, sucasti: Vyskyt['sucasti'] = {}) => konfig04({ zasuvky: zasuvky ? [vec04('z', { m1: zasuvky })] : [vec04('z', {})], rozvadzac: [vypinac04('r', { sucasti })] })

  it('ističe ⌈N ÷ 4⌉ nahor: 25 → 7, 29 → 8, deliteľ prepísaný na 5 pri 29 → 6 („upravené · pôvodne 4“), 0 → bez riadku', () => {
    expect(riadokPolozky(gen(rozv(25)), 'B16')?.mnozstvo).toBe('7')
    expect(riadokPolozky(gen(rozv(29)), 'B16')?.mnozstvo).toBe('8')
    const g = gen(rozv(29, { b16: { delitel: '5' } }))
    expect(riadokPolozky(g, 'B16')?.mnozstvo).toBe('6')
    const b16 = g.vyskyty.r!.sucasti.find((s) => s.id === 'b16')!
    expect(b16.zDlazdic).toMatchObject({ pocet: '29', delitel: { hodnota: '5', povodne: '4', upravene: true } })
    expect(b16.zDlazdic?.zRiadkov).toBeUndefined()
    expect(gen(rozv(29)).vyskyty.r!.sucasti.find((s) => s.id === 'b16')!.zDlazdic?.delitel).toEqual({ hodnota: '4', povodne: '4', upravene: false })
    const nula = gen(rozv(0))
    expect(riadokPolozky(nula, 'B16')).toBeUndefined()
    expect(nula.vyskyty.r!.sucasti.find((s) => s.id === 'b16')).toMatchObject({ mnozstvo: '0', zDlazdic: { pocet: '0' } })
    // ručné množstvo súčasti s deliteľom sa neuplatní (v zákazke sa mení deliteľ, nie celé množstvo)
    expect(riadokPolozky(gen(rozv(25, { b16: { mnozstvo: '99' } })), 'B16')?.mnozstvo).toBe('7')
    // neupraviteľná súčasť: deliteľ zo zákazky sa neuplatní
    const pevne = definicia04()
    const b = pevne.kroky[2]!.dlazdice[0]!.sucasti.find((s) => s.id === 'b16')!
    b.upravitelna = false
    expect(riadokPolozky(gen(rozv(29, { b16: { delitel: '5' } }), undefined, pevne), 'B16')?.mnozstvo).toBe('8')
  })

  it('sadra z krabíc, ktoré naozaj vznikli: 40 krabíc → 14, iba výmena → 0, vypnutá krabica → 0; rozpis po dlaždiciach', () => {
    const k = (co: string, sucasti: Vyskyt['sucasti'] = {}) =>
      konfig04({
        zasuvky: [vec04('z', { m1: 25 }, 0, { parametre: { co }, sucasti })],
        vypinace: [vec04('v', { m1: 12 }, 0, { parametre: { co }, sucasti })],
        internet: [vec04('i', { m1: 3 }, 0, { sucasti })],
        pomocny: [vypinac04('p')],
      })
    const g = gen(k('novy'))
    expect(riadokPolozky(g, 'sádra inštalatérska')?.mnozstvo).toBe('14')
    expect(g.vyskyty.p!.sucasti.find((s) => s.id === 'sadra')!.zDlazdic).toEqual({
      pocet: '40',
      tvary: ['krabica', 'krabice', 'krabíc'],
      dlazdice: [
        { id: 'zasuvky', nazov: 'Zásuvky', pocet: '25' },
        { id: 'vypinace', nazov: 'Vypínače', pocet: '12' },
        { id: 'internet', nazov: 'Internet', pocet: '3' },
        { id: 'tv', nazov: 'TV zásuvka', pocet: '0' },
      ],
      delitel: { hodnota: '3', povodne: '3', upravene: false },
      zRiadkov: true,
    })
    // výmena prístroja krabicu nemá – internet (bez podmienky) ostáva 3 → 1 sadra
    expect(riadokPolozky(gen(k('vymena')), 'sádra inštalatérska')?.mnozstvo).toBe('1')
    expect(riadokPolozky(gen(k('novy', { krabica: { zapnuta: false } })), 'sádra inštalatérska')).toBeUndefined()
    // deliteľ sadry prepísaný na 4 → ⌈40 / 4⌉ = 10
    expect(riadokPolozky(gen({ ...k('novy'), dlazdice: { ...k('novy').dlazdice, pomocny: { zapnuta: true, vyskyty: [vypinac04('p', { sucasti: { sadra: { delitel: '4' } } })] } } }), 'sádra inštalatérska')?.mnozstvo).toBe('10')
  })

  it('poradie krokov nerozhoduje; súčasť „z riadkov“ do N nevstupuje; skrytá dlaždica bez kusov a vlastná položka sa v rozpise nerátajú', () => {
    const k = konfig04(
      { zasuvky: [vec04('z', { m1: 4 })], pomocny: [vypinac04('p')], 'x-1': [vypinac04('x', { kusy: '2' })] },
      { vlastneDlazdice: [{ id: 'x-1', krok: 'zaver', nazov: 'Vlastná', mj: 'ks', katalog: null, mnozstvo: 'kusy' }] },
    )
    const otocena = definicia04()
    otocena.kroky = [...otocena.kroky].reverse()
    expect(riadokPolozky(gen(k, undefined, otocena), 'sádra inštalatérska')?.mnozstvo).toBe('2')
    const sama = definicia04()
    const pomocny = sama.kroky[4]!.dlazdice[0]!
    pomocny.sucasti = pomocny.sucasti.map((s) => (s.id === 'sadra' ? { ...s, znacky: ['krabica'] } : s))
    sama.kroky[1]!.dlazdice = sama.kroky[1]!.dlazdice.map((dl) => (dl.id === 'tv' ? { ...dl, skryta: true } : dl))
    const g = gen(k, undefined, sama)
    expect(riadokPolozky(g, 'sádra inštalatérska')?.mnozstvo).toBe('2')
    expect(g.vyskyty.p!.sucasti.find((s) => s.id === 'sadra')!.zDlazdic?.dlazdice.map((x) => x.id)).toEqual(['zasuvky', 'vypinace', 'internet', 'pomocny'])
  })
})

describe('množstvo na kus v zákazke (§2.3 R4)', () => {
  it('číslo pravidla súčasti: zákazka (iba upraviteľná) → definícia; súčasť bez čísla null', () => {
    const kabel: Pick<Sucast, 'mnozstvo' | 'upravitelna'> = { mnozstvo: { druh: 'hlavne', krat: '4' }, upravitelna: true }
    const b16: Pick<Sucast, 'mnozstvo' | 'upravitelna'> = { mnozstvo: { druh: 'kusyDlazdic', znacka: 'z', tvary: ['a', 'b', 'c'], delitel: '4' }, upravitelna: true }
    expect([kratSucasti(kabel, { krat: '5' }), kratSucasti(kabel, undefined), kratSucasti({ ...kabel, upravitelna: false }, { krat: '5' })]).toEqual(['5', '4', '4'])
    expect([kratSucasti({ mnozstvo: { druh: 'hlavne' }, upravitelna: true }, { krat: '5' }), kratSucasti(b16, { krat: '5' })]).toEqual([null, null])
    expect([delitelSucasti(b16, { delitel: '5' }), delitelSucasti(b16, {}), delitelSucasti({ ...b16, upravitelna: false }, { delitel: '5' })]).toEqual(['5', '4', '4'])
    expect([delitelSucasti(kabel, { delitel: '5' }), delitelSucasti({ mnozstvo: { druh: 'kusyDlazdic', znacka: 'z', tvary: ['a', 'b', 'c'] }, upravitelna: true }, { delitel: '5' })]).toEqual([null, null])
  })

  it('„5 m na kus“: zásuvka 31,28 € („upravené · pôvodne 4“); bez prepisu 4; neupraviteľná súčasť naKus nemá; ručné množstvo sa pri čísle na kus neuplatní', () => {
    expect(suma(konfig04({ zasuvky: [vec04('v1', { m1: 1 }, 0, { sucasti: { kabel: { krat: '5' } } })] }))).toBe('31.28')
    const g = gen(konfig04({ zasuvky: [vec04('v1', { m1: 25 }, 0, { sucasti: { kabel: { krat: '5', mnozstvo: '3' } } })], rozvadzac: [vypinac04('r')] }))
    expect(g.vyskyty.v1!.sucasti.find((s) => s.id === 'kabel')).toMatchObject({ mnozstvo: '125', rucne: false, naKus: { krat: '5', povodne: '4', upravene: true } })
    expect(riadokPolozky(g, 'CYKY 3Cx2,5')?.mnozstvo).toBe('125')
    expect(gen(kus('zasuvky')).vyskyty.v1!.sucasti.find((s) => s.id === 'kabel')?.naKus).toEqual({ krat: '4', povodne: '4', upravene: false })
    expect(g.vyskyty.r!.sucasti.find((s) => s.id === 'nzb')?.naKus).toBeUndefined()
    expect(g.vyskyty.r!.sucasti.find((s) => s.id === 'rcd')?.naKus).toEqual({ krat: '2', povodne: '2', upravene: false })
  })
})

describe('pridaná vec v mriežke a podmienka nad voľbou výskytu (§4.3, §2.3)', () => {
  const novyVyvod = def.kroky[2]!.odporucania[0]!.podmienka
  it('prázdny stĺpec nie je nič pridané; odporúčanie rozvádzača iba pri novom vývode (nie pri samej výmene prístroja)', () => {
    const prazdne = konfig04({ zasuvky: [vec04('z', {})], svetla: [vec04('s', {})] })
    expect(jePridana(def, prazdne, 'zasuvky')).toBe(false)
    expect(nicNiePridane(def, prazdne)).toBe(true)
    expect(platiStav(def, prazdne, { krok: 'miestnosti' })).toBe(false)
    expect(platiStav(def, prazdne, novyVyvod)).toBe(false)
    // generuje sa (pripravený výskyt, q = 0, žiadny riadok)
    expect(gen(prazdne).vyskyty.z).toMatchObject({ mnozstvo: '0', riadky: [] })
    const vymena = konfig04({ zasuvky: [vec04('z', { m1: 3 }, 0, { parametre: { co: 'vymena' } })] })
    expect(platiStav(def, vymena, novyVyvod)).toBe(false)
    expect(platiStav(def, vymena, { krok: 'miestnosti' })).toBe(true)
    expect(nicNiePridane(def, vymena)).toBe(false)
    const novy = konfig04({ zasuvky: [vec04('z', { m1: 3 }, 0, { parametre: { co: 'vymena' } }), vec04('z2', { m2: 1 })] })
    expect(platiStav(def, novy, novyVyvod)).toBe(true)
    expect(pridaneVyskyty(def, novy, 'zasuvky').map((v) => v.id)).toEqual(['z', 'z2'])
    // výskyt bez kusu podmienku `ak` nesplní; podmienka nad voľbami bez vlastných volieb v konfigu (paleta)
    const prazdnyNovy = konfig04({ zasuvky: [vec04('z', { m1: 3 }, 0, { parametre: { co: 'vymena' } }), vec04('z2', {})] })
    expect(platiStav(def, prazdnyNovy, novyVyvod)).toBe(false)
    expect(platiStav(def, { dlazdice: novy.dlazdice, vlastneDlazdice: [] }, novyVyvod)).toBe(true)
    // svetlo (bez `ak`) s kusom = nový vývod; vypnutá vec nie je pridaná
    expect(platiStav(def, konfig04({ svetla: [vec04('s', { m1: 1 })] }), novyVyvod)).toBe(true)
    expect(jePridana(def, { dlazdice: { svetla: { zapnuta: false, vyskyty: [vec04('s', { m1: 1 })] } } }, 'svetla')).toBe(false)
    // mimo mriežky (TV zásuvka v Spotrebičoch) výskyt bez kusu ostáva „pridaný“ ako v 03
    expect(jePridana(def, konfig04({ tv: [vec04('t', {})] }), 'tv')).toBe(true)
    expect(jeVecVMriezke(def, 'tv')).toBe(false)
    expect(jeVecVMriezke(def, 'zasuvky')).toBe(true)
  })
})

describe('determinizmus a náhodné voľby 04 (§3.7 bod 7)', () => {
  it('prázdne výskyty, zaniknuté kódy, prepis na kus a deliteľa: zhodný JSON, bez chýb, riadky > 0, kľúče jedinečné, Σ častí = zlúčený riadok', () => {
    let seed = 20261126
    const nahodne = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const kody = [...miestnostiSablony04().map((m) => m.kod), 'm8', 'm9']
    for (let beh = 0; beh < 30; beh++) {
      const dlazdice: KonfigModulu['dlazdice'] = {}
      let n = 0
      for (const krok of def.kroky) {
        for (const dl of krok.dlazdice) {
          if (nahodne() < 0.3) continue
          const vyskyty: Vyskyt[] = []
          for (let i = 0; i < 1 + Math.floor(nahodne() * 2); i++) {
            const kusy = Object.fromEntries(kody.filter(() => nahodne() < 0.3).map((kod) => [kod, 1 + Math.floor(nahodne() * 9)]))
            const parametre: Vyskyt['parametre'] = {}
            for (const p of dl.parametre) if ('volby' in p) parametre[p.id] = p.volby[Math.floor(nahodne() * p.volby.length)]!.id
            const sucasti: Vyskyt['sucasti'] = {}
            for (const s of dl.sucasti) {
              const r = nahodne()
              if (r < 0.15) sucasti[s.id] = { zapnuta: false }
              else if (r < 0.3) sucasti[s.id] = { krat: String(1 + Math.floor(nahodne() * 9)), delitel: String(1 + Math.floor(nahodne() * 9)) }
            }
            const id = `n${beh}-${++n}`
            vyskyty.push(dl.mnozstvo.druh === 'kusyVMiestnostiach' ? vec04(id, kusy, Math.floor(nahodne() * 2), { parametre, sucasti }) : vypinac04(id, { parametre, sucasti, vlastne: dl.mnozstvo.druh === 'rucne' ? String(Math.floor(nahodne() * 5)) : null }))
          }
          dlazdice[dl.id] = { zapnuta: nahodne() < 0.9, vyskyty }
        }
      }
      const k = prazdnyKonfig04({ dlazdice })
      const g = gen(k)
      expect(g.chyby).toEqual([])
      expect(JSON.stringify(gen(structuredClone(k)))).toBe(JSON.stringify(g))
      const kluce = g.riadky.map((r) => r.konfigKluc)
      expect(new Set(kluce).size).toBe(kluce.length)
      for (const r of g.riadky) {
        expect(Number(r.mnozstvo)).toBeGreaterThan(0)
        if (r.zlozenie) expect(r.zlozenie.reduce((s, c) => s + Number(c.mnozstvo), 0)).toBeCloseTo(Number(r.mnozstvo), 6)
      }
      const o = odhad(k)
      const casti = Object.values(o.kroky).reduce((s, x) => s + Number(x.presne), 0)
      expect(casti).toBeCloseTo(Number(o.predaj.presne), 6)
    }
  })
})
