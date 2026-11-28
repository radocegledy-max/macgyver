/**
 * Schopnosti jadra kola k17 v generátore a pomocníkoch volieb (docs/KOLO-K17.md U2, U3, U6, U8, U9, U13, U14) nad
 * malou testovacou definíciou `lib/testy/jadro-k17.ts`. Výstup 01 – 05 strážia snímky a zlaté sady (bez zmeny).
 */
import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterCislo, VolbaCeny, Vyskyt } from './typy'
import { zdrojeDefinicie, zdrojeMaterialu } from './praca'
import { generujModul } from './generuj'
import { miestoKusu, rozdelenieNavrhu, splnaMiesto } from './kusy'
import { rovnakaMjKonfiguratora, sucetMnozstiev, sucetRiadkovVMj } from './sucty'
import { konfigZRychlehoStartu, navrhMnozstva, pridajZoStartu } from './volby'
import { novaPolozka } from '@/lib/testy/tvorba'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definiciaK17, konfigK17, vecK17, vstupK17, vyskytK17 } from '@/lib/testy/jadro-k17'

const M = miestnostiVzoru()
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica
const riadok = (g: ReturnType<typeof generujModul>, kluc: string) => g.riadky.find((r) => r.konfigKluc === kluc)

/** Testovacia definícia, v ktorej dlažba a obklad rátajú m² z vlastných miestností (bez plôch práce 01). */
function zMiestnosti(): DefiniciaKonfiguratora {
  const d = definiciaK17()
  for (const id of ['dlazba', 'obklad']) {
    const x = dl(d, id)
    x.mnozstvo = { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'ziadne' }, odhadPriVlastnom: null }
  }
  return d
}

describe('U8 – „okrem“ pri mieste kusu a návrhu', () => {
  it('miesto so značkou bez značiek „okrem“ (Obývačka áno, Kuchyňa a Kúpeľňa nie); bez „okrem“ ako doteraz', () => {
    const k = { znacka: 'izba', okrem: ['mokra', 'kuchyna'] }
    expect(M.filter((m) => splnaMiesto(k, m)).map((m) => m.nazov)).toEqual(['Obývačka', 'Spálňa', 'Detská izba'])
    expect(M.filter((m) => splnaMiesto({ znacka: 'izba' }, m))).toHaveLength(6)
    expect(miestoKusu([k, { kazda: true }], M)).toBe('m1')
    expect(miestoKusu([k, { kazda: true }], M, new Set(['m1', 'm3', 'm4']))).toBe('m2')
  })

  it('návrh „Do každej izby“ bez kúpeľne, WC a kuchyne; bez „okrem“ šesť izieb', () => {
    const navrh = dl(definiciaK17(), 'klima').navrhMnozstva!
    expect(rozdelenieNavrhu(navrh, M)).toEqual({ m1: '1', m3: '1', m4: '1' })
    expect(navrhMnozstva(navrh, M)).toBe(3)
    expect(navrhMnozstva({ ...navrh, okrem: undefined }, M)).toBe(6)
    expect(navrhMnozstva({ text: 'x', velicina: 'miestnostiSoZnackou', znacka: null }, M)).toBe(7)
  })

  it('štart „podľa návrhu“ dá kusy iba do izieb bez „okrem“; nový výskyt dá prvý kus do Obývačky', () => {
    const d = definiciaK17({ rychleStarty: [{ id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'klima', miestnosti: null, parametre: {}, mnozstvo: { druh: 'navrh' } }] }] })
    const k = konfigZRychlehoStartu(d, d.rychleStarty[0]!, konfigK17(), M, vstupK17(konfigK17()).vypocet, idVyskytov())
    expect(k.dlazdice.klima?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '1', m3: '1', m4: '1' }, inde: '0' })
    const s = konfigZRychlehoStartu(d, { ...d.rychleStarty[0]!, vyskyty: [{ dlazdica: 'klima', miestnosti: null, parametre: {}, mnozstvo: null }] }, konfigK17(), M, vstupK17(konfigK17()).vypocet, idVyskytov())
    expect(s.dlazdice.klima?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '1' }, inde: '0' })
  })
})

