/**
 * Agent bez AI nad skutočnými definíciami 06 – 18 (kolo k17, D1, D3, D4): príkazy z návrhov skupín, ktoré majú
 * fungovať bez AI – frázy štartov, ďalšie mená dlaždíc, karta veci, voľba v príkaze, hodiny za názvom, „3,6 m“,
 * frázy prepojení za krok a otvorený konfigurátor, ktorý nesúperí so svojimi dlaždicami. Mechanizmus overuje
 * `k17.test.ts` nad testovacou definíciou jadra.
 */
import { describe, expect, it } from 'vitest'

import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { definicia12, prazdnyKonfig12 } from '@/lib/testy/drez'
import { definicia14, prazdnyKonfig14 } from '@/lib/testy/elektrospotrebice'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia11, prazdnyKonfig11 } from '@/lib/testy/dvere'
import { definicia07, prazdnyKonfig07 } from '@/lib/testy/okna'
import { definicia18, prazdnyKonfig18 } from '@/lib/testy/rezia'
import { definicia09, prazdnyKonfig09 } from '@/lib/testy/sanita'
import { definicia10, prazdnyKonfig10 } from '@/lib/testy/svietidla'
import { definiciaVyrobkov, prazdnyKonfigVyrobkov } from '@/lib/testy/vyrobky'
import { MODULY } from '@/lib/moduly'
import { prikladPrace } from '@/components/agent/pohlad'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'

const M = miestnostiVzoru()

/** Kontext panela v Skladaní konfigurátora `kod` (ako `kontextPrikazu` v `AgentKontext`), všetky konfigurátory zapnuté. */
function sk(kod: string, def: DefiniciaKonfiguratora, konfig: KonfigModulu): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: ['Obývačka', 'Kuchyňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(def, konfig, null, M),
    miestnostiZakazky: M.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    starty: def.rychleStarty.flatMap((s) => (s.frazy ? [{ id: s.id, nazov: s.nazov, frazy: s.frazy }] : [])),
  }
}

const kusy = (r: ReturnType<typeof rozpoznajPrikaz>) => (r.druh === 'dlazdice' ? (r.kusy ?? []) : null)

describe('09 Batérie / sanita / obklad / dlažba / radiátory', () => {
  const k = sk('baterie-sanita-obklad-dlazba-radiatory', definicia09(), prazdnyKonfig09())
  it('otvorený konfigurátor nesúperí: „pridaj radiátor“, „pridaj dlažbu“, „pridaj obklad“ = práce', () => {
    expect(kusy(rozpoznajPrikaz('pridaj radiátor', k))?.map((x) => x.id)).toEqual(['radiator'])
    for (const t of ['pridaj dlažbu', 'pridaj obklad']) expect(rozpoznajPrikaz(t, k).druh, t).toBe('dlazdice')
  })
  it('frázy štartov a prepojení za krok', () => {
    expect(rozpoznajPrikaz('kúpeľňa so sprchou', k)).toEqual({ druh: 'start', start: 'sprcha' })
    expect(rozpoznajPrikaz('ako zdravotechnika', k)).toEqual({ druh: 'start', start: 'zdravotechnika' })
    expect(rozpoznajPrikaz('dlažba a obklad podľa stavby', k)).toEqual({ druh: 'prepojenie', dlazdica: 'dlazba', krok: 'obklad' })
    expect(rozpoznajPrikaz('predmety podľa zdravotechniky', k)).toEqual({ druh: 'prepojenie', dlazdica: 'umyvadlo', krok: 'kupelna' })
    expect(rozpoznajPrikaz('pridaj škáry a lišty', k).druh).toBe('odporucanie')
  })
})

describe('10 Svietidlá', () => {
  const k = sk('svietidla', definicia10(), prazdnyKonfig10())
  it('karta veci: „pridaj plafoniéru do spálne“, bez miestnosti otázka; fráza štartu; frázy prepojenia', () => {
    const d = definicia10()
    const karta = d.kroky.flatMap((x) => x.dlazdice).find((x) => x.kartyVolieb && x.mnozstvo.druh === 'kusyVMiestnostiach')
    expect(karta).toBeDefined()
    const plafon = rozpoznajPrikaz('pridaj plafoniéru do spálne', k)
    expect(kusy(plafon)).toEqual([expect.objectContaining({ id: karta?.id, miestnosti: ['m3'], volby: expect.any(Object) })])
    expect(rozpoznajPrikaz('pridaj plafoniéru', k)).toMatchObject({ druh: 'dlazdice', bezMiesta: [{ id: karta?.id, cast: 'plafoniéru' }] })
    expect(rozpoznajPrikaz('svetlo do každej miestnosti', k).druh).toBe('start')
    // príklad pod poľom tvarom veci (nie krátkym názvom karty v 1. páde) – pravidlom prejde
    expect(prikladPrace(k.dlazdice ?? [], k)).toBe('pridaj 2 svietidlá do miestnosti Obývačka')
    expect(rozpoznajPrikaz('svetlá podľa elektriky', k)).toMatchObject({ druh: 'prepojenie', dlazdica: karta?.id })
  })
})

