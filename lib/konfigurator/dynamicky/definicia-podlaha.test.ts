/**
 * `overDefiniciu` pre konfigurátor 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §2.4, §2.5): definícia 05 prejde aj so zdrojom
 * 01 (prepojenie), zod schéma nových polí a každé krížové pravidlo – rezerva výskytu, karty, kusy dlaždíc nad plochou
 * s deliteľom a podmienkou, hlavná súčasť, odvodené množstvo, „podľa prepojenia“, prepojenie (aj nad 01), poznámky.
 */
import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterRezervy } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia05 } from '@/lib/testy/podlaha'
import { overDefiniciu } from './definicia'

const ZDROJE = { 'stavba-praca': definicia01() }
/** `zdroje: null` = bez zdrojov (bez kontroly prepojenia nad 01). */
const chyby = (d: unknown, zdroje: Record<string, DefiniciaKonfiguratora> | null = ZDROJE) => {
  const v = overDefiniciu(d, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => c.sprava)
}
const kopia = () => structuredClone(definicia05())
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica

describe('definícia 05 a schéma nových polí', () => {
  it('definícia 05 prejde so zdrojom 01 aj bez neho; definície 01, 02 a 04 ostávajú platné', () => {
    expect(chyby(definicia05())).toEqual([])
    expect(chyby(definicia05(), null)).toEqual([])
    expect(chyby(definicia01())).toEqual([])
    expect(chyby(definicia02())).toEqual([])
    expect(chyby(definicia04())).toEqual([])
  })

  it('schéma: rezerva pravidla do 100 %, kladný deliteľ, `okrem` neprázdne, `sMiestnostou` iba true, `menej` celé, prepojenie s textami', () => {
    const d = kopia()
    ;(dl(d, 'sokel').sucasti[0]!.mnozstvo as { rezerva: string }).rezerva = '101'
    expect(chyby(d)).toEqual(['Percento smie byť najviac 100.'])
    const del = kopia()
    ;(dl(del, 'sokel').sucasti[0]!.mnozstvo as { delitel: string }).delitel = '0'
    expect(chyby(del)).toEqual(['Deliteľ musí byť kladné číslo do 999 (najviac 3 desatinné miesta).'])
    const okrem = kopia()
    okrem.rychleStarty[0]!.vyskyty[0]!.miestnosti = { druh: 'soZnackou', znacky: ['izba'], okrem: [] }
    expect(chyby(okrem)).toHaveLength(1)
    const sm = kopia()
    ;(sm.kroky[1]!.odporucania[0]!.podmienka as { vsetky: unknown[] }).vsetky[0] = { dlazdica: 'podlaha', sMiestnostou: false }
    expect(chyby(sm)).toHaveLength(1)
    const menej = kopia()
    ;(dl(menej, 'prechod').mnozstvo as { menej: string }).menej = '1.5'
    expect(chyby(menej)).toEqual(['Počet musí byť celé číslo 0 – 99.'])
    const pr = kopia()
    dl(pr, 'podlaha').prepojenie!.veta = ' '
    expect(chyby(pr)).toEqual(['Text nesmie byť prázdny.'])
  })
})