describe('U9 – návrh do miestností s dverami', () => {
  it('1 kus do každej miestnosti s dverami; Kuchyňa bez dverí nie; so značkou iba so značkou (Chodba s 5 dverami bez izby nie)', () => {
    const m = M.map((x) => (x.nazov === 'Kuchyňa' ? { ...x, dvere: 0 } : x))
    const navrh = { text: 'x', velicina: 'miestnostiSDverami' as const, znacka: null }
    expect(rozdelenieNavrhu(navrh, m)).toEqual({ m1: '1', m3: '1', m4: '1', m5: '1', m6: '1', m7: '1' })
    expect(navrhMnozstva(navrh, m)).toBe(6)
    expect(rozdelenieNavrhu({ ...navrh, znacka: 'izba', okrem: ['mokra'] }, m)).toEqual({ m1: '1', m3: '1', m4: '1' })
  })

  it('štart „podľa návrhu“ bez miestnosti s dverami vec nepridá a povie „miestnosť s dverami“', () => {
    const d = definiciaK17()
    const start = { id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'zarubna', miestnosti: null, parametre: {}, mnozstvo: { druh: 'navrh' as const } }] }
    const bez = M.map((x) => ({ ...x, dvere: 0 }))
    const r = pridajZoStartu(d, start, konfigK17(), bez, vstupK17(konfigK17()).vypocet, idVyskytov())
    expect(r.pridane).toEqual([])
    expect(r.preskocene).toEqual([{ dlazdica: dl(d, 'zarubna'), dovod: 'bezMiesta', miesto: 'sDverami' }])
    const s = pridajZoStartu(d, start, konfigK17(), M, vstupK17(konfigK17()).vypocet, idVyskytov())
    expect(Object.keys(s.konfig.dlazdice.zarubna?.vyskyty[0]?.rozmiestnenie?.miestnosti ?? {})).toHaveLength(7)
  })
})

describe('U6 – násobok číselným parametrom výskytu', () => {
  const klima = (x: Record<string, string>, kusy: Record<string, number> = { m1: 1 }) => generujModul(vstupK17(konfigK17({ klima: [vecK17('k1', kusy, 0, { parametre: x })] })))

  it('rúry = kusy × dĺžka trasy (predvolená 5 m, zadaná 3,6 m); výsledok súčasti nesie parameter', () => {
    expect(riadok(klima({}), 'k1:rura')?.mnozstvo).toBe('5')
    const g = klima({ trasa: '3.6' }, { m1: 1, m3: 1 })
    expect(riadok(g, 'k1:rura')?.mnozstvo).toBe('7.2')
    expect(g.vyskyty.k1?.sucasti.find((s) => s.id === 'rura')?.zParametra).toEqual({ parameter: 'trasa', nazov: 'Dĺžka trasy', hodnota: '3.6', jednotka: 'm' })
    expect(g.vyskyty.k1?.sucasti.find((s) => s.id === 'jednotka')?.zParametra).toBeUndefined()
  })

  it('s množstvom na kus a deliteľom: ⌈r2(kusy × krat × dĺžka × (1 + rezerva)) ÷ deliteľ⌉; 0 m = bez riadku', () => {
    const d = definiciaK17()
    const rura = dl(d, 'klima').sucasti[1]!
    rura.mnozstvo = { druh: 'hlavne', zParametra: 'trasa', krat: '2', rezerva: '10', delitel: '3' }
    const g = generujModul(vstupK17(konfigK17({ klima: [vecK17('k1', { m1: 1 }, 0, { parametre: { trasa: '5' } })] }), undefined, d))
    // 1 × 2 × 5 = 10 → + 10 % = 11 → ⌈11 ÷ 3⌉ = 4
    expect(riadok(g, 'k1:rura')?.mnozstvo).toBe('4')
    expect(g.vyskyty.k1?.sucasti.find((s) => s.id === 'rura')?.zHlavneho).toMatchObject({ zaklad: '10', sRezervou: '11' })
    expect(riadok(klima({ trasa: '0' }), 'k1:rura')).toBeUndefined()
  })

  it('skrytý číselný parameter sa ráta svojou hodnotou; parameter, ktorý nie je číslo, dá 0', () => {
    const d = definiciaK17()
    const trasa = dl(d, 'klima').parametre[1] as ParameterCislo
    trasa.podmienka = { parameter: 'vykon', je: ['k50'] }
    expect(riadok(generujModul(vstupK17(konfigK17({ klima: [vecK17('k1', { m1: 1 }, 0, { parametre: { trasa: '4' } })] }), undefined, d)), 'k1:rura')?.mnozstvo).toBe('4')
    const zla = definiciaK17()
    ;(dl(zla, 'klima').sucasti[1]!.mnozstvo as { zParametra: string }).zParametra = 'vykon'
    const g = generujModul(vstupK17(konfigK17({ klima: [vecK17('k1', { m1: 1 })] }), undefined, zla))
    expect(riadok(g, 'k1:rura')).toBeUndefined()
    expect(g.vyskyty.k1?.sucasti.find((s) => s.id === 'rura')?.zParametra).toBeUndefined()
  })
})

