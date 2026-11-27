import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterRezervy, PravidloSpotreby, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, idKatalogu01 } from '@/lib/testy/konfigurator'
import { definicia02, idKatalogu02 } from '@/lib/testy/material'
import { katalogyDefinicie, mjDefinicie, mozuSaPrekryvat, overDefiniciu } from './definicia'

const def = definicia01()
const kopia = (): DefiniciaKonfiguratora => structuredClone(def)
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((x) => x.id === id) as Dlazdica
const chyby = (d: unknown) => {
  const v = overDefiniciu(d)
  return v.ok ? [] : v.chyby.map((c) => c.sprava)
}

describe('overDefiniciu', () => {
  it('definícia 01 z ukážky prejde', () => {
    const v = overDefiniciu(def)
    expect(v.ok).toBe(true)
    if (v.ok) expect(v.definicia).toEqual(def)
  })

  it('schéma: neznáme pole, zlé id, prázdny názov – slovenské hlášky s cestou', () => {
    const v = overDefiniciu({ ...kopia(), navyse: 1 })
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.chyby[0]).toEqual({ cesta: '', sprava: 'Neznáme pole: „navyse“.' })
    const d = kopia()
    ;(d.kroky[0] as { id: string }).id = 'Zlé id'
    dl(d, 'priecky').nazov = ' '
    expect(chyby(d)).toEqual(expect.arrayContaining([expect.stringMatching(/^Id smie/), 'Text nesmie byť prázdny.']))
    const u = kopia()
    ;(dl(u, 'dlazba').nazovRiadku as unknown[]).push({ neznamy: true })
    expect(chyby(u)).toContain('Neplatná podoba hodnoty.')
  })

  it('jedinečné id a aspoň jeden krok', () => {
    expect(chyby({ ...kopia(), kroky: [], rychleStarty: [] })).toEqual(['Definícia musí mať aspoň jeden krok.'])
    const d = kopia()
    d.kroky[1]!.dlazdice.push(structuredClone(dl(d, 'priecky')))
    d.kroky.push(structuredClone(d.kroky[0]!))
    d.rychleStarty.push(structuredClone(d.rychleStarty[0]!))
    const p = dl(d, 'dlazba')
    p.parametre.push(structuredClone(p.parametre[0]!))
    p.sucasti.push(structuredClone(p.sucasti[0]!))
    const m = p.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'miestnosti' }>
    m.cleny.push(structuredClone(m.cleny[0]!))
    ;(p.parametre[1] as { volby: unknown[] }).volby.push(structuredClone((p.parametre[1] as { volby: unknown[] }).volby[0]))
    const c = chyby(d)
    for (const t of ['Krok „buranie“', 'Dlaždica „priecky“', 'Rýchly štart „kompletna“', 'Parameter „format“', 'Súčasť „spar“', 'Člen „plocha“', 'Voľba „rovno“']) {
      expect(c).toContain(`${t} je v definícii dvakrát.`)
    }
  })

  it('podmienky: neznámy parameter, voľba, prepínač a značka na parametri bez volieb', () => {
    const d = kopia()
    const m = dl(d, 'malba')
    m.parametre[1]!.podmienka = { vsetky: [{ parameter: 'nie', je: ['x'] }, { parameter: 'farba', je: ['zla'] }] }
    m.parametre[2]!.podmienka = { niektora: [{ parameter: 'farba', zapnuty: true }, { nie: { parameter: 'odtien', znacka: 'farebna' } }] }
    const o = dl(d, 'omietka')
    ;(o.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'miestnosti' }>).cleny[1]!.podmienka = { parameter: 'stropy', zapnuty: true }
    expect(chyby(d)).toEqual([
      'Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Maľba“.',
      'Parameter „Farba“ nemá voľbu „zla“.',
      'Parameter „Farba“ nie je prepínač.',
      'Parameter „Odtieň“ nemá voľby.',
    ])
  })

  it('parametre: predvolená voľba, žiadna voľba, pásma (vzostupne, posledné „nad“, hranica iba posledná)', () => {
    const d = kopia()
    const f = dl(d, 'dlazba').parametre[0] as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>
    f.predvolena = 'f99'
    const p = f.pravidlo!
    p.pasma[1]!.do = '20'
    p.pasma[4]!.do = '200'
    p.pasma[2]!.do = null
    const n = dl(d, 'nivelizacia').parametre[0] as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>
    n.volby = []
    n.predvolena = null
    expect(chyby(d)).toEqual([
      'Parameter „Hrúbka“ nemá žiadnu voľbu.',
      'Predvolená voľba „f99“ v parametri nie je.',
      'Posledné pásmo musí byť „nad“ (bez hornej hranice).',
      'Hornú hranicu môže vynechať iba posledné pásmo.',
      'Pásma musia ísť vzostupne.',
    ])
  })

  it('členy, odvodené množstvo, cena podľa parametra, šablóna a súčasti', () => {
    const d = kopia()
    const o = dl(d, 'obklad')
    const cl = (o.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'miestnosti' }>).cleny
    cl[0]!.parameter = 'format'
    cl.push({ id: 'x', velicina: 'jednaStena', parameter: null, podmienka: null }, { id: 'y', velicina: 'steny', parameter: 'nie', podmienka: null })
    const sp = o.sucasti[0]!.cena as Extract<Dlazdica['cena'], { druh: 'podlaParametra' }>
    sp.volby.zla = idKatalogu01('Silikónovanie')
    sp.pravidlo = { podla: 'dlhsiaStrana', pasma: [{ do: '1', katalog: null, popis: '' }] }
    o.sucasti[0]!.nazovRiadku.push({ parameter: 'nie', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }, { text: 'x', ak: { parameter: 'nie', zapnuty: true } })
    o.sucasti.push({ ...structuredClone(o.sucasti[0]!), id: 's2', cena: { druh: 'podlaParametra', parameter: 'nie', volby: {}, pravidlo: null, inak: null }, mnozstvo: { druh: 'cleny', cleny: ['nie'] } })
    const s = dl(d, 'silikon')
    ;(s.mnozstvo as { zDlazdice: string }).zDlazdice = 'jolly'
    expect(chyby(d)).toEqual([
      'Obklad stien potrebuje parameter typu výška.',
      'Jedna stena potrebuje parameter typu číslo (dĺžka steny).',
      'Člen odkazuje na neznámy parameter „nie“.',
      'Parameter „Formát“ nemá voľbu „zla“.',
      'Posledné pásmo musí byť „nad“ (bez hornej hranice).',
      'Názov odkazuje na neznámy parameter „nie“.',
      'Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Obklad stien“.',
      'Cena odkazuje na neznámy parameter s voľbami „nie“.',
      'Názov odkazuje na neznámy parameter „nie“.',
      'Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Obklad stien“.',
      'Súčasť odkazuje na neznámy člen „nie“.',
      'Odvodené množstvo musí odkazovať na dlaždicu s množstvom z miestností.',
    ])
  })

  it('odpočty: neznámy člen a dlaždica, cudzí člen, prekrytie na tej istej dlaždici', () => {
    const d = kopia()
    const m = dl(d, 'malba')
    m.odpocty.push(
      { ak: null, clen: 'nie', odcitaj: { dlazdica: 'nie', ak: null, cleny: ['x'] }, popis: '' },
      { ak: null, clen: 'steny', odcitaj: { dlazdica: 'obklad', ak: { parameter: 'vyska', je: ['strop'] }, cleny: ['zly'] }, popis: '' },
      { ak: { parameter: 'farba', je: ['biela'] }, clen: 'steny', odcitaj: { dlazdica: 'malba', ak: { nie: { parameter: 'farba', znacka: 'farebna' } }, cleny: ['steny'] }, popis: '' },
    )
    expect(chyby(d)).toEqual([
      'Odpočet odkazuje na neznámy člen „nie“.',
      'Odpočet odkazuje na neznámu dlaždicu „nie“.',
      'Dlaždica „Obklad stien“ nemá člen „zly“.',
      'Podmienky odpočtu na tej istej dlaždici sa môžu prekrývať – výskyt by odpočítal sám seba.',
    ])
    expect(mozuSaPrekryvat(m, { nie: { parameter: 'farba', znacka: 'farebna' } }, { parameter: 'farba', znacka: 'farebna' })).toBe(false)
    expect(mozuSaPrekryvat(m, null, { parameter: 'farba', znacka: 'farebna' })).toBe(true)
    // vlastná farba je farebná (značka z „+ vlastná“) – biela a „nie farebná“ sa neprekryjú s ňou
    expect(mozuSaPrekryvat(m, { parameter: 'farba', znacka: 'farebna' }, { nie: { parameter: 'farba', je: ['far'] } })).toBe(true)
    expect(mozuSaPrekryvat(dl(d, 'omietka'), { parameter: 'stropy', zapnuty: true }, { parameter: 'stropy', zapnuty: false })).toBe(false)
    expect(mozuSaPrekryvat(m, { parameter: 'nie', je: ['x'] }, null)).toBe(false)
    expect(mozuSaPrekryvat(m, { parameter: 'odtien', znacka: 'x' }, null)).toBe(false)
  })

  it('detaily, odporúčania, nový výskyt a rýchle štarty odkazujú na existujúce veci', () => {
    const d = kopia()
    d.kroky[4]!.detaily!.podmienka = { niektora: [{ dlazdica: 'nie' }, { krok: 'nie' }] }
    d.kroky[0]!.odporucania[0]!.dlazdica = 'nie'
    dl(d, 'malba').novyVyskyt = { farba: 'zla', nie: 'x' }
    d.rychleStarty[0]!.vyskyty.push({ dlazdica: 'nie', miestnosti: null, parametre: {}, mnozstvo: null })
    d.rychleStarty[1]!.vyskyty[0]!.parametre = { format: 'zly', klad: 'diag' }
    expect(chyby(d)).toEqual([
      'Parameter „Farba“ nemá voľbu „zla“.',
      'Dlaždica „Maľba“ nemá parameter „nie“.',
      'Odporúčanie odkazuje na neznámu dlaždicu „nie“.',
      'Podmienka odkazuje na neznámu dlaždicu „nie“.',
      'Podmienka odkazuje na neznámy krok „nie“.',
      'Rýchly štart odkazuje na neznámu dlaždicu „nie“.',
      'Parameter „Formát“ nemá voľbu „zly“.',
    ])
  })

  it('odkazy na cenník a merné jednotky (server ich overí v DB)', () => {
    const k = katalogyDefinicie(def)
    expect(k).toHaveLength(67)
    expect(k).toContain(idKatalogu01('Pokládka dlažby – formát nad 120 cm'))
    expect(k).toContain(idKatalogu01('Špárovanie obkladu – ostatné formáty'))
    const s = kopia()
    ;(dl(s, 'obklad').sucasti[0]!.cena as { inak: string | null }).inak = null
    ;(dl(s, 'obklad').sucasti[0]!.cena as { pravidlo: unknown }).pravidlo = { podla: 'plocha', pasma: [{ do: null, katalog: null, popis: '' }] }
    expect(katalogyDefinicie(s)).toHaveLength(66)
    expect(mjDefinicie(def)).toEqual(['bm', 'ks', 'm', 'm²'])
  })
})