describe('12 Drez, batéria a vybavenie kuchyne a 14 Elektrospotrebiče', () => {
  it('frázy štartov; voľba slovom („nerezový drez“)', () => {
    const k12 = sk('drez-bateria-a-vybavenie-kuchyne', definicia12(), prazdnyKonfig12())
    expect(rozpoznajPrikaz('drez s batériou', k12)).toEqual({ druh: 'start', start: 'vsetko' })
    expect(kusy(rozpoznajPrikaz('pridaj nerezový drez do kuchyne', k12))).toEqual([{ id: 'drez', pocet: null, miestnosti: ['m2'], volby: { typ: 'nerez' } }])
    const k14 = sk('elektrospotrebice', definicia14(), prazdnyKonfig14())
    expect(rozpoznajPrikaz('všetky spotrebiče do kuchyne', k14).druh).toBe('start')
  })
})

describe('13 Vstavaný nábytok a 16 Mobiliár', () => {
  it('„pridaj kuchynskú linku 3,6 m“ = dĺžka; „pridaj šatník do spálne“ (ďalšie meno); „pridaj gauč“', () => {
    const k13 = sk('vstavany-nabytok', definiciaVyrobkov('vstavany-nabytok'), prazdnyKonfigVyrobkov('vstavany-nabytok'))
    expect(kusy(rozpoznajPrikaz('pridaj kuchynskú linku 3,6 m', k13))).toEqual([{ id: 'linka', pocet: null, miestnosti: null, volby: { dlzka: '3.6' } }])
    expect(kusy(rozpoznajPrikaz('pridaj šatník do spálne', k13))).toEqual([{ id: 'satnik', pocet: null, miestnosti: ['m3'] }])
    expect(rozpoznajPrikaz('pridaj montáž a dopravu', k13).druh).not.toBe('nic')
    const k16 = sk('mobiliar', definiciaVyrobkov('mobiliar'), prazdnyKonfigVyrobkov('mobiliar'))
    expect(kusy(rozpoznajPrikaz('pridaj gauč', k16))?.map((x) => x.id)).toEqual(['sedacka'])
    expect(kusy(rozpoznajPrikaz('pridaj 4 stoličky do kuchyne', k16))?.map((x) => [x.id, x.pocet, x.miestnosti])).toEqual([['stolicky', 4, ['m2']]])
  })
})

describe('18 Režijné náklady', () => {
  const k = sk('rezijne-naklady', definicia18(), prazdnyKonfig18())
  it('„réžia podľa zákazky“, „doplň réžiu“ = štart „Podľa zákazky“; hodiny za názvom aj pred ním', () => {
    expect(rozpoznajPrikaz('pridaj réžiu podľa zákazky', k)).toEqual({ druh: 'start', start: 'zakazka' })
    expect(rozpoznajPrikaz('doplň réžiu', k)).toEqual({ druh: 'start', start: 'zakazka' })
    expect(rozpoznajPrikaz('pridaj dohľad pri osádzaní okien 3 hodiny', k)).toMatchObject({ druh: 'dlazdice', nastavit: [{ id: 'okna', hodnota: '3' }] })
    expect(rozpoznajPrikaz('pridaj 3 hodiny tieniacej techniky', k)).toMatchObject({ druh: 'dlazdice', nastavit: [{ id: 'tienenie', hodnota: '3' }] })
    expect(rozpoznajPrikaz('pridaj odovzdanie stavby', k)).toMatchObject({ druh: 'dlazdice', zapnut: ['odovzdanie'] })
  })
})

describe('07 Okná a 11 Dvere', () => {
  it('frázy štartov, slová návrhu („podľa okien“, „do každej izby“), typ okna v príkaze', () => {
    const k07 = sk('okna', definicia07(), prazdnyKonfig07())
    expect(rozpoznajPrikaz('vymeň všetky okná', k07).druh).toBe('start')
    expect(kusy(rozpoznajPrikaz('pridaj okná podľa okien', k07))).toEqual([{ id: 'okno', pocet: null, miestnosti: 'navrh' }])
    expect(kusy(rozpoznajPrikaz('pridaj okno do všetkých miestností s oknom', k07))).toEqual([{ id: 'okno', pocet: null, miestnosti: 'navrh' }])
    expect(kusy(rozpoznajPrikaz('pridaj 2-krídlové okno do kuchyne', k07))).toEqual([{ id: 'okno', pocet: null, miestnosti: ['m2'], volby: { typ: 'dvoj' } }])
    expect(kusy(rozpoznajPrikaz('pridaj balkónové dvere do obývačky', k07))).toEqual([{ id: 'okno', pocet: null, miestnosti: ['m1'], volby: { typ: 'balkon' } }])
    const k11 = sk('dvere', definicia11(), prazdnyKonfig11())
    expect(rozpoznajPrikaz('dvere v celom byte', k11).druh).toBe('start')
    expect(kusy(rozpoznajPrikaz('pridaj otočné dvere do každej izby', k11))).toEqual([{ id: 'otocne', pocet: null, miestnosti: 'navrh' }])
    expect(kusy(rozpoznajPrikaz('pridaj posuvné dvere do kuchyne', k11))?.map((x) => [x.id, x.miestnosti])).toEqual([['posuvne', ['m2']]])
  })
})