describe('U3 – odvodené z viacerých dlaždíc a počet dverí', () => {
  it('silikón = počet miestností dlažby aj obkladu (bez duplicít); lišta = súčet dverí miestností dlažby', () => {
    const k = konfigK17({
      dlazba: [vyskytK17('d1', { miestnosti: ['m5', 'm6'] })],
      obklad: [vyskytK17('o1', { miestnosti: ['m5'] }), vyskytK17('o2', { miestnosti: ['m2'], vlastne: '3' })],
      silikon: [vyskytK17('s1')],
      lista: [vyskytK17('l1')],
    })
    const g = generujModul(vstupK17(k, undefined, zMiestnosti()))
    expect(g.vyskyty.s1?.mnozstvo).toBe('2')
    expect(g.vyskyty.s1?.miestnosti.map((m) => m.nazov)).toEqual(['Kúpeľňa', 'WC'])
    expect(g.vyskyty.l1?.mnozstvo).toBe('2')
    const chodba = generujModul(vstupK17({ ...k, dlazdice: { ...k.dlazdice, dlazba: { zapnuta: true, vyskyty: [vyskytK17('d1', { miestnosti: ['m7', 'm6'] })] } } }, undefined, zMiestnosti()))
    expect(chodba.vyskyty.l1?.mnozstvo).toBe('6')
    expect(chodba.vyskyty.l1?.miestnosti.map((m) => m.hodnota)).toEqual(['1', '5'])
    expect(chodba.vyskyty.s1?.mnozstvo).toBe('3')
  })
})

describe('U2 – balenie výskytu', () => {
  const dlazba = (x: Partial<Parameters<typeof vyskytK17>[1]> = {}, konfig = {}) =>
    generujModul(vstupK17(konfigK17({ dlazba: [vyskytK17('d1', { miestnosti: ['m5', 'm6'], parametre: { vyrobok: 'd60' }, ...x })] }, konfig), undefined, zMiestnosti()))

  it('5,67 m² + 10 % = 6,24 → 6 balení po 1,08 = 6,48 m²; rezerva 0 % 5,67 → 6,48', () => {
    const g = dlazba()
    expect(riadok(g, 'd1:hl')?.mnozstvo).toBe('6.48')
    expect(g.vyskyty.d1?.balenie).toEqual({ balenie: '1.08', pocet: '6', pred: '6.24' })
    expect(g.vyskyty.d1?.rezerva).toEqual({ percento: '10', zaklad: '5.67' })
    expect(riadok(dlazba({ parametre: { vyrobok: 'd60', rezerva: 'r0' } }), 'd1:hl')?.mnozstvo).toBe('6.48')
  })

  it('bez balenia m² na 2 miesta; vlastná voľba s balením 1,44; vlastné množstvo sa nebalí', () => {
    const d = zMiestnosti()
    delete ((dl(d, 'dlazba').parametre[0] as ParameterCeny).volby[0] as VolbaCeny).balenie
    const bez = generujModul(vstupK17(konfigK17({ dlazba: [vyskytK17('d1', { miestnosti: ['m5', 'm6'] })] }), undefined, d))
    expect(riadok(bez, 'd1:hl')?.mnozstvo).toBe('6.24')
    expect(bez.vyskyty.d1?.balenie).toBeUndefined()
    const vlastna: VolbaCeny = { id: 'x-1', nazov: 'Iná dlažba', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null, balenie: '1.44' }
    const g = dlazba({ parametre: { vyrobok: 'x-1' } }, { vlastneVolby: { 'dlazba.vyrobok': [vlastna] } })
    // 6,24 ÷ 1,44 = 4,33 → 5 balení → 7,20 m²
    expect(riadok(g, 'd1:hl')?.mnozstvo).toBe('7.2')
    expect(g.vyskyty.d1?.balenie).toEqual({ balenie: '1.44', pocet: '5', pred: '6.24' })
    expect(riadok(dlazba({ vlastne: '6' }), 'd1:hl')?.mnozstvo).toBe('6')
  })

  it('škárovacia hmota ráta m² po baleniach (⌈(6,48 + 1,44) ÷ 15⌉ = 1)', () => {
    const g = generujModul(
      vstupK17(konfigK17({ dlazba: [vyskytK17('d1', { miestnosti: ['m5', 'm6'] })], obklad: [vyskytK17('o1', { miestnosti: ['m6'], parametre: { vyrobok: 'o120' } })], skarovacia: [vyskytK17('h1')] }), undefined, zMiestnosti()),
    )
    // obklad 1,35 + 10 % = 1,49 → 2 × 1,44 = 2,88; spolu 6,48 + 2,88 = 9,36 → 1 balenie
    expect(g.vyskyty.o1?.mnozstvo).toBe('2.88')
    expect(riadok(g, 'h1:hmota')?.mnozstvo).toBe('1')
    expect(g.vyskyty.h1?.sucasti[0]?.zDlazdic?.pocet).toBe('9.36')
  })
})

