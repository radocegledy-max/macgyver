/**
 * Agent a pôvodné položky (kolo k19, S2 – docs/KOLO-K19.md): riadky modulu bez kľúča konfigurátora (zákazka spred
 * dynamického konfigurátora – vzorová zákazka 2026-001: 17 Klimatizácie 36 riadkov, 14 Elektrospotrebiče 7, 10
 * Svietidlá 11) – vyhľadanie riadku podľa slov (`zhodyPovodnych`), rozpoznanie „odober …“ (`rozpoznajPrikaz` s
 * `KontextPrikazu.povodne`) a vykonanie (`odoberZPrikazu` s pôvodnými položkami): jedna zhoda → id na odobratie a veta,
 * viac → otázka čipmi + „Všetky (N)“, miestnosť, ktorú riadky nemenujú, vec v konfigurátore aj v pôvodných, bez zhody.
 */
import { describe, expect, it } from 'vitest'

import type { Miestnost, Modul } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { MODULY } from '@/lib/moduly'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia10, prazdnyKonfig10 } from '@/lib/testy/svietidla'
import { definicia14, prazdnyKonfig14 } from '@/lib/testy/elektrospotrebice'
import { definicia17, konfig17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { vec } from '@/lib/testy/zdravotechnika'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, vecVHlaveNazvu, zhodyPovodnych, type KontextPrikazu, type PovodnaPrikazu, type Rozpoznanie } from './prikaz'
import { katalogyDlazdic, odoberZPrikazu, povodnePolozky, skratenyNazov, vetaOdobratychPovodnych, zmenyPrikazu, type VysledokUpravy } from './upravy'

/** Riadky vzorovej zákazky (názvy z `docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx`), id `<predpona><poradie>`. */
const riadky = (predpona: string, nazvy: readonly string[], mnozstvo = '1 ks'): PovodnaPrikazu[] => nazvy.map((predmet, i) => ({ id: `${predpona}${i + 1}`, predmet, mnozstvo }))

const P14 = riadky('e', [
  'Vstavaná umývačka riadu 45 – Electrolux EEG62310L',
  'Vstavaná práčka – Electrolux EW7W368SI',
  'Odsávač pár – Electrolux LFG516X',
  'Zabudovateľná rúra – Electrolux EOF3H50BK',
  'Indukčný varný panel – Electrolux LIR60433B',
  'Vstavaná chladnička s mrazničkou – Electrolux ENS6TE19S',
  'Vynáška a doprava',
])
const P17 = riadky('k', [
  'Čerpadielko kondenzátu Wipcool P22i Slim',
  'PVC Hadička 6mm na odvod kondenzátu ku čerpadielku',
  'PVC Hadica 16mm na odvod kondenzátu pre vnutorné nástenné jednotky bez čerpadielka',
  'PVC Hadica 20mm na odvod kondenzátu pre vnutorné jednotky kazetové',
  'Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu',
  'Žľab PVC 80x60x2000mm',
  'Montáž odvodu kondenzátu (hadica / čerpadielko)',
  'cestovné náklady',
])
const P10 = riadky('s', ['Prisadené stropné – LARISA R 12', 'LED pás kúpeľňa', 'LED pás izba'])

/**
 * Kolo k20 (B6): v dátach firmy má pôvodná položka často tú istú položku cenníka ako dlaždica (VZOR 14 „Vynáška
 * a doprava“, 01 „Demontáž parapetných dosiek“) – istá zhoda. Testové definície 10 a 14 väčšinou položku cenníka
 * nemajú, preto ju tu dlaždiciam a riadkom pridelíme (`K_*`); Vynáška má svoju z definície.
 */
const KAT_14 = { umyvacka: ['K_UMY'], odsavac: ['K_ODS'], chladnicka: ['K_CHL'] }
const kat = (rows: readonly PovodnaPrikazu[], k: Readonly<Record<string, string>>) => rows.map((r) => (k[r.id] ? { ...r, katalog: k[r.id] } : r))
const P14K = kat(P14, { e1: 'K_UMY', e3: 'K_ODS', e6: 'K_CHL', e7: katalogyDlazdic(definicia14()).vynaska?.[0] as string })
const P10K = kat(P10, { s2: 'K_LED', s3: 'K_LED' })