describe('krížové pravidlá 05 (§2.5)', () => {
  it('rezerva: aj pri dlaždici z miestností (najviac jedna); pri dlaždici na kusy nie', () => {
    const d = kopia()
    const rezerva = dl(d, 'podlaha').parametre[1] as ParameterRezervy
    dl(d, 'podlaha').parametre.push({ ...structuredClone(rezerva), id: 'rezerva2' })
    dl(d, 'prechod').parametre.push({ ...structuredClone(rezerva), id: 'rezerva3' })
    expect(chyby(d)).toEqual(['Dlaždica smie mať najviac jednu rezervu.', 'Rezerva patrí iba do materiálu k práci alebo k dlaždici z miestností.'])
  })

  it('karty volieb: cenový parameter dlaždice, opakovanie, bez návrhu množstva', () => {
    const d = kopia()
    dl(d, 'podlaha').kartyVolieb = { parameter: 'rezerva', nadpis: 'Pridané podlahy' }
    dl(d, 'podlaha').opakovanie = null
    dl(d, 'podlaha').navrhMnozstva = { text: 'podľa okien', velicina: 'okna', znacka: null }
    expect(chyby(d)).toEqual([
      'Karty volieb potrebujú cenový parameter dlaždice „Podlaha“ – „rezerva“ ním nie je.',
      'Dlaždica „Podlaha“ s kartami volieb musí mať „+ Pridať ďalšie …“.',
      'Dlaždica „Podlaha“ s kartami volieb nemá návrh množstva.',
    ])
  })

  it('kusy dlaždíc nad plochou iba s deliteľom (kladné do 999), podmienka nad parametrami označenej dlaždice; deliteľ kusov celé 1 – 999', () => {
    const bez = kopia()
    delete (dl(bez, 'podlozka').sucasti[0]!.mnozstvo as { delitel?: string }).delitel
    expect(chyby(bez)).toEqual(['Dlaždica „Podlaha“ so značkou „podlaha“ sa neráta na kusy – počet kusov z nej nevznikne.'])
    const nula = kopia()
    ;(dl(nula, 'podlozka').sucasti[0]!.mnozstvo as { delitel: string }).delitel = '0'
    expect(chyby(nula)).toEqual(['Deliteľ musí byť kladné číslo do 999.'])
    const velky = kopia()
    ;(dl(velky, 'podlozka').sucasti[0]!.mnozstvo as { delitel: string }).delitel = '1000'
    expect(chyby(velky)).toEqual(['Deliteľ musí byť kladné číslo do 999.'])
    const ak = kopia()
    ;(dl(ak, 'podlozka').sucasti[0]!.mnozstvo as { ak: unknown }).ak = { parameter: 'nie', znacka: 'x' }
    expect(chyby(ak)).toEqual(['Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Podlaha“.'])
    const d4 = structuredClone(definicia04())
    const b16 = d4.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'rozvadzac')!.sucasti.find((s) => s.id === 'b16')!
    ;(b16.mnozstvo as { delitel: string }).delitel = '2.5'
    expect(chyby(d4)).toEqual(['Deliteľ musí byť celé číslo 1 – 999.'])
  })

  it('hlavná súčasť najviac raz a iba bez hlavného riadku; rezerva a dĺžka kusu nie v materiáli k práci; „o koľko menej“ iba pri počte miestností', () => {
    const d = kopia()
    dl(d, 'sokel').sucasti.push({ ...structuredClone(dl(d, 'sokel').sucasti[0]!), id: 'lista2' })
    dl(d, 'prechod').sucasti = [{ ...structuredClone(dl(d, 'sokel').sucasti[0]!), id: 'x' }]
    dl(d, 'sokel').mnozstvo = { druh: 'odvodene', velicina: 'obvodBezDveri', zDlazdice: 'podlaha', menej: '1' }
    expect(chyby(d)).toEqual([
      '„O koľko menej“ patrí iba k počtu miestností.',
      'Dlaždica „Soklové lišty“ smie mať najviac jednu hlavnú súčasť.',
      'Hlavná súčasť patrí iba k dlaždici bez hlavného riadku („Prechodové lišty“).',
    ])
    const d2 = structuredClone(definicia02())
    const skupina = d2.kroky.flatMap((k) => k.dlazdice).find((x) => x.mnozstvo.druh === 'zPrace')!
    skupina.sucasti[0]!.mnozstvo = { druh: 'hlavne', rezerva: '5' }
    expect(chyby(d2)).toContain('Rezerva a dĺžka kusu patria iba k riadku mimo materiálu k práci – materiál má rezervu skupiny.')
  })

  it('návrhy „Naraz:“ jedinečné, „podľa prepojenia“ (návrh, štart, odporúčanie) iba pri dlaždici s prepojením', () => {
    const d = kopia()
    delete dl(d, 'podlaha').prepojenie
    dl(d, 'podlaha').navrhyMiestnosti!.push({ ...dl(d, 'podlaha').navrhyMiestnosti![0]! })
    d.kroky[1]!.odporucania[0]!.vyskyt = { dlazdica: 'podlozka', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }
    d.kroky[1]!.odporucania[0]!.aj!.push({ dlazdica: 'podlaha', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true })
    expect(chyby(d)).toEqual([
      'Návrh miestností „izby“ je v definícii dvakrát.',
      'Návrh „Ako pokládka v Stavbe – práca“ podľa prepojenia potrebuje prepojenie dlaždice „Podlaha“.',
      'Dlaždica „Podlaha“ nemá prepojenie – výskyt „podľa prepojenia“ sa nedá použiť.',
      'Dlaždica „Podložka pod podlahu“ nemá prepojenie – výskyt „podľa prepojenia“ sa nedá použiť.',
      'Dlaždica „Podlaha“ nemá prepojenie – výskyt „podľa prepojenia“ sa nedá použiť.',
    ])
  })

  it('prepojenie: iný konfigurátor, voľby tu; so zdrojom aj dlaždica, parameter a voľby tam', () => {
    const d = kopia()
    const p = dl(d, 'podlaha').prepojenie!
    p.volby = { lam: 'laminat', nie: 'x' }
    p.inak = 'y'
    expect(chyby(d)).toEqual(['Parameter „Podlaha“ nemá voľbu „x“.', 'Parameter „Podlaha“ nemá voľbu „y“.', 'Parameter „Typ“ v konfigurátore „stavba-praca“ nemá voľbu „nie“.'])
    const ten = kopia()
    dl(ten, 'podlaha').prepojenie!.modul = 'podlaha'
    dl(ten, 'podlaha').prepojenie!.parameter = 'nie'
    expect(chyby(ten)).toEqual(['Prepojenie musí odkazovať na iný konfigurátor.', 'Prepojenie odkazuje na neznámy parameter s voľbami „nie“.'])
    const bezModulu = kopia()
    dl(bezModulu, 'podlaha').prepojenie!.modul = 'zdravotechnika'
    expect(chyby(bezModulu)).toEqual(['Konfigurátor „zdravotechnika“ nemá dlaždicu „plavajuca“ – prepojenie by nič nenavrhlo.'])
    expect(chyby(bezModulu, null)).toEqual([])
    const bezDlazdice = kopia()
    dl(bezDlazdice, 'podlaha').prepojenie!.dlazdica = 'nie'
    expect(chyby(bezDlazdice)).toEqual(['Konfigurátor „stavba-praca“ nemá dlaždicu „nie“ – prepojenie by nič nenavrhlo.'])
    const bezPodla = kopia()
    dl(bezPodla, 'podlaha').prepojenie!.podla = 'nie'
    expect(chyby(bezPodla)).toEqual(['Dlaždica „Plávajúca podlaha“ v konfigurátore „stavba-praca“ nemá parameter s voľbami „nie“.'])
  })

  it('poznámky výskytu: podmienka nad parametrami dlaždice, „kým“ nad dlaždicami definície; názov položky aj v hlavnom riadku', () => {
    const d = kopia()
    dl(d, 'podlaha').poznamky = [{ ak: { parameter: 'nie', je: ['a'] }, text: 'x', kym: { nie: { dlazdica: 'nie' } } }]
    expect(chyby(d)).toEqual(['Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Podlaha“.', 'Podmienka odkazuje na neznámu dlaždicu „nie“.'])
    // `{ material: true }` v názve dlaždice a súčasti mimo skupiny (definícia 05) je dovolený
    expect(dl(kopia(), 'podlaha').nazovRiadku[0]).toEqual({ material: true })
  })
})