describe('U13 – text výskytu do údajov riadku', () => {
  const umyvadlo = (parametre: Record<string, string>, konfig = {}, d = definiciaK17()) =>
    generujModul(vstupK17(konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 }, 0, { parametre })] }, konfig), undefined, d))

  it('neprázdny orezaný text ide do „popis“ iba riadku súčasti z `sucasti`; krátky popis ho vynechá', () => {
    const g = umyvadlo({ dekor: '  biela lesk ' })
    expect(riadok(g, 'u1:umyvadlo')?.udaje).toEqual({ popis: 'biela lesk' })
    expect(riadok(g, 'u1:bateria')?.udaje).toBeUndefined()
    expect(g.vyskyty.u1?.kratko).not.toContain('biela')
    expect(riadok(umyvadlo({ dekor: '  ' }), 'u1:umyvadlo')?.udaje).toBeUndefined()
  })

  it('bez `sucasti` do hlavného riadku aj všetkých súčastí; prednosť pred údajom z cenníka; skrytý parameter nič', () => {
    const d = definiciaK17()
    const u = dl(d, 'umyvadlo')
    const dekor = u.parametre[2] as Extract<(typeof u.parametre)[number], { typ: 'text' }>
    dekor.udaj = { pole: 'popis' }
    const ceny = { ...konfigK17().ceny }
    const kat = (u.sucasti[1]!.cena as { katalog: string }).katalog
    ceny[kat] = { ...ceny[kat]!, udaje: { popis: 'z cenníka', vyrobca: 'Grohe' } }
    const g = umyvadlo({ dekor: 'chróm' }, { ceny }, d)
    expect(riadok(g, 'u1:bateria')?.udaje).toEqual({ popis: 'chróm', vyrobca: 'Grohe' })
    expect(riadok(g, 'u1:umyvadlo')?.udaje).toEqual({ popis: 'chróm' })
    dekor.podmienka = { parameter: 'bat', je: ['podom'] }
    expect(riadok(umyvadlo({ dekor: 'chróm' }, { ceny }, d), 'u1:bateria')?.udaje).toEqual({ popis: 'z cenníka', vyrobca: 'Grohe' })
  })

  it('bez `udajeDoRiadku` iba text výskytu (údaje cenníka nie)', () => {
    const d = definiciaK17({ udajeDoRiadku: false })
    ;(dl(d, 'umyvadlo').parametre[2] as { udaj?: unknown }).udaj = { pole: 'vyrobca' }
    const g = umyvadlo({ dekor: 'Laufen' }, {}, d)
    expect(riadok(g, 'u1:bateria')?.udaje).toEqual({ vyrobca: 'Laufen' })
  })
})