const M = miestnostiVzoru()

/**
 * Kontext panela v Skladaní konfigurátora s pôvodnými položkami (ako `kontextPrikazu` v `AgentKontext`); `katalog` =
 * položky cenníka dlaždíc navyše k tým z definície (kolo k20 – testové definície ich väčšinou nemajú).
 */
function sk(kod: string, definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, povodne: readonly PovodnaPrikazu[], miestnosti: readonly Miestnost[], katalog: Readonly<Record<string, string[]>> = {}): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: ['Obývačka', 'Kuchyňa', 'Spálňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(definicia, konfig, null, miestnosti),
    miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    starty: definicia.rychleStarty.map((s) => ({ id: s.id, nazov: s.nazov, frazy: s.frazy ?? [] })),
    zmeny: zmenyPrikazu(definicia, konfig),
    // kolo k20 (B6): ako panel – položky cenníka dlaždíc (istá zhoda v pôvodných položkách)
    ...(povodne.length > 0 ? { povodne, katalogDlazdic: { ...katalogyDlazdic(definicia), ...katalog } } : {}),
  }
}

/** Konfigurátor v teste s pôvodnými položkami: príkaz → rozpoznanie → vykonanie (ako panel). */
function konfigurator(definicia: DefiniciaKonfiguratora, kod: string, povodne: readonly PovodnaPrikazu[], miestnosti: Miestnost[] = M, katalog: Readonly<Record<string, string[]>> = {}) {
  const k: KontextAkcie = { definicia, miestnosti, vypocet: V, noveId: idVyskytov('n') }
  const rozpoznaj = (text: string, konfig: KonfigModulu) => rozpoznajPrikaz(text, sk(kod, definicia, konfig, povodne, miestnosti, katalog))
  const vykonaj = (text: string, konfig: KonfigModulu): VysledokUpravy & { r: Rozpoznanie } => {
    const r = rozpoznaj(text, konfig)
    if (r.druh !== 'odobrat') throw new Error(`„${text}“ nie je odobratie: ${JSON.stringify(r)}`)
    return { ...odoberZPrikazu(k, konfig, r, povodne), r }
  }
  return { rozpoznaj, vykonaj }
}

const bezMedzier = (x: readonly string[]) => x.map((s) => s.replace(/[  ]/g, ' '))

describe('zhodyPovodnych – riadok, ktorého názov vec obsahuje', () => {
  it('celé slová v inom páde, bez diakritiky; všetky slová veci', () => {
    expect(zhodyPovodnych('umývačku', P14)).toEqual(['e1'])
    expect(zhodyPovodnych('mraznicku', P14)).toEqual(['e6'])
    expect(zhodyPovodnych('hadicu', P17)).toEqual(['k2', 'k3', 'k4', 'k7'])
    expect(zhodyPovodnych('hadicu 16mm', P17)).toEqual(['k3'])
    expect(zhodyPovodnych('pôvodnú položku hadica 20mm', P17)).toEqual(['k4'])
    expect(zhodyPovodnych('LED pás', P10)).toEqual(['s2', 's3'])
  })
  it('začiatok slova ani slovo navyše nestačí', () => {
    expect(zhodyPovodnych('klíma', P17)).toEqual([])
    expect(zhodyPovodnych('umývačku kuchynskú', P14)).toEqual([])
    expect(zhodyPovodnych('pás', riadky('x', ['Pásky na obklad']))).toEqual([])
    expect(zhodyPovodnych('', P14)).toEqual([])
    expect(zhodyPovodnych('pôvodnú položku', P14)).toEqual([])
  })
})