describe('overDefiniciu – materiál z prác (docs/KONFIGURATOR-MATERIAL.md §2.4)', () => {
  const d2 = definicia02()
  const zdroje = { 'stavba-praca': def }
  const k2 = (): DefiniciaKonfiguratora => structuredClone(d2)
  const chyby2 = (d: unknown, z: Record<string, DefiniciaKonfiguratora> | undefined = zdroje) => {
    const v = overDefiniciu(d, z ? { zdroje: z } : {})
    return v.ok ? [] : v.chyby.map((c) => c.sprava)
  }
  const sucast = (d: DefiniciaKonfiguratora, dlazdica: string, id: string) => dl(d, dlazdica).sucasti.find((s) => s.id === id) as Sucast
  const spotreba = (d: DefiniciaKonfiguratora, dlazdica: string, id: string) => sucast(d, dlazdica, id).mnozstvo as PravidloSpotreby

  it('definícia 02 prejde so zdrojom 01 aj bez neho; 02 je pre 01 neplatný zdroj (hĺbka 1)', () => {
    expect(chyby2(d2)).toEqual([])
    expect(chyby2(d2, undefined)).toEqual([])
    const zavisla = { ...d2, modulKod: 'zdravotechnika', kroky: d2.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.mnozstvo.druh === 'zPrace' ? { ...x, mnozstvo: { ...x.mnozstvo, modul: 'stavba-material' } } : x)) })) }
    expect(chyby2(zavisla, { 'stavba-material': d2 })).toContain('Konfigurátor „stavba-material“ sám počíta z iného konfigurátora – materiál z neho počítať nemôže.')
    expect(chyby2(d2, {})).toContain('Konfigurátor „stavba-praca“ nemá dlaždice – materiál nemá z čoho počítať.')
  })

  it('skupina: bez opakovania, skupiny miestností, odpočtov, návrhu, ceny; z iného modulu; práca zdroja existuje', () => {
    const d = k2()
    const g = dl(d, 'matObklad')
    g.opakovanie = { pridatText: 'ďalší' }
    g.skupinaMiestnosti = 'podlaha'
    g.odpocty = [{ ak: null, clen: 'x', odcitaj: { dlazdica: 'matObklad', ak: null, cleny: ['x'] }, popis: '' }]
    g.navrhMnozstva = { text: 'x', velicina: 'okna', znacka: null }
    g.cena = { druh: 'katalog', katalog: idKatalogu02('PUR pena') }
    dl(d, 'matSilikon').mnozstvo = { druh: 'zPrace', modul: 'stavba-material', dlazdica: 'silikon', ak: null }
    dl(d, 'matDrazky').mnozstvo = { druh: 'zPrace', modul: 'stavba-praca', dlazdica: 'neexistuje', ak: null }
    expect(chyby2(d)).toEqual(
      expect.arrayContaining([
        'Materiál k práci sa nepridáva viackrát.',
        'Materiál k práci nemá skupinu miestností.',
        'Materiál k práci nemá odpočty.',
        'Materiál k práci nemá návrh množstva.',
        'Materiál k práci nemá cenu hlavného riadku – ceny majú riadky materiálu.',
        'Materiál k práci musí počítať z iného konfigurátora.',
        'Konfigurátor „stavba-praca“ nemá prácu „neexistuje“.',
      ]),
    )
  })

  it('odkazy na parametre, voľby a súčasti práce; dĺžka a miestnosti podľa zdroja práce', () => {
    const d = k2()
    dl(d, 'matPriecky').mnozstvo = { druh: 'zPrace', modul: 'stavba-praca', dlazdica: 'novePriecky', ak: { nie: { parameter: 'mat', je: ['beton'] } } }
    sucast(d, 'matStierkovanie', 'siet').ak = { vsetky: [{ sucast: 'sietka', zapnuta: true }, { niektora: [{ parameter: 'nieje', zapnuty: true }] }] }
    spotreba(d, 'matObklad', 'lepidlo').odporucane[0]!.ak = { parameter: 'format', je: ['f99x99'] }
    spotreba(d, 'matNivelizacia', 'hmota').nasobky = [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: { h7: '7' }, inak: null, jednotka: 'mm' }]
    spotreba(d, 'matNivelizacia', 'pen').nasobky = [{ druh: 'volbaPrace', parameter: 'nieje', hodnoty: {}, inak: null, jednotka: 'mm' }]
    spotreba(d, 'matObklad', 'pen').zaklad = { druh: 'dlzka' }
    spotreba(d, 'matPriecky', 'platne').zaklad = { druh: 'miestnosti', velicina: 'podlaha', vyber: null }
    expect(chyby2(d)).toEqual([
      'Parameter „Materiál“ nemá voľbu „beton“.',
      'Práca „Nové priečky“ sa nepočíta z miestností.',
      'Práca „Stierkovanie“ nemá súčasť „sietka“.',
      'Podmienka odkazuje na neznámy parameter „nieje“ dlaždice „Stierkovanie“.',
      'Parameter „Hrúbka“ nemá voľbu „h7“.',
      'Práca „Nivelizácia“ nemá parameter s voľbami „nieje“.',
      'Parameter „Formát“ nemá voľbu „f99x99“.',
      'Práca „Obklad stien“ nemá dĺžku (dĺžka × výška).',
    ])
  })

  // k16 (docs/KONFIGURATOR-PODLAHA.md §2.5 bod 8): názov položky cenníka smie mať aj hlavný riadok a súčasť mimo skupiny
  it('súčasti skupiny: pravidlá, spotreba a podmienky iba v skupine; názov materiálu aj mimo skupiny', () => {
    const d = k2()
    sucast(d, 'matOmietka', 'vrecia').mnozstvo = { druh: 'cleny', cleny: ['x'] }
    const vodo = dl(d, 'vodoinst')
    vodo.sucasti = [{ ...structuredClone(sucast(d, 'matObklad', 'pen')), ak: { sucast: 'pen', zapnuta: true } }]
    vodo.nazovRiadku = [{ material: true }]
    expect(chyby2(d)).toEqual([
      'Súčasť odkazuje na neznámy člen „x“.',
      'Riadok materiálu sa ráta zo spotreby, pevne alebo ako množstvo práce.',
      // názov dlaždice aj jej súčasti mimo skupiny je dovolený (05)
      'Spotreba z práce patrí iba do materiálu k práci.',
      'Podmienka nad prácou patrí iba do materiálu k práci.',
      'Značky riadku patria iba do materiálu k práci.',
    ])
  })

  it('spotreba: MJ bez balenia, rezerva s parametrom, variant je cenový parameter a cena podľa neho, odporúčanie s variantom', () => {
    const d = k2()
    spotreba(d, 'matOmietka', 'vrecia').balenie = null
    sucast(d, 'matOmietka', 'vrecia').mj = 'vrece'
    spotreba(d, 'matOmietka', 'vrecia').rezerva = true
    spotreba(d, 'matObklad', 'pen').variant = 'rezerva'
    const lep = sucast(d, 'matDlazba', 'lepidlo')
    lep.cena = { druh: 'podlaParametra', parameter: 'rezerva', volby: {}, pravidlo: null, inak: null }
    spotreba(d, 'matDlazba', 'lepidlo').odporucane[0]!.volba = 'super'
    sucast(d, 'matSilikon', 'sil').cena = { druh: 'ziadna' }
    spotreba(d, 'matNivelizacia', 'hmota').odporucane = [{ volba: 'x', ak: { parameter: 'hr', je: ['h3'] }, text: 'odporúčané' }]
    expect(chyby2(d)).toEqual([
      'Bez balenia musí mať riadok jednotku „ks“.',
      'Riadok počíta s rezervou, ale materiál k práci rezervu nemá.',
      'Odporúčanie potrebuje variant.',
      'Cena riadku sa musí riadiť tým istým variantom ako spotreba.',
      'Variant „Lepidlo“ nemá voľbu „super“.',
      'Variant „rezerva“ nie je cenový parameter dlaždice „Materiál na obklad stien“.',
      'Riadok s variantom potrebuje položku cenníka alebo cenu podľa variantu.',
    ])
  })

  it('rezerva: iba v skupine, najviac jedna, do 100 %; vlastný materiál iba pri variante; štart „ku všetkým prácam“ bez výskytov', () => {
    const d = k2()
    const rezerva = dl(d, 'matObklad').parametre.find((p) => p.typ === 'rezerva') as ParameterRezervy
    dl(d, 'matObklad').parametre.push({ ...structuredClone(rezerva), id: 'rezerva2', predvolena: 'r0', volby: [{ ...rezerva.volby[0]!, percento: '150' }] })
    dl(d, 'vodoinst').parametre.push(structuredClone(rezerva))
    dl(d, 'matPriecky').parametre.push({ typ: 'cena', id: 'v', nazov: 'V', podmienka: null, predvolena: null, pravidlo: null, ukazCenu: false, vlastna: { druh: 'material', text: 'vlastné', znacky: [] }, volby: [{ id: 'a', nazov: 'A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] })
    d.rychleStarty[0]!.vyskyty = [{ dlazdica: 'vodoinst', miestnosti: null, parametre: {}, mnozstvo: null }]
    expect(chyby2(d)).toEqual([
      'Vlastný materiál sa dá pridať iba pri variante materiálu.',
      'Rezerva smie byť najviac 100 %.',
      'Materiál k práci smie mať najviac jednu rezervu.',
      // k16: rezerva aj pri dlaždici z miestností (05) – dlaždica na kusy ju mať nesmie
      'Rezerva patrí iba do materiálu k práci alebo k dlaždici z miestností.',
      'Rýchly štart „ku všetkým prácam“ nemá vlastné výskyty.',
    ])
  })
})