describe('U14 – štart „dlhšia strana miestnosti“ pri veci', () => {
  const start = (miestnosti = M) => {
    const d = definiciaK17()
    const s = { id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'klima', miestnosti: null, parametre: { trasa: { z: 'dlhsiaStranaMiestnosti' as const } }, mnozstvo: null }] }
    return konfigZRychlehoStartu(d, s, konfigK17(), miestnosti, vstupK17(konfigK17()).vypocet, idVyskytov()).dlazdice.klima?.vyskyty[0]
  }

  it('prvá miestnosť s kusom (Obývačka 5,2 m); vec „Inde“ = predvolená hodnota', () => {
    expect(start()?.parametre.trasa).toBe('5.2')
    expect(start([])?.parametre.trasa).toBe('5')
  })
})

describe('U12 – súčty v MJ', () => {
  it('súčet položiek v MJ: iba započítané, MJ bez ohľadu na bodku a veľkosť, naviazané na výmeru vyhodnotené', () => {
    const polozky = [
      novaPolozka({ id: 'a', mj: 'hod', mnozstvo: '2' }),
      novaPolozka({ id: 'b', mj: 'Hod.', mnozstvo: '1.5' }),
      novaPolozka({ id: 'c', mj: 'm²', mnozstvo: '3' }),
      novaPolozka({ id: 'd', mj: 'hod', mnozstvo: '5', zapocitana: false }),
      novaPolozka({ id: 'e', mj: 'hod', mnozstvo: null, vazba: 'v1' }),
      novaPolozka({ id: 'f', mj: 'hod', mnozstvo: null, vazba: 'nic' }),
      novaPolozka({ id: 'g', mj: 'hod', mnozstvo: null }),
      novaPolozka({ id: 'h', mj: 'hod', mnozstvo: '9', vazba: 'v1', vazbaPrerusena: true }),
    ]
    expect(sucetMnozstiev(polozky, 'hod', [{ kod: 'v1', nazov: 'V', mj: 'hod', poradie: 1, hodnota: '4', vyraz: null }])).toBe('16.5')
    expect(sucetMnozstiev(polozky.slice(0, 4), 'hod')).toBe('3.5')
    expect(sucetMnozstiev(polozky, 'm2')).toBe('3')
    expect(rovnakaMjKonfiguratora('m²', 'M2')).toBe(true)
  })

  it('súčet generovaných riadkov v MJ za modul a za krok', () => {
    const g = generujModul(vstupK17(konfigK17({ dohlad: [vyskytK17('r1', { kusy: '3' })], koordinacia: [vyskytK17('r2')], klima: [vecK17('k1', { m1: 1 })] })))
    expect(sucetRiadkovVMj(g.riadky, 'hod')).toBe('7')
    expect(sucetRiadkovVMj(g.riadky, 'hod', 'rezia')).toBe('7')
    expect(sucetRiadkovVMj(g.riadky, 'hod', 'veci')).toBe('0')
    expect(sucetRiadkovVMj(g.riadky, 'm', 'veci')).toBe('5')
  })
})