describe('rozpoznanie „odober …“ s pôvodnými položkami', () => {
  const t = konfigurator(definicia17(), 'klimatizacie', P17)
  it('vec iba medzi pôvodnými položkami je odobratie (bez nich ide ďalej – AI)', () => {
    expect(t.rozpoznaj('odober hadicu', prazdnyKonfig17())).toEqual({
      druh: 'odobrat',
      casti: [],
      miestnosti: null,
      mimo: [],
      nenajdene: [],
      nejasne: [],
      povodne: [{ cast: 'hadicu', vec: 'hadicu', ids: ['k2', 'k3', 'k4', 'k7'] }],
    })
    const bez = konfigurator(definicia17(), 'klimatizacie', [])
    expect(bez.rozpoznaj('odober hadicu', prazdnyKonfig17()).druh).toBe('nic')
  })
  it('„všetky …“, „daj preč“, „zruš“; „odober všetky pôvodné položky“ = Odobrať všetky', () => {
    expect(t.rozpoznaj('odober všetky hadice', prazdnyKonfig17())).toMatchObject({ druh: 'odobrat', povodne: [{ cast: 'všetky hadice', vec: 'hadice', vsetky: true }] })
    expect(t.rozpoznaj('daj hadicu preč', prazdnyKonfig17())).toMatchObject({ druh: 'odobrat', povodne: [{ cast: 'hadicu' }] })
    expect(t.rozpoznaj('zruš žľab', prazdnyKonfig17())).toMatchObject({ druh: 'odobrat', povodne: [{ ids: ['k6'] }] })
    for (const x of ['odober všetky pôvodné položky', 'odober pôvodné položky', 'Zruš všetky pôvodné položky.', 'daj pôvodné položky preč', 'daj preč všetky pôvodné položky']) {
      expect(t.rozpoznaj(x, prazdnyKonfig17()), x).toEqual({ druh: 'odobratPovodne' })
    }
    expect(rozpoznajPrikaz('odober všetky pôvodné položky', { ...sk('klimatizacie', definicia17(), prazdnyKonfig17(), P17, M), obrazovka: 'konfiguratory' }).druh).not.toBe('odobratPovodne')
  })
  it('„odober klimatizáciu“ v 17 bez klimatizácie v rozpočte ide cestou dlaždice (fáza C k19); konfigurátor vypne iba „vypni …“', () => {
    for (const x of ['odober klimatizáciu', 'zruš klimatizáciu', 'odstráň klimatizáciu', 'daj klimatizáciu preč', 'daj preč klimatizáciu']) {
      expect(t.rozpoznaj(x, prazdnyKonfig17()), x).toMatchObject({ druh: 'odobrat', mimo: ['klima'], povodne: [{ ids: ['k5'] }] })
    }
    // bez pôvodných položiek tá istá cesta – veta „V konfigurátore nie je: Klimatizácia.“
    expect(konfigurator(definicia17(), 'klimatizacie', []).rozpoznaj('odober klimatizáciu', prazdnyKonfig17())).toMatchObject({ druh: 'odobrat', mimo: ['klima'] })
    for (const x of ['vypni klimatizácie', 'vypni klimatizáciu', 'odober konfigurátor klimatizácie', 'vypni konfigurátor klimatizácie']) {
      expect(t.rozpoznaj(x, prazdnyKonfig17()), x).toMatchObject({ druh: 'konfiguratory', vypnut: ['klimatizacie'] })
    }
    // vykonanie (generálka k19): jediný riadok so slovom klimatizáciu iba spomína („škatula … pod klimatizáciu“) –
    // neodoberie sa sám, ponúkne sa čipom; nič sa nehádá
    const v = t.vykonaj('odober klimatizáciu', prazdnyKonfig17())
    expect(v.povodne).toBeUndefined()
    expect(v.otazka?.text).toContain('„klimatizáciu“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:')
    expect(v.otazka?.volby).toHaveLength(1)
    expect(v.otazka?.volby[0]).toMatchObject({ ids: ['k5'], popis: 'Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu' })
  })
  it('vecVHlaveNazvu: vec pred prvou predložkou, pomlčkou, zátvorkou alebo čiarkou je istá zhoda', () => {
    expect(vecVHlaveNazvu('umývačku', 'Vstavaná umývačka riadu 45 – Electrolux EEG62310L')).toBe(true)
    expect(vecVHlaveNazvu('hadicu', 'PVC Hadica 16mm na odvod kondenzátu')).toBe(true)
    expect(vecVHlaveNazvu('rúru', 'Medená rúra Ebrille Coveral s uv ochranou 1/4')).toBe(true)
    expect(vecVHlaveNazvu('klimatizáciu', 'Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu')).toBe(false)
    expect(vecVHlaveNazvu('electrolux', 'Vstavaná umývačka riadu 45 – Electrolux EEG62310L')).toBe(false)
    expect(vecVHlaveNazvu('kondenzát', 'PVC Hadica 16mm na odvod kondenzátu')).toBe(false)
    expect(vecVHlaveNazvu('chladničku s mrazničkou', 'Chladnička s mrazničkou – Electrolux')).toBe(true)
  })
})

describe('vykonanie – odobratie z pôvodných položiek', () => {
  const t14 = konfigurator(definicia14(), 'elektrospotrebice', P14K, M, KAT_14)
  const t17 = konfigurator(definicia17(), 'klimatizacie', P17)
  it('jedna zhoda (s položkou cenníka dlaždice – kolo k20) → id na odobratie, veta s názvom riadku; voľby sa nemenia', () => {
    const c = prazdnyKonfig14()
    const v = t14.vykonaj('odober umývačku', c)
    expect(v.konfig).toBe(c)
    expect(v.povodne).toEqual(['e1'])
    expect(v.vety).toEqual(['Odobraté z pôvodných položiek: Vstavaná umývačka riadu 45 – Electrolux EEG62310L.'])
    expect(v.otazka).toBeNull()
    expect(t14.vykonaj('vypni chladničku s mrazničkou', c).povodne).toEqual(['e6'])
    // kolo k20 (B6): bez položky cenníka dlaždice je zhoda iba slovom – jeden riadok sa ponúkne čipom, nič sa nehádá
    const slovom = konfigurator(definicia14(), 'elektrospotrebice', P14).vykonaj('odober umývačku', c)
    expect(slovom.povodne).toBeUndefined()
    expect(slovom.otazka?.text).toBe('V konfigurátore nie je: Umývačka riadu. „umývačku“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:')
    expect(slovom.otazka?.volby.map((x) => x.ids)).toEqual([['e1']])
    // vec bez dlaždice (žľab v 17) ostáva ako v k19: riadok, ktorý ju menuje, sa odoberie hneď
    expect(t17.vykonaj('odober žľab', prazdnyKonfig17()).povodne).toEqual(['k6'])
  })
  it('viac zhôd → otázka čipmi (skrátený názov, množstvo) + „Všetky (N)“; nič sa nemení', () => {
    const c = prazdnyKonfig17()
    const v = t17.vykonaj('odober hadicu', c)
    expect(v.konfig).toBe(c)
    expect(v.povodne).toBeUndefined()
    expect(v.otazka?.text).toBe('Ktorú pôvodnú položku mám odobrať?')
    expect(v.otazka?.volby.map((x) => x.nazov)).toEqual([
      'PVC Hadička 6mm na odvod kondenzátu ku…',
      'PVC Hadica 16mm na odvod kondenzátu pre…',
      'PVC Hadica 20mm na odvod kondenzátu pre…',
      'Montáž odvodu kondenzátu (hadica /…',
      'Všetky (4)',
    ])
    expect(bezMedzier(v.otazka?.volby.map((x) => x.mnozstvo ?? '–') ?? [])).toEqual(['1 ks', '1 ks', '1 ks', '1 ks', '–'])
    expect(v.otazka?.volby.map((x) => x.ids)).toEqual([['k2'], ['k3'], ['k4'], ['k7'], ['k2', 'k3', 'k4', 'k7']])
    expect(v.otazka?.volby[1]).toMatchObject({ popis: 'PVC Hadica 16mm na odvod kondenzátu pre vnutorné nástenné jednotky bez čerpadielka', prikaz: 'odober PVC Hadica 16mm na odvod kondenzátu pre vnutorné nástenné jednotky bez čerpadielka' })
    // text čipov pravidlom prejde: celý názov = ten riadok, „všetky …“ = všetky
    expect(t17.vykonaj(v.otazka?.volby[1]?.prikaz as string, c).povodne).toEqual(['k3'])
    const vsetky = t17.vykonaj(v.otazka?.volby[4]?.prikaz as string, c)
    expect(vsetky.povodne).toEqual(['k2', 'k3', 'k4', 'k7'])
    expect(bezMedzier(vsetky.vety)).toEqual(['Odobraté z pôvodných položiek (4): PVC Hadička 6mm na odvod kondenzátu ku…, PVC Hadica 16mm na odvod kondenzátu pre…, PVC Hadica 20mm na odvod kondenzátu pre… a ďalšie 1.'])
  })
  it('dlaždica mimo rozpočtu: otázka povie aj „V konfigurátore nie je“; dve rovnako silné dlaždice mimo rozpočtu nie sú otázka o dlaždiciach', () => {
    const t10 = konfigurator(definicia10(), 'svietidla', P10)
    const v = t10.vykonaj('odober LED pás', prazdnyKonfig10())
    expect(v.otazka?.text).toBe('Ktorú pôvodnú položku mám odobrať?')
    expect(v.otazka?.volby.map((x) => x.kluc)).toEqual(['s2', 's3', 'vsetky'])
    // dve časti jednej dlaždice mimo rozpočtu („Vynáška a doprava“) – ten istý riadok raz
    const p = t14.vykonaj('odober vynášku a dopravu', prazdnyKonfig14())
    expect(p.r).toMatchObject({ mimo: ['vynaska', 'vynaska'] })
    expect(p.povodne).toEqual(['e7'])
    expect(p.vety).toEqual(['Odobraté z pôvodných položiek: Vynáška a doprava.'])
    const viac = konfigurator(definicia14(), 'elektrospotrebice', [...P14, { id: 'e8', predmet: 'Vstavaná práčka so sušičkou', mnozstvo: '1 ks' }])
    expect(viac.vykonaj('odober práčku', prazdnyKonfig14()).otazka?.text).toBe('V konfigurátore nie je: Práčka. Ktorú pôvodnú položku mám odobrať?')
  })
  it('miestnosť v príkaze: riadok, ktorý ju menuje; inak veta – pôvodné položky nie sú po miestnostiach (generálka „odober klimatizáciu z obývačky“)', () => {
    const t10 = konfigurator(definicia10(), 'svietidla', P10K, M, { ledpas: ['K_LED'] })
    const v = t10.vykonaj('odober LED pás z kúpeľne', prazdnyKonfig10())
    expect(v.povodne).toEqual(['s2'])
    expect(v.vety).toEqual(['Odobraté z pôvodných položiek: LED pás kúpeľňa.'])
    const kuchyna = t10.vykonaj('odober LED pás z kuchyne', prazdnyKonfig10())
    expect(kuchyna.povodne).toBeUndefined()
    expect(bezMedzier(kuchyna.vety)).toEqual(['Pôvodné položky nie sú rozdelené po miestnostiach – 2 riadky s touto vecou upravíte v zozname Pôvodné položky.'])
    const g = t17.vykonaj('odober klimatizáciu z obývačky', prazdnyKonfig17())
    expect(g.konfig.dlazdice).toEqual({})
    expect(g.povodne).toBeUndefined()
    expect(g.vety).toEqual([
      'V konfigurátore nie je: Klimatizácia.',
      'Pôvodné položky nie sú rozdelené po miestnostiach – riadok „Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu“ upravíte v zozname Pôvodné položky.',
    ])
  })
  it('vec v konfigurátore aj v pôvodných: odoberie sa z konfigurátora, pôvodné ostanú a veta to povie', () => {
    const c = konfig17({ klima: [vec('k', { m1: 1 })] })
    const v = t17.vykonaj('odober klimatizáciu', c)
    expect(jeZapnuta(v.konfig, 'klima')).toBe(false)
    expect(v.povodne).toBeUndefined()
    expect(v.vety).toEqual(['Odobraté: Klimatizácia – Obývačka.', 'V pôvodných položkách je aj: Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu – upravíte ich v zozname Pôvodné položky.'])
  })
  it('bez zhody: veta nesľubuje, čo agent nevie – „Nenašiel som to ani medzi pôvodnými položkami (N)“', () => {
    expect(t14.vykonaj('odober mikrovlnku', prazdnyKonfig14()).vety).toEqual([
      'V konfigurátore nie je: Mikrovlnná rúra.',
      'Nenašiel som to ani medzi pôvodnými položkami (7) – upravíte ich v zozname Pôvodné položky.',
    ])
    // bez pôvodných položiek ako v k18
    expect(konfigurator(definicia14(), 'elektrospotrebice', []).vykonaj('odober mikrovlnku', prazdnyKonfig14()).vety).toEqual(['V konfigurátore nie je: Mikrovlnná rúra.'])
  })
  it('viac častí: dve pôvodné naraz jedným krokom; s časťou v konfigurátore by to boli dva kroky – veta', () => {
    const c = prazdnyKonfig14({ dlazdice: { susicka: { zapnuta: true, vyskyty: [vec('s', { m5: 1 })] } } })
    const dve = t14.vykonaj('odober umývačku a odsávač', c)
    expect(dve.povodne).toEqual(['e1', 'e3'])
    expect(dve.vety).toEqual(['Odobraté z pôvodných položiek: Vstavaná umývačka riadu 45 – Electrolux EEG62310L a Odsávač pár – Electrolux LFG516X.'])
    // „práčku“ ~ „práca“: kolo k20 (B5) – vec, ktorá sedí na dlaždicu otvoreného konfigurátora, nevypne iný konfigurátor
    expect(t14.rozpoznaj('odober umývačku a práčku', c)).toMatchObject({ druh: 'odobrat', mimo: ['umyvacka', 'pracka'] })
    const mix = t14.vykonaj('odober sušičku a umývačku', c)
    expect(jeZapnuta(mix.konfig, 'susicka')).toBe(false)
    expect(mix.povodne).toBeUndefined()
    expect(mix.vety).toEqual(['Odobraté: Sušička bielizne – Kúpeľňa.', '„umývačku“ je medzi pôvodnými položkami – napíšte samostatne „odober umývačku“.'])
    const viac = t17.vykonaj('odober hadicu a žľab', prazdnyKonfig17())
    expect(viac.povodne).toEqual(['k6'])
    expect(viac.vety).toEqual(['Odobraté z pôvodných položiek: Žľab PVC 80x60x2000mm.', 'Pri „hadicu“ je viac pôvodných položiek (4) – napíšte samostatne „odober hadicu“.'])
  })
})