describe('U1 – plochy práce iného konfigurátora', () => {
  /** 01: dlažba 60 × 60 v Kúpeľni a WC (5,67 m²), obklad 120 × 60 v Kúpeľni po strop (20,24 m²), mozaika vlastné 2,50 m². */
  const k01 = (x: Partial<Record<'pl1' | 'ob1', string[]>> = {}) =>
    prazdnyKonfig({
      dlazdice: {
        dlazba: { zapnuta: true, vyskyty: [vyskytK17('pl1', { miestnosti: x.pl1 ?? ['m5', 'm6'] })] },
        obklad: { zapnuta: true, vyskyty: [vyskytK17('ob1', { miestnosti: x.ob1 ?? ['m5'] }), vyskytK17('ob2', { parametre: { format: 'moz' }, vlastne: '2.5' })] },
      },
    })
  const zdroje = (konfig = k01(), zapnuty = true) => ({ 'stavba-praca': { zapnuty, definicia: definicia01(), konfig } })
  const k09 = (x: Record<string, Vyskyt[]> = {}) =>
    konfigK17({
      dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] })],
      obklad: [vyskytK17('o1', { parametre: { vyrobok: 'o120' }, plochy: ['ob1'] }), vyskytK17('o2', { parametre: { vyrobok: 'moz' }, plochy: ['ob2'] })],
      silikon: [vyskytK17('s1')],
      lista: [vyskytK17('l1')],
      skarovacia: [vyskytK17('h1')],
      ...x,
    })

  it('m² z plôch s rezervou a celými baleniami (5,67 → 6,48; 20,24 → 23,04; vlastné 2,50 → 3,00), miestnosti plôch v názve', () => {
    const g = generujModul(vstupK17(k09(), zdroje()))
    expect(g.chyby).toEqual([])
    expect([riadok(g, 'd1:hl')?.mnozstvo, riadok(g, 'o1:hl')?.mnozstvo, riadok(g, 'o2:hl')?.mnozstvo]).toEqual(['6.48', '23.04', '3'])
    expect(riadok(g, 'd1:hl')?.predmet).toBe('Dlažba 60 × 60 – Kúpeľňa, WC')
    expect(g.vyskyty.d1).toMatchObject({ rezerva: { percento: '10', zaklad: '5.67' }, balenie: { balenie: '1.08', pocet: '6', pred: '6.24' }, vlastne: false })
    expect(g.vyskyty.d1?.plochy).toEqual([{ vyskyt: 'pl1', kratko: expect.any(String), mnozstvo: '5.67', mj: 'm²', miestnosti: ['m5', 'm6'] }])
    expect(g.vyskyty.d1?.zanikle).toBeUndefined()
    // silikón z miestností dlažby aj obkladu (plocha s vlastným množstvom miestnosti nemá), lišta z dverí dlažby
    expect([g.vyskyty.s1?.mnozstvo, g.vyskyty.l1?.mnozstvo]).toEqual(['2', '2'])
    // škárovacia hmota: ⌈(6,48 + 23,04 + 3,00) ÷ 15⌉ = 3
    expect(riadok(g, 'h1:hmota')?.mnozstvo).toBe('3')
  })

  it('zaniknutá plocha sa neráta (počet zaniknutých); plocha mimo podmienky práce tiež; vlastné množstvo presne', () => {
    const g = generujModul(vstupK17(k09({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1', 'zmizla'] })] }), zdroje()))
    expect([riadok(g, 'd1:hl')?.mnozstvo, g.vyskyty.d1?.zanikle]).toEqual(['6.48', 1])
    const d = definiciaK17()
    ;(dl(d, 'obklad').mnozstvo as { ak: unknown }).ak = { parameter: 'format', je: ['f120x60'] }
    const s = generujModul(vstupK17(k09(), zdroje(), d))
    expect([riadok(s, 'o2:hl'), s.vyskyty.o2?.zanikle]).toEqual([undefined, 1])
    const v = generujModul(vstupK17(k09({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'], vlastne: '6' })] }), zdroje()))
    expect(riadok(v, 'd1:hl')).toMatchObject({ mnozstvo: '6', predmet: 'Dlažba 60 × 60 – vlastné množstvo' })
    expect(v.vyskyty.d1).toMatchObject({ vlastne: true })
    expect(v.vyskyty.d1?.balenie).toBeUndefined()
  })

  it('01 vypnutá = bez plôch a bez riadkov; bez stavu 01 chyba zdroja a výskyty plôch sa nevyrobia', () => {
    const g = generujModul(vstupK17(k09(), zdroje(k01(), false)))
    expect([riadok(g, 'd1:hl'), g.vyskyty.d1?.mnozstvo, g.vyskyty.d1?.plochy]).toEqual([undefined, '0', []])
    const bez = generujModul(vstupK17(k09(), {}))
    expect(bez.chyby).toEqual([{ kod: 'chybaZdroj', dlazdica: 'dlazba', vyskyt: null, sprava: 'Chýba stav konfigurátora „stavba-praca“ – plochy z jeho prác sa nevyrátajú.' }])
    expect(bez.vyskyty.d1).toBeUndefined()
  })

  it('závislosť: zdroje definície zahŕňajú plochy práce, materiál nie; zdroj, ktorý sám závisí, nedá plochy', () => {
    expect(zdrojeDefinicie(definiciaK17())).toEqual(['stavba-praca'])
    expect(zdrojeMaterialu(definiciaK17())).toEqual([])
    const zavisly = { 'stavba-praca': { zapnuty: true, definicia: definiciaK17({ modulKod: 'stavba-praca' }), konfig: k01() } }
    expect(generujModul(vstupK17(k09(), zavisly)).chyby.map((c) => c.kod)).toEqual(['zavislyZdroj'])
  })
})