describe('pomocníci', () => {
  it('povodnePolozky: riadky bez kľúča v poradí zoznamu, množstvo ako v zozname', () => {
    const p = (id: string, predmet: string, konfigKluc: string | null, mnozstvo: string | null, mj = 'ks') => ({ id, predmet, konfigKluc, mnozstvo, mj }) as unknown as Modul['polozky'][number]
    const modul = { polozky: [p('b', 'Druhá', null, '2'), p('g', 'Generovaná', 'k:1', '1'), p('a', 'Prvá', null, null, 'm')] }
    const vm = { poradiePoloziek: ['a', 'g', 'b'], polozky: { a: { mnozstvo: '12.5' }, b: { mnozstvo: null } } } as unknown as Parameters<typeof povodnePolozky>[1]
    expect(bezMedzier(povodnePolozky(modul, vm).map((x) => `${x.id} ${x.predmet} ${x.mnozstvo}`))).toEqual(['a Prvá 12,50 m', 'b Druhá 2 ks'])
    expect(povodnePolozky(modul, undefined).map((x) => x.id)).toEqual(['b', 'a'])
  })
  it('skratenyNazov a vetaOdobratychPovodnych', () => {
    expect(skratenyNazov('Vynáška a doprava')).toBe('Vynáška a doprava')
    expect(skratenyNazov('  ')).toBe('(bez názvu)')
    expect(skratenyNazov('Antivibračný podstavec 600mm pod vonkajšiu jednotku na zem pre klimy do 5kw 2ks')).toBe('Antivibračný podstavec 600mm pod vonkajšiu…')
    expect(skratenyNazov('Bezmedzerovýdlhýnázovktorýsanedáskrátiťnaslovo-ajtakjedlhší')).toBe('Bezmedzerovýdlhýnázovktorýsanedáskrátiťnasl…')
    expect(vetaOdobratychPovodnych(['A'])).toBe('Odobraté z pôvodných položiek: A.')
    expect(vetaOdobratychPovodnych(['A', '', 'C'])).toBe('Odobraté z pôvodných položiek: A, (bez názvu) a C.')
    expect(vetaOdobratychPovodnych(['A', 'B', 'C', 'D', 'E'])).toBe('Odobraté z pôvodných položiek (5): A, B, C a ďalšie 2.')
  })
})
